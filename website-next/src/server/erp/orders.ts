import crypto from 'crypto'
import { asSystem, query, staffContext, whenSaved, withTransaction } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import { getRazorpay } from '../utils/razorpay.js'
import { normalizePhone, notify } from '../services/whatsapp.js'
import { many, one } from './http.ts'
import { calculateBill, round2 } from './money.ts'
import { tellCustomer, tellStaff } from './push.ts'
import { getSettings, taxRate } from './settings.ts'
import { returnIngredients, useIngredients } from './stock.ts'

/*
 * Every order of every channel (QR, POS, waiter, phone, website, Swiggy, Zomato) goes through this file.
 *   dine_bills = the order with its bill, dine_orders = kitchen tickets, order_items = dishes, dine_payments = payments.
 * Whatever changes an order first locks it, always in this sequence: table, bill, dishes.
 */

const RATING_DELAY_MS = 20 * 60 * 1000
export const ITEM_STATUSES = ['New', 'Accepted', 'Cooking', 'Ready', 'Served', 'Cancelled'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]
export type Channel = 'qr' | 'pos' | 'waiter' | 'website' | 'phone' | 'swiggy' | 'zomato'
export type OrderType = 'dine_in' | 'takeaway' | 'delivery'
type Who = { id?: string; name: string } | null

export const event = (bill: { id: string; branch_id: string }, type: string, details = '', who: Who = null) =>
  query('insert into coterie.order_events (branch_id, bill_id, type, details, staff_name) values ($1, $2, $3, $4, $5)',
    [bill.branch_id, bill.id, type, details, who?.name ?? ''])

// ---------------------------------------------------------------- dishes

export type RawItem = { id: string; quantity: number; options?: { group: string; choice: string }[]; note?: string }

/** Checks the wanted dishes against the menu. Prices always come from the menu, never from a phone or screen. */
export async function readDishes(items: RawItem[], branchId: string, { lenient = false } = {}) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw new UserError('Please add at least one dish.')
  const settings = await getSettings(branchId)
  const ids = [...new Set(items.map((i) => String(i.id)))]
  // Held until the order is saved, so the last portion is never sold twice
  await query('select id from coterie.foods where id = any($1) order by id for update', [ids])
  const dishes = await many(
    `select f.*, coalesce(f.station_id, (select s.id from coterie.kitchen_stations s
              where s.branch_id = $2 and s.is_active and f.category = any(s.categories) order by s.sort, s.name limit 1)) as station
       from coterie.foods f where f.id = any($1) and (f.branch_id is null or f.branch_id = $2)`, [ids, branchId])
  const wanted = new Map<string, number>()
  for (const i of items) wanted.set(i.id, (wanted.get(i.id) ?? 0) + Number(i.quantity))
  for (const id of ids) {
    const dish = dishes.find((d) => d.id === id)
    if (!dish) throw new UserError('A dish in your order is no longer on the menu. Please refresh.')
    if (!lenient && (dish.status !== 'available' || (dish.stock !== null && dish.stock < wanted.get(id)!))) {
      throw new UserError(`Sorry, ${dish.name} just sold out or has too few left.`)
    }
  }
  return items.map((item) => {
    const dish = dishes.find((d) => d.id === item.id)
    const quantity = Number(item.quantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) throw new UserError('Please check the quantities.')
    const picked = item.options ?? []
    const options: { group: string; choice: string; price: number }[] = []
    for (const group of dish.options ?? []) {
      const chosen = picked.filter((p) => p.group === group.name)
      if (group.required && !chosen.length) throw new UserError(`Please choose ${group.name} for ${dish.name}.`)
      if (chosen.length > (group.max || 1)) throw new UserError(`Choose at most ${group.max || 1} of ${group.name} for ${dish.name}.`)
      for (const { choice } of chosen) {
        const known = group.choices.find((c: any) => c.name === choice)
        if (!known) throw new UserError(`${choice} is not offered for ${dish.name}. Please refresh.`)
        options.push({ group: group.name, choice, price: Number(known.price) || 0 })
      }
    }
    if (options.length !== picked.length) throw new UserError(`Please choose the options of ${dish.name} again.`)
    return {
      foodId: dish.id as string, name: dish.name as string, category: dish.category as string, stationId: dish.station as string | null,
      quantity, unitPrice: round2(dish.price + options.reduce((sum, o) => sum + o.price, 0)), options,
      note: String(item.note ?? '').trim().slice(0, 200), taxRate: taxRate(settings, dish.tax_rate), prepMins: dish.prep_mins as number,
    }
  })
}
export type Line = Awaited<ReturnType<typeof readDishes>>[number]

const portions = (lines: { foodId: string | null; quantity: number }[]) => {
  const known = lines.filter((l) => l.foodId)
  return [known.map((l) => l.foodId), known.map((l) => l.quantity)]
}
/** Take the ordered portions from every dish that is counted. A dish that reaches 0 leaves the menu. */
const takePortions = (lines: Line[]) => query(
  `update coterie.foods f
      set stock = greatest(f.stock - l.quantity, 0),
          status = case when f.stock <= l.quantity then 'out_of_stock' else f.status end
     from (select id, sum(quantity)::int as quantity from unnest($1::text[], $2::int[]) as x (id, quantity) group by id) l
    where f.id = l.id and f.stock is not null`, portions(lines))
const returnPortions = (lines: { foodId: string | null; quantity: number }[]) => query(
  `update coterie.foods f set stock = f.stock + l.quantity
     from (select id, sum(quantity)::int as quantity from unnest($1::text[], $2::int[]) as x (id, quantity) group by id) l
    where f.id = l.id and f.stock is not null`, portions(lines))

// ---------------------------------------------------------------- the order and its bill

export async function lockBill(billId: string) {
  const found = await one('select table_id from coterie.dine_bills where id = $1', [String(billId ?? '')])
  if (!found) throw new UserError('Order not found')
  if (found.table_id) await query('select 1 from coterie.dining_tables where id = $1 for update', [found.table_id])
  return one('select * from coterie.dine_bills where id = $1 for update', [billId])
}

export async function openBill(values: {
  branchId: string; channel: Channel; orderType: OrderType; table?: { id: string; number: string } | null
  phone?: string; customerName?: string; customerId?: string | null; waiterId?: string | null; guests?: number | null; note?: string
  externalRef?: string; webOrderId?: string | null; address?: object | null; deliveryCharge?: number; who?: Who
  couponCode?: string; couponDiscount?: number; pointsRedeemed?: number; pointsDiscount?: number
}) {
  const settings = await getSettings(values.branchId)
  const { rows: [bill] } = await query(
    `insert into coterie.dine_bills (branch_id, channel, order_type, table_id, table_number, phone, customer_name, customer_id, waiter_id, guests,
        note, external_ref, web_order_id, delivery_address, delivery_charge, service_percent, prices_include_tax, stage,
        coupon_code, coupon_discount, points_redeemed, points_discount)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'Pending',$18,$19,$20,$21) returning *`,
    [values.branchId, values.channel, values.orderType, values.table?.id ?? null, values.table?.number ?? '', values.phone ?? '',
      values.customerName ?? '', values.customerId ?? null, values.waiterId ?? null, values.guests ?? null, values.note ?? '',
      values.externalRef ?? '', values.webOrderId ?? null, values.address ? JSON.stringify(values.address) : null, values.deliveryCharge ?? 0,
      values.orderType === 'dine_in' ? settings.billing.servicePercent : 0, settings.tax.pricesIncludeTax,
      values.couponCode ?? '', values.couponDiscount ?? 0, values.pointsRedeemed ?? 0, values.pointsDiscount ?? 0])
  await event(bill, 'Order opened', values.channel, values.who)
  return bill
}

export async function moneyOf(billId: string) {
  const { paid, tips, refunded } = await one(
    `select coalesce(sum(p.amount), 0) as paid, coalesce(sum(p.tip), 0) as tips,
            coalesce((select sum(amount) from coterie.refunds where bill_id = $1 and status <> 'failed'), 0) as refunded
       from coterie.dine_payments p where p.bill_id = $1 and p.status = 'paid'`, [billId])
  return { paid: round2(paid), tips: round2(tips), refunded: round2(refunded) }
}

const stageFrom = (bill: any, items: any[], refunded: number, paid: number) => {
  if (bill.status === 'void') return 'Cancelled'
  const active = items.filter((i) => i.status !== 'Cancelled')
  if (paid > 0 && refunded >= paid) return 'Refunded'
  if (!active.length) return items.length ? 'Cancelled' : 'Pending'
  const has = (...s: string[]) => active.some((i) => s.includes(i.status))
  if (!has('New', 'Accepted', 'Cooking', 'Ready')) return bill.status === 'paid' && (bill.order_type !== 'delivery' || bill.delivered_at) ? 'Completed' : 'Served'
  if (!has('New', 'Accepted', 'Cooking')) return 'Ready to Serve'
  if (has('Ready', 'Served') && has('New', 'Accepted', 'Cooking') && has('Ready')) return 'Partially Ready'
  if (has('Cooking')) return 'Preparing'
  if (has('Accepted')) return 'Accepted'
  return 'Confirmed'
}

/** Works the bill out again from its dishes. Call after every change; the bill must be locked. */
export async function refreshBill(billId: string) {
  const bill = await one('select * from coterie.dine_bills where id = $1', [billId])
  const items = await many('select * from coterie.order_items where bill_id = $1 order by created_at, id', [billId])
  const settings = await getSettings(bill.branch_id)
  const { paid, refunded } = await moneyOf(billId)
  let money = { subtotal: bill.subtotal, discount: bill.discount, serviceCharge: bill.service_charge, taxable: bill.taxable, tax: bill.tax,
    taxLines: bill.tax_lines, roundOff: bill.round_off, total: bill.total }
  // Once invoiced, the amounts stay as printed
  if (bill.status === 'open' && !bill.invoice_number) {
    const active = items.filter((i) => i.status !== 'Cancelled')
    const coupon = bill.coupon_id ? await couponValue(bill, active) : bill.coupon_discount
    money = calculateBill(active.map((i) => ({ quantity: i.quantity, unitPrice: i.unit_price, taxRate: i.tax_rate })), {
      discountPercent: bill.discount_percent, discountFlat: bill.discount_flat, couponDiscount: coupon, pointsDiscount: bill.points_discount,
      servicePercent: bill.service_percent, deliveryCharge: active.length ? bill.delivery_charge : 0,
      chargesTaxRate: taxRate(settings), pricesIncludeTax: bill.prices_include_tax, roundToRupee: settings.billing.roundToRupee && bill.channel !== 'website',
    })
    bill.coupon_discount = coupon
  }
  const stage = stageFrom(bill, items, refunded, paid)
  const { rows: [fresh] } = await query(
    `update coterie.dine_bills set subtotal = $2, discount = $3, service_charge = $4, taxable = $5, tax = $6, tax_lines = $7, round_off = $8,
        total = $9, stage = $10, coupon_discount = $11,
        completed_at = case when $10 in ('Completed', 'Cancelled', 'Refunded') then coalesce(completed_at, clock_timestamp()) else completed_at end
      where id = $1 returning *`,
    [billId, money.subtotal, money.discount, money.serviceCharge, money.taxable, money.tax, JSON.stringify(money.taxLines), money.roundOff,
      money.total, stage, bill.coupon_discount])
  if (stage !== bill.stage) {
    await event(fresh, 'Status', stage, { name: '' })
    await followWebsiteOrder(fresh)
  }
  return fresh
}

async function couponValue(bill: any, items: any[]) {
  const c = await one('select * from coterie.coupons where id = $1', [bill.coupon_id])
  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0)
  if (!c || subtotal < c.min_subtotal) return 0
  return round2(Math.min(c.amount ?? subtotal * c.percent / 100, c.max_discount ?? Infinity, subtotal))
}

const CUSTOMER_NEWS: Record<string, { title: string; body: string }> = {
  'Out for delivery': { title: 'Your order is on the way', body: 'It has left the restaurant.' },
  Delivered: { title: 'Delivered', body: 'Enjoy your meal!' },
  Cancelled: { title: 'Your order was cancelled', body: 'Please call us if you have a question.' },
}
/** The customer's own page of a website order shows the same progress. */
async function followWebsiteOrder(bill: any) {
  if (!bill.web_order_id) return
  const status = bill.stage === 'Cancelled' || bill.stage === 'Refunded' ? 'Cancelled'
    : bill.delivered_at ? 'Delivered' : bill.picked_up_at ? 'Out for delivery' : 'Food Processing'
  const { rowCount } = await query(`update coterie.orders set status = $2 where id = $1 and status <> $2 and status not in ('Payment Failed')`, [bill.web_order_id, status])
  const news = CUSTOMER_NEWS[status]
  if (rowCount && news) whenSaved(() => tellCustomer(bill.customer_id, { ...news, path: `/order/${bill.web_order_id}` }))
}

/** Closes the bill once nothing is left to pay. The bill must be locked and refreshed. */
export async function closeIfSettled(bill: any) {
  if (bill.status !== 'open') return bill
  const { paid, refunded } = await moneyOf(bill.id)
  if (round2(bill.total - paid + refunded) > 0) return bill
  const count = (await one(`select count(*) as n from coterie.order_items where bill_id = $1 and status <> 'Cancelled'`, [bill.id])).n
  const isPaid = count > 0 || paid > 0
  const now = new Date()
  await query('update coterie.dine_bills set status = $2, paid_at = $3, rating_due_at = $4 where id = $1',
    [bill.id, isPaid ? 'paid' : 'void', isPaid ? now : null, isPaid && bill.order_type === 'dine_in' ? new Date(+now + RATING_DELAY_MS) : null])
  if (bill.table_id) {
    // A paid table still has to be cleaned; staff set it free
    await query(`update coterie.dining_tables set status = $2 where id = $1 and status = 'occupied'`, [bill.table_id, isPaid ? 'cleaning' : 'available'])
    await freeMergedTables(bill.table_id)
  }
  if (isPaid) {
    await event(bill, 'Bill paid')
    await rewardGuest(bill)
  }
  return refreshBill(bill.id)
}

const freeMergedTables = (tableId: string) =>
  query(`update coterie.dining_tables set merged_into = null, status = case when status = 'occupied' then 'cleaning' else status end where merged_into = $1`, [tableId])

/** Points for the guest of a paid bill. Website orders get theirs on delivery (see 005_people_money.sql). */
async function rewardGuest(bill: any) {
  if (!bill.customer_id) return
  const { loyalty } = await getSettings(bill.branch_id)
  if (loyalty.referralPoints > 0) {
    // One reward for each invited guest, however many bills they pay
    await query(`insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, note)
                 select $1, c.referred_by, 'referral', $3, 'referral:' || c.id, c.name from coterie.customers c where c.id = $2 and c.referred_by is not null
                 on conflict do nothing`, [bill.branch_id, bill.customer_id, loyalty.referralPoints])
  }
  if (bill.channel === 'website') return
  const points = Math.floor(bill.total / 100 * loyalty.pointsPer100)
  if (points > 0) {
    await query(`insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, note) values ($1, $2, 'earn', $3, $4, $5)
                 on conflict do nothing`, [bill.branch_id, bill.customer_id, points, `bill:${bill.id}`, bill.order_number])
  }
}

// ---------------------------------------------------------------- kitchen tickets

export async function addTicket(bill: any, lines: Line[], extra: {
  source: string; note?: string; requestId?: string; priority?: boolean; waiter?: Who; who?: Who
}) {
  if (bill.status !== 'open') throw new UserError('This bill is already closed.')
  if (bill.invoice_number) throw new UserError('The invoice of this order is already printed. Please start a new order.')
  const total = round2(lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0))
  const { rows: [ticket] } = await query(
    `insert into coterie.dine_orders (branch_id, bill_id, table_id, table_number, items, note, total, ready_in_minutes, request_id, source, priority, waiter_name)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
    [bill.branch_id, bill.id, bill.table_id, bill.table_number, JSON.stringify(lines.map(shortLine)), String(extra.note ?? '').trim().slice(0, 300),
      total, Math.max(...lines.map((l) => l.prepMins)), extra.requestId || crypto.randomUUID(), extra.source, extra.priority ?? false, extra.waiter?.name ?? ''])
  for (const l of lines) {
    await query(
      `insert into coterie.order_items (branch_id, bill_id, ticket_id, food_id, name, category, station_id, quantity, unit_price, options, note, tax_rate, prep_mins)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [bill.branch_id, bill.id, ticket.id, l.foodId, l.name, l.category, l.stationId, l.quantity, l.unitPrice, JSON.stringify(l.options), l.note, l.taxRate, l.prepMins])
  }
  await takePortions(lines)
  if (bill.table_id) await query(`update coterie.dining_tables set status = 'occupied' where id = $1`, [bill.table_id])
  await event(bill, `Ticket ${ticket.kot_number}`, lines.map((l) => `${l.quantity} × ${l.name}`).join(', '), extra.who)
  whenSaved(() => tellStaff({
    branchId: bill.branch_id, to: { may: ['qr', 'website'].includes(extra.source) ? ['kitchen.update', 'payments.take'] : ['kitchen.update'] }, path: '/kitchen',
    title: `New order: ${bill.table_number ? `Table ${bill.table_number}` : bill.order_number}`, body: lines.map((l) => `${l.quantity} × ${l.name}`).join(', '),
  }))
  return { ticket, bill: await refreshBill(bill.id) }
}

/** The form in which guest pages and receipts show a dish. */
const shortLine = (l: any) => {
  const options = l.options ?? []
  return {
    foodId: l.foodId ?? l.food_id, name: l.name, price: l.unitPrice ?? l.unit_price, quantity: l.quantity,
    ...(options.length && { options: options.map((o: any) => o.choice).join(', ') }), ...(l.note && { note: l.note }),
  }
}

/** Ticket status, dishes and total follow its dishes. */
async function refreshTicket(ticketId: string) {
  const items = await many('select * from coterie.order_items where ticket_id = $1 order by created_at, id', [ticketId])
  const active = items.filter((i) => i.status !== 'Cancelled')
  const rank = ['New', 'Accepted', 'Cooking', 'Ready', 'Served']
  const lowest = active.length ? rank[Math.min(...active.map((i) => rank.indexOf(i.status)))] : 'Cancelled'
  // A ticket with one dish cooking is being cooked, even if others have not been started
  const status = ['New', 'Accepted'].includes(lowest) && active.some((i) => ['Cooking', 'Ready', 'Served'].includes(i.status)) ? 'Cooking' : lowest
  await query(
    `update coterie.dine_orders set status = $2, items = $3, total = $4,
        accepted_at = case when $2 <> 'New' then coalesce(accepted_at, clock_timestamp()) end,
        ready_at = case when $2 in ('Ready', 'Served') then coalesce(ready_at, clock_timestamp()) end,
        served_at = case when $2 = 'Served' then coalesce(served_at, clock_timestamp()) end
      where id = $1`,
    [ticketId, status, JSON.stringify((active.length ? active : items).map(shortLine)),
      round2((active.length ? active : items).reduce((sum, i) => sum + i.quantity * i.unit_price, 0))])
  return status
}

const NEXT: Record<string, ItemStatus[]> = {
  New: ['Accepted', 'Cooking', 'Ready', 'Served', 'Cancelled'], Accepted: ['Cooking', 'Ready', 'Served', 'Cancelled'],
  Cooking: ['Ready', 'Served', 'Cancelled'], Ready: ['Served', 'Cooking', 'Cancelled'], Served: ['Cancelled'], Cancelled: [],
}

/** Moves dishes on. Ingredients are used up here, once per dish. Dishes that are already further on are left alone. */
export async function setItemStatus(bill: any, items: any[], status: ItemStatus, who: Who, reason = '') {
  const { kitchen } = await getSettings(bill.branch_id)
  const uses = kitchen.stockEvent === 'ready' ? ['Ready', 'Served'] : ['Cooking', 'Ready', 'Served']
  const changed = items.filter((i) => i.status !== status)
  for (const item of changed) {
    if (!NEXT[item.status].includes(status)) throw new UserError(`${item.name} is ${item.status.toLowerCase()} and cannot become ${status.toLowerCase()}.`)
    await query(
      `update coterie.order_items set status = $2,
          accepted_at = case when $2 <> 'Cancelled' then coalesce(accepted_at, clock_timestamp()) else accepted_at end,
          cooking_at = case when $2 in ('Cooking', 'Ready', 'Served') then coalesce(cooking_at, clock_timestamp()) else cooking_at end,
          ready_at = case when $2 in ('Ready', 'Served') then coalesce(ready_at, clock_timestamp()) when $2 = 'Cooking' then null else ready_at end,
          served_at = case when $2 = 'Served' then clock_timestamp() else served_at end,
          cancel_reason = $3, cancelled_by = $4
        where id = $1`, [item.id, status, status === 'Cancelled' ? reason : '', status === 'Cancelled' ? who?.name ?? '' : null])
    if (uses.includes(status)) await asSystem(() => useIngredients(item))
  }
  if (status === 'Cancelled') {
    // Food that was already being cooked is lost; staff record it as wastage or give the stock back by hand
    await returnPortions(changed.filter((i) => ['New', 'Accepted'].includes(i.status)).map((i) => ({ foodId: i.food_id, quantity: i.quantity })))
    for (const item of changed.filter((i) => ['New', 'Accepted'].includes(i.status))) await asSystem(() => returnIngredients(item))
  }
  if (changed.length) await event(bill, status, `${changed.map((i) => `${i.quantity} × ${i.name}`).join(', ')}${reason && ` (${reason})`}`, who)
  for (const ticketId of new Set(changed.map((i) => i.ticket_id as string))) await refreshTicket(ticketId)
  if (status === 'Ready' && changed.length) {
    const carrier = bill.order_type === 'delivery' ? bill.delivery_staff_id : bill.order_type === 'dine_in' ? bill.waiter_id : null
    whenSaved(() => tellStaff({
      branchId: bill.branch_id, title: `Ready: ${bill.table_number ? `Table ${bill.table_number}` : bill.order_number}`, body: changed.map((i) => `${i.quantity} × ${i.name}`).join(', '),
      ...(bill.order_type === 'delivery' ? { path: '/delivery', to: carrier ? { employeeId: carrier } : { may: ['delivery.manage'] } }
        : { path: '/requests', to: carrier ? { employeeId: carrier } : { may: ['tables.service'] } }),
    }))
  }
  const fresh = await refreshBill(bill.id)
  if (changed.length && fresh.web_order_id && fresh.stage === 'Preparing' && bill.stage !== 'Preparing') whenSaved(() => tellCustomer(fresh.customer_id, { title: 'We are cooking your order', body: 'We will tell you when it is on the way.', path: `/order/${fresh.web_order_id}` }))
  if (changed.length && fresh.phone && fresh.order_type !== 'dine_in' && fresh.stage !== bill.stage) {
    if (fresh.stage === 'Ready to Serve') whenSaved(() => notify.orderReady(fresh.phone, fresh.order_number))
    if (fresh.stage === 'Accepted' || (fresh.stage === 'Preparing' && !['Accepted'].includes(bill.stage))) whenSaved(() => notify.orderAccepted(fresh.phone, fresh.order_number))
  }
  return fresh
}

/** Refuses to make a bill smaller than what was already paid. */
export async function mustCoverPaid(bill: any) {
  const { paid, refunded } = await moneyOf(bill.id)
  if (round2(bill.total) < round2(paid - refunded)) throw new UserError('Already paid. Give the refund first, then cancel.')
}

export async function cancelItems(billId: string, itemIds: string[] | null, reason: string, who: Who) {
  const bill = await lockBill(billId)
  if (bill.invoice_number && bill.status === 'open') throw new UserError('The invoice is already printed. Give a refund instead.')
  const items = await many(`select * from coterie.order_items where bill_id = $1 and status <> 'Cancelled' and ($2::text[] is null or id = any($2))`, [billId, itemIds])
  if (!items.length) throw new UserError('This order was cancelled')
  if (bill.status === 'paid') {
    // A closed bill keeps its amounts, so the money for these dishes has to be given back before
    const { paid, refunded } = await moneyOf(billId)
    const { kept } = await one(`select coalesce(sum(quantity * unit_price), 0) as kept from coterie.order_items where bill_id = $1 and status <> 'Cancelled' and id <> all($2)`, [billId, items.map((i) => i.id)])
    if (round2(paid - refunded) > round2(bill.subtotal ? bill.total * kept / bill.subtotal : 0)) throw new UserError('Already paid. Give the refund first, then cancel.')
  }
  const fresh = await setItemStatus(bill, items, 'Cancelled', who, reason)
  await mustCoverPaid(fresh)
  if (fresh.stage === 'Cancelled') await query('update coterie.dine_bills set cancel_reason = $2 where id = $1', [billId, reason])
  return closeIfSettled(fresh)
}

// ---------------------------------------------------------------- payments

/** The open cash register of whoever is taking the money, else the only open one of the branch. */
export async function openSession(branchId: string): Promise<string | null> {
  const staff = staffContext.getStore()?.staff || null
  const open = await asSystem(() => many(`select id, cashier_id from coterie.register_sessions where branch_id = $1 and status = 'open'`, [branchId])) as any[]
  return (open.find((s) => s.cashier_id === staff) ?? (open.length === 1 ? open[0] : null))?.id ?? null
}

export async function takePayments(billId: string, payments: { method: string; amount: number; tip?: number; reference?: string }[], who: Who) {
  let bill = await lockBill(billId)
  if (bill.status !== 'open') throw new UserError('This bill is already closed')
  const { paid, refunded } = await moneyOf(billId)
  const due = round2(bill.total - paid + refunded)
  const sum = round2(payments.reduce((s, p) => s + p.amount, 0))
  if (sum <= 0) throw new UserError('Please enter an amount.')
  if (sum > due) throw new UserError(`Only ₹${due} is left to pay.`)
  const session = await openSession(bill.branch_id)
  for (const p of payments.filter((x) => x.amount > 0)) {
    await query(
      `insert into coterie.dine_payments (branch_id, bill_id, amount, tip, method, status, reference, paid_at, session_id)
       values ($1,$2,$3,$4,$5,'paid',$6,clock_timestamp(),$7)`,
      [bill.branch_id, billId, round2(p.amount), round2(p.tip ?? 0), p.method, p.reference ?? '', p.method === 'cash' ? session : null])
    await event(bill, 'Payment', `₹${round2(p.amount)} ${p.method}`, who)
  }
  bill = await closeIfSettled(await refreshBill(billId))
  if (bill.phone) whenSaved(() => notify.receipt(bill.phone, sum, bill.table_number || bill.order_number, receiptUrl(bill.receipt_token)))
  return bill
}

export const siteUrl = () => (process.env.PUBLIC_STORE_URL || 'http://localhost:5173').replace(/\/$/, '')
export const receiptUrl = (token: string) => `${siteUrl()}/receipt/${token}`

/**
 * Gives money back for one payment. Online payments go back through Razorpay.
 * The refund is saved as pending before Razorpay is asked, so a lost connection never hides one.
 */
export async function giveRefund(paymentId: string, amount: number, reason: string, who: Who) {
  const { refund, payment, bill } = await withTransaction(async () => {
    const found = await one('select bill_id from coterie.dine_payments where id = $1', [paymentId])
    if (!found) throw new UserError('Payment not found')
    const bill = await lockBill(found.bill_id)
    const payment = await one('select * from coterie.dine_payments where id = $1', [paymentId])
    const online = payment.method === 'online' && payment.payment_id
    const { rows: [refund] } = await query(
      `insert into coterie.refunds (branch_id, payment_id, bill_id, amount, method, reason, status, session_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [payment.branch_id, paymentId, payment.bill_id, round2(amount), payment.method, reason, online ? 'pending' : 'done',
        payment.method === 'cash' ? await openSession(payment.branch_id) : null])
    await event(bill, 'Refund', `₹${round2(amount)} ${payment.method}: ${reason}`, who)
    const { paid, refunded } = await moneyOf(bill.id)
    if (refunded >= paid) await takeBackPoints(bill)
    await refreshBill(bill.id)
    return { refund, payment, bill }
  })
  if (refund.status !== 'pending') return refund
  try {
    const done: any = await (getRazorpay() as any).payments.refund(payment.payment_id, {
      amount: Math.round(amount * 100), receipt: refund.id, notes: { billId: bill.id, reason },
    })
    return (await query(`update coterie.refunds set status = 'done', razorpay_refund_id = $2 where id = $1 returning *`, [refund.id, done.id ?? null])).rows[0]
  } catch (error: any) {
    // A refusal is final; anything else (no connection) stays pending until someone checks Razorpay
    const refused = error?.statusCode >= 400 && error.statusCode < 500
    if (refused || error instanceof UserError) await query(`update coterie.refunds set status = 'failed' where id = $1`, [refund.id])
    console.error('Razorpay refund:', error?.error?.description || error?.message)
    throw new UserError(refused ? `Razorpay refused the refund: ${error?.error?.description || 'unknown reason'}`
      : 'Razorpay did not answer. The refund is marked as pending. Check it in the Razorpay dashboard before trying again.')
  }
}

const takeBackPoints = (bill: any) => query(
  `insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, note)
   select branch_id, customer_id, 'earn_reversal', -points, source, 'Refund' from coterie.loyalty_transactions
    where type = 'earn' and source in ($1, $2) on conflict do nothing`, [`bill:${bill.id}`, `web:${bill.web_order_id}`])

/** Gives the bill its invoice number and keeps the restaurant's details as they are today. */
export async function makeInvoice(billId: string, who: Who) {
  const bill = await lockBill(billId)
  if (bill.invoice_number) return bill
  if (bill.status === 'void' || bill.total <= 0) throw new UserError('There is nothing to invoice.')
  const settings = await getSettings(bill.branch_id)
  const branch = await one('select b.name, b.code, b.address, b.phone from coterie.branches b where id = $1', [bill.branch_id])
  // GST wants numbers that restart every financial year (April to March)
  const now = new Date(Date.now() + 330 * 60000)
  const start = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1
  const year = `${String(start).slice(2)}-${String(start + 1).slice(2)}`
  const { n } = await one('select coterie.next_number($1, $2) as n', [bill.branch_id, `invoice ${year}`])
  const number = `${settings.billing.invoicePrefix || branch.code}/${year}/${n}`
  const details = {
    name: settings.tax.legalName || settings.profile.name || branch.name, brand: settings.profile.name || branch.name,
    address: settings.profile.address || branch.address, phone: settings.profile.phone || branch.phone,
    gstin: settings.tax.gstin, fssai: settings.tax.fssai, footer: settings.billing.receiptFooter,
  }
  const { rows: [fresh] } = await query(
    'update coterie.dine_bills set invoice_number = $2, invoiced_at = clock_timestamp(), invoice_details = $3 where id = $1 returning *',
    [billId, number, JSON.stringify(details)])
  await event(fresh, 'Invoice', number, who)
  return fresh
}

// ---------------------------------------------------------------- customers

/** The customer with this phone number, added when new. */
export async function customerByPhone(rawPhone: string, name = ''): Promise<{ id: string; name: string; phone: string } | null> {
  const phone = normalizePhone(rawPhone)
  if (!phone) return null
  const { rows: [customer] } = await query(
    `insert into coterie.customers (name, phone) values ($1, $2)
     on conflict (phone) where phone <> '' do update set name = case when customers.name in ('', 'Guest') then excluded.name else customers.name end
     returning id, name, phone`, [name.trim() || 'Guest', phone])
  return customer
}
