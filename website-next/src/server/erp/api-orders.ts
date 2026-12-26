import bcrypt from 'bcrypt'
import { Router } from 'express'
import { z } from 'zod'
import { asSystem, query, whenSaved } from '../config/db.js'
import { diningTables } from '../db/tables.js'
import { openTableBill } from '../services/dineIn.js'
import { normalizePhone } from '../services/whatsapp.js'
import { UserError } from '../utils/UserError.js'
import { moveDelivery } from './delivery.ts'
import { amount, audit, day, flag, id, like, many, maybe, need, none, one, pageOf, paging, positive, route, text } from './http.ts'
import { round2 } from './money.ts'
import { getLoyalty, happyHour, findCoupon } from './offers.ts'
import {
  addTicket, cancelItems, closeIfSettled, customerByPhone, event, giveRefund, ITEM_STATUSES, lockBill, makeInvoice, moneyOf, openBill,
  readDishes, refreshBill, setItemStatus, takePayments, type Channel, type OrderType,
} from './orders.ts'
import { tellStaff } from './push.ts'
import { getSettings } from './settings.ts'
import { can, type Staff } from './staff.ts'

export const orderRoutes = Router()
const items = z.array(z.object({
  id, quantity: z.coerce.number().int().min(1).max(500), note: text(200),
  options: z.array(z.object({ group: z.string(), choice: z.string() })).max(30).default([]),
})).min(1, 'add at least one dish').max(100)
const billOnly = z.object({ billId: id })
const reason = need(300)

// ---------------------------------------------------------------- menu and tables for the POS

orderRoutes.get('/pos/menu', ...route(['orders.create', 'orders.view'], none, async ({ staff }) => {
  const settings = await getSettings(staff.branchId)
  return {
    dishes: await many(
      `select id, name, price, image, category, status, stock, is_veg, spice, options, prep_mins from coterie.foods
        where branch_id is null or branch_id = $1 order by category, name`, [staff.branchId]),
    tables: await many(
      `select t.id, t.table_number, t.table_name, t.capacity, t.status, t.floor, t.waiter_id, t.merged_into, b.id as bill_id, b.total
         from coterie.dining_tables t left join coterie.dine_bills b on b.table_id = t.id and b.status = 'open'
        where t.is_active and t.branch_id = $1 order by length(t.table_number), t.table_number`, [staff.branchId]),
    offer: await happyHour(),
    settings: { profile: settings.profile, tax: settings.tax, billing: settings.billing, delivery: settings.delivery, loyalty: settings.loyalty },
  }
}))

const newOrder = z.object({
  orderType: z.enum(['dine_in', 'takeaway', 'delivery']),
  channel: z.enum(['pos', 'waiter', 'phone', 'swiggy', 'zomato']).default('pos'),
  billId: maybe(id), tableId: maybe(id), phone: text(20), customerName: text(100), guests: maybe(z.coerce.number().int().min(1).max(200)),
  items, note: text(300), priority: flag.default(false), address: text(400), deliveryCharge: maybe(amount), externalRef: text(60),
  requestId: z.string().regex(/^[\w-]{8,64}$/),
})
orderRoutes.post('/orders/create', ...route('orders.create', newOrder, async ({ input, staff }) => {
  const repeat = await one('select bill_id from coterie.dine_orders where request_id = $1', [input.requestId])
  if (repeat) return { bill: await one('select * from coterie.dine_bills where id = $1', [repeat.bill_id]) }
  if (input.phone && !normalizePhone(input.phone)) throw new UserError('Please check the phone number.')
  const phone = normalizePhone(input.phone)
  const waiter = { id: staff.id, name: staff.name }
  let bill
  if (input.billId) bill = await lockBill(input.billId)
  else if (input.orderType === 'dine_in') {
    if (!input.tableId) throw new UserError('Please choose a table.')
    await query('select 1 from coterie.dining_tables where id = $1 for update', [input.tableId])
    const table = await diningTables.findOne({ _id: input.tableId, isActive: true })
    if (!table) throw new UserError('Table not found')
    if (table.status === 'maintenance') throw new UserError('This table is under maintenance.')
    if (table.mergedInto) throw new UserError('This table is joined to another one. Please order on that table.')
    bill = await openTableBill(table, phone, input.channel, {
      customerName: input.customerName, guests: input.guests, who: staff, ...(!table.waiterId && staff.id && { waiterId: staff.id }),
    })
  } else {
    if (input.orderType === 'delivery' && !['swiggy', 'zomato'].includes(input.channel) && (!phone || !input.address)) {
      throw new UserError('A delivery needs a phone number and an address.')
    }
    const customer = phone ? await customerByPhone(phone, input.customerName) : null
    const { delivery } = await getSettings(staff.branchId)
    bill = await openBill({
      branchId: staff.branchId, channel: input.channel as Channel, orderType: input.orderType as OrderType, phone,
      customerName: input.customerName || customer?.name || '', customerId: customer?.id, waiterId: staff.id || null, note: input.note,
      externalRef: input.externalRef, address: input.address ? { firstName: input.customerName, lastName: '', street: input.address, city: '', phone } : null,
      deliveryCharge: input.orderType === 'delivery' ? input.deliveryCharge ?? (['swiggy', 'zomato'].includes(input.channel) ? 0 : delivery.charge) : 0,
      who: staff,
    })
    const offer = ['swiggy', 'zomato'].includes(input.channel) ? null : await happyHour()
    if (offer) await query('update coterie.dine_bills set coupon_id = $2, coupon_code = $3 where id = $1', [bill.id, offer.id, offer.code])
  }
  const lines = await readDishes(input.items, staff.branchId)
  const added = await addTicket(bill, lines, {
    source: input.channel, note: input.note, requestId: input.requestId, priority: input.priority, waiter, who: staff,
  })
  return { bill: added.bill, ticket: added.ticket }
}))

// ---------------------------------------------------------------- list and details

const period = { from: maybe(day), to: maybe(day) }
orderRoutes.get('/orders', ...route('orders.view', paging.extend({
  stage: text(30), type: text(20), channel: text(20), open: text(5), ...period,
}), ({ input, staff }) => pageOf(
  `select b.id, b.order_number, b.invoice_number, b.channel, b.order_type, b.stage, b.status, b.table_number, b.customer_name, b.phone, b.total,
          b.created_at, b.delivery_staff_id, b.picked_up_at, b.delivered_at, w.name as waiter, d.name as rider,
          (select string_agg(i.quantity || ' × ' || i.name, ', ' order by i.created_at) from coterie.order_items i where i.bill_id = b.id and i.status <> 'Cancelled') as dishes,
          (select coalesce(sum(p.amount), 0) from coterie.dine_payments p where p.bill_id = b.id and p.status = 'paid') as paid,
          (select coalesce(sum(r.amount), 0) from coterie.refunds r where r.bill_id = b.id and r.status <> 'failed') as refunded
     from coterie.dine_bills b left join coterie.employees w on w.id = b.waiter_id left join coterie.employees d on d.id = b.delivery_staff_id
    where b.branch_id = $1 and b.merged_into is null
      and ($2 = '%%' or b.order_number ilike $2 or b.invoice_number ilike $2 or b.customer_name ilike $2 or b.phone like $2 or b.table_number ilike $2 or b.external_ref ilike $2)
      and ($3 = '' or b.stage = $3) and ($4 = '' or b.order_type = $4) and ($5 = '' or b.channel = $5)
      and ($6 = '' or b.stage not in ('Completed', 'Cancelled', 'Refunded'))
      and ($7::date is null or (b.created_at at time zone 'Asia/Kolkata')::date >= $7) and ($8::date is null or (b.created_at at time zone 'Asia/Kolkata')::date <= $8)`,
  [staff.branchId, like(input.q), input.stage, input.type, input.channel, input.open, input.from, input.to], input.page, 'created_at desc, id')))

/** Found by its own id, or by the id of its website order or kitchen ticket. */
export async function orderDetails(anyId: string) {
  const bill = await one(
    `select b.*, w.name as waiter, d.name as rider from coterie.dine_bills b left join coterie.employees w on w.id = b.waiter_id
       left join coterie.employees d on d.id = b.delivery_staff_id
      where b.id = $1 or b.web_order_id = $1 or b.id = (select bill_id from coterie.dine_orders where id = $1)`, [anyId])
  if (!bill) throw new UserError('Order not found')
  const billId = bill.id
  const money = await moneyOf(billId)
  return {
    bill: { ...bill, ...money, due: bill.status === 'open' ? Math.max(round2(bill.total - money.paid + money.refunded), 0) : 0 },
    items: await many(`select i.*, o.kot_number from coterie.order_items i join coterie.dine_orders o on o.id = i.ticket_id where i.bill_id = $1 order by i.created_at, i.id`, [billId]),
    tickets: await many('select id, kot_number, source, status, note, priority, waiter_name, created_at from coterie.dine_orders where bill_id = $1 order by created_at', [billId]),
    payments: await many(`select id, amount, tip, method, reference, payment_id, paid_at from coterie.dine_payments where bill_id = $1 and status = 'paid' order by paid_at`, [billId]),
    refunds: await many('select * from coterie.refunds where bill_id = $1 order by created_at', [billId]),
    events: await many('select type, details, staff_name, created_at from coterie.order_events where bill_id = $1 order by id', [billId]),
  }
}
orderRoutes.get('/orders/details', ...route('orders.view', billOnly, ({ input }) => orderDetails(input.billId)))

// ---------------------------------------------------------------- changing an order

orderRoutes.post('/orders/items/status', ...route(['kitchen.update', 'tables.service'], z.object({
  itemIds: z.array(id).min(1).max(200), status: z.enum(ITEM_STATUSES).exclude(['Cancelled', 'New']),
}), async ({ input, staff }) => {
  if (!can(staff, 'kitchen.update') && input.status !== 'Served') throw new UserError('Only the kitchen can change this.')
  const found = await many('select id, bill_id from coterie.order_items where id = any($1)', [input.itemIds])
  for (const billId of [...new Set(found.map((i) => i.bill_id))].sort()) {
    const bill = await lockBill(billId)
    // Read again now that nobody else can change them; dishes cancelled in the meantime are left alone
    const mine = await many(`select * from coterie.order_items where id = any($1) and bill_id = $2 and status <> 'Cancelled'`, [input.itemIds, billId])
    if (!mine.length) throw new UserError('This dish was cancelled.')
    await setItemStatus(bill, mine, input.status, staff)
  }
}))

orderRoutes.post('/orders/items/cancel', ...route('orders.cancel', z.object({ billId: id, itemIds: z.array(id).min(1), reason }), async ({ input, staff }) => {
  await cancelItems(input.billId, input.itemIds, input.reason, staff)
  await audit(staff, 'Cancelled dishes', 'order', input.billId, { reason: input.reason, dishes: input.itemIds.length })
}))
orderRoutes.post('/orders/cancel', ...route('orders.cancel', z.object({ billId: id, reason }), async ({ input, staff }) => {
  await cancelItems(input.billId, null, input.reason, staff)
  await audit(staff, 'Cancelled an order', 'order', input.billId, { reason: input.reason })
}))

const openOnly = (bill: any) => {
  if (bill.status !== 'open') throw new UserError('This bill is already closed.')
  if (bill.invoice_number) throw new UserError('The invoice is already printed, so the bill can no longer change.')
  return bill
}
/** Changes some columns of an open bill and works it out again. */
async function changeBill(billId: string, values: Record<string, unknown>, label: string, details: string, staff: Staff) {
  const bill = openOnly(await lockBill(billId))
  const keys = Object.keys(values)
  await query(`update coterie.dine_bills set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [billId, ...Object.values(values)])
  await event(bill, label, details, staff)
  const fresh = await refreshBill(billId)
  const { paid, refunded } = await moneyOf(billId)
  if (fresh.total < round2(paid - refunded)) throw new UserError('More than that is already paid. Give a refund first.')
  await closeIfSettled(fresh)
}

/** Above the limit in Settings, someone who may approve discounts must sign with their own login. */
async function approver(percent: number, staff: Staff, login: { username: string; password: string } | null) {
  const { billing } = await getSettings(staff.branchId)
  if (can(staff, 'discounts.approve') || (percent <= billing.discountApprovalPercent && can(staff, 'discounts.give'))) return staff.name
  if (!login?.username) throw new UserError(`Discounts above ${billing.discountApprovalPercent}% need a manager to sign in below.`)
  const person = await one(
    `select e.name, e.password from coterie.employees e where e.username = $1 and e.status = 'active' and (e.role_id in ('owner', 'super_admin')
        or exists (select 1 from coterie.role_permissions p where p.role_id = e.role_id and p.permission = 'discounts.approve'))`, [login.username.toLowerCase()])
  if (!person?.password || !(await bcrypt.compare(login.password, person.password))) throw new UserError('This manager login is not right.')
  return person.name as string
}
orderRoutes.post('/orders/discount', ...route(['discounts.give', 'discounts.approve'], z.object({
  billId: id, percent: z.coerce.number().min(0).max(100).default(0), flat: amount.default(0), reason: text(300),
  approver: z.object({ username: text(40), password: z.string().max(200).default('') }).nullable().default(null),
}), async ({ input, staff }) => {
  const bill = await one('select subtotal from coterie.dine_bills where id = $1', [input.billId])
  if (!bill) throw new UserError('Order not found')
  if ((input.percent || input.flat) && !input.reason) throw new UserError('Please write why.')
  const share = input.percent + (bill.subtotal ? input.flat / bill.subtotal * 100 : 0)
  const by = share > 0 ? await approver(share, staff, input.approver) : ''
  await changeBill(input.billId, { discount_percent: input.percent, discount_flat: input.flat, discount_reason: input.reason, discount_by: by },
    'Discount', `${input.percent ? `${input.percent}%` : `₹${input.flat}`} ${input.reason}${by && ` (approved by ${by})`}`, staff)
  await audit(staff, 'Discount', 'order', input.billId, { percent: input.percent, flat: input.flat, reason: input.reason, approvedBy: by })
}))

orderRoutes.post('/orders/coupon', ...route('orders.create', z.object({ billId: id, code: text(30) }), async ({ input, staff }) => {
  const bill = await one('select subtotal, customer_id from coterie.dine_bills where id = $1', [input.billId])
  if (!bill) throw new UserError('Order not found')
  const coupon = input.code ? await findCoupon(input.code, bill.subtotal, bill.customer_id) : null
  await changeBill(input.billId, { coupon_id: coupon?.id ?? null, coupon_code: coupon?.code ?? '', coupon_discount: coupon?.discount ?? 0 },
    'Coupon', coupon?.code ?? 'removed', staff)
}))

orderRoutes.post('/orders/points', ...route('payments.take', z.object({ billId: id, points: z.coerce.number().int().min(0) }), async ({ input, staff }) => {
  const bill = openOnly(await lockBill(input.billId))
  if (!bill.customer_id) throw new UserError('Add the customer first.')
  if (bill.points_redeemed) throw new UserError('Points are already used on this bill.')
  await query('select 1 from coterie.customers where id = $1 for update', [bill.customer_id])
  const { loyalty } = await getSettings(bill.branch_id)
  const { points } = await getLoyalty(bill.customer_id)
  if (input.points > points) throw new UserError(`This customer has ${points} points.`)
  if (input.points < loyalty.minPoints) throw new UserError(`Points can be used from ${loyalty.minPoints} on.`)
  const worth = round2(input.points * loyalty.pointValue)
  if (worth > round2(bill.subtotal * loyalty.maxShare)) throw new UserError(`Points can pay for at most ${loyalty.maxShare * 100}% of the dishes.`)
  await query(`insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, note) values ($1, $2, 'redeem', $3, $4, $5)`,
    [bill.branch_id, bill.customer_id, -input.points, `bill:${bill.id}`, bill.order_number])
  await changeBill(input.billId, { points_redeemed: input.points, points_discount: worth }, 'Points', `${input.points} used`, staff)
}))

orderRoutes.post('/orders/customer', ...route('orders.create', z.object({
  billId: id, phone: need(20), name: text(100), guests: maybe(z.coerce.number().int().min(1).max(200)),
}), async ({ input, staff }) => {
  const customer = await customerByPhone(input.phone, input.name)
  if (!customer) throw new UserError('Please check the phone number.')
  const bill = await lockBill(input.billId)
  if (bill.points_redeemed) throw new UserError('Points of the current customer are already used on this bill.')
  await query(`update coterie.dine_bills set customer_id = $2, customer_name = $3, phone = $4, guests = coalesce($5, guests) where id = $1`,
    [input.billId, customer.id, customer.name === 'Guest' ? '' : customer.name, customer.phone, input.guests])
  await event(bill, 'Customer', customer.name, staff)
}))
orderRoutes.post('/orders/charges', ...route('payments.take', z.object({ billId: id, servicePercent: z.coerce.number().min(0).max(30), deliveryCharge: amount }),
  ({ input, staff }) => changeBill(input.billId, { service_percent: input.servicePercent, delivery_charge: input.deliveryCharge },
    'Charges', `service ${input.servicePercent}%, delivery ₹${input.deliveryCharge}`, staff)))

orderRoutes.post('/orders/transfer', ...route('orders.edit', z.object({ billId: id, tableId: id }), async ({ input, staff }) => {
  const now = await one('select table_id from coterie.dine_bills where id = $1', [input.billId])
  // Both tables in one fixed order, so two transfers can never wait for each other
  await query('select 1 from coterie.dining_tables where id = any($1) order by id for update', [[now?.table_id, input.tableId].filter(Boolean)])
  const bill = await lockBill(input.billId)
  if (bill.status !== 'open' || bill.order_type !== 'dine_in') throw new UserError('Only open table orders can move.')
  const table = await one('select * from coterie.dining_tables where id = $1 and is_active', [input.tableId])
  if (!table || table.status === 'maintenance' || table.merged_into) throw new UserError('This table cannot be used right now.')
  if (await one(`select 1 as x from coterie.dine_bills where table_id = $1 and status = 'open'`, [table.id])) throw new UserError('That table has an open bill. Merge the bills instead.')
  await query('update coterie.dine_bills set table_id = $2, table_number = $3 where id = $1', [bill.id, table.id, table.table_number])
  await query('update coterie.dine_orders set table_id = $2, table_number = $3 where bill_id = $1', [bill.id, table.id, table.table_number])
  await query(`update coterie.dining_tables set status = 'occupied' where id = $1`, [table.id])
  if (bill.table_id) await query(`update coterie.dining_tables set status = 'cleaning' where id = $1 and status = 'occupied'`, [bill.table_id])
  await event(bill, 'Moved', `Table ${bill.table_number || '-'} to ${table.table_number}`, staff)
}))

/** Everything of one bill goes to another. The emptied bill stays on record. */
export async function mergeBills(fromId: string, intoId: string, staff: Staff) {
  if (fromId === intoId) throw new UserError('Choose another bill.')
  const pair = await many('select table_id from coterie.dine_bills where id = any($1)', [[fromId, intoId]])
  await query('select 1 from coterie.dining_tables where id = any($1) order by id for update', [pair.map((b) => b.table_id).filter(Boolean)])
  await query('select 1 from coterie.dine_bills where id = any($1) order by id for update', [[fromId, intoId]])
  const from = openOnly(await lockBill(fromId))
  const into = openOnly(await lockBill(intoId))
  if (from.web_order_id || into.web_order_id) throw new UserError('Website orders cannot be merged.')
  if (from.points_redeemed) throw new UserError('Points were used on this bill, so it cannot be merged.')
  await asSystem(async () => {
    await query('update coterie.dine_orders set bill_id = $2, table_id = $3, table_number = $4 where bill_id = $1', [fromId, intoId, into.table_id, into.table_number])
    await query('update coterie.order_items set bill_id = $2 where bill_id = $1', [fromId, intoId])
    await query('update coterie.dine_payments set bill_id = $2 where bill_id = $1', [fromId, intoId])
    await query('update coterie.refunds set bill_id = $2 where bill_id = $1', [fromId, intoId])
  })
  await query(`update coterie.dine_bills set status = 'void', stage = 'Cancelled', merged_into = $2, cancel_reason = $3, subtotal = 0, discount = 0, service_charge = 0,
      taxable = 0, tax = 0, tax_lines = '[]', round_off = 0, total = 0 where id = $1`, [fromId, intoId, `Merged into ${into.order_number}`])
  await event(from, 'Merged', `into ${into.order_number}`, staff)
  await event(into, 'Merged', `with ${from.order_number}`, staff)
  await closeIfSettled(await refreshBill(intoId))
  return { from, into }
}
orderRoutes.post('/orders/merge', ...route('orders.edit', z.object({ billId: id, intoId: id }), async ({ input, staff }) => {
  const { from } = await mergeBills(input.billId, input.intoId, staff)
  if (from.table_id) await query(`update coterie.dining_tables set status = 'cleaning' where id = $1 and status = 'occupied'`, [from.table_id])
}))

/** Some dishes go on a bill of their own, for guests who each pay for what they had. */
orderRoutes.post('/orders/split', ...route('orders.edit', z.object({
  billId: id, items: z.array(z.object({ id, quantity: z.coerce.number().int().min(1) })).min(1, 'choose the dishes for the new bill'),
}), async ({ input, staff }) => {
  const bill = openOnly(await lockBill(input.billId))
  if (bill.web_order_id) throw new UserError('Website orders cannot be split.')
  const all = await many(`select * from coterie.order_items where bill_id = $1 and status <> 'Cancelled' for update`, [bill.id])
  const taken = input.items.map((want) => ({ want, item: all.find((i) => i.id === want.id) }))
  if (taken.some(({ want, item }) => !item || want.quantity > item.quantity)) throw new UserError('Please check the quantities.')
  if (taken.reduce((n, { want }) => n + want.quantity, 0) >= all.reduce((n, i) => n + i.quantity, 0)) throw new UserError('Leave at least one dish on the first bill.')
  const second = await openBill({
    branchId: bill.branch_id, channel: bill.channel, orderType: bill.order_type, waiterId: bill.waiter_id, who: staff, note: `Split from ${bill.order_number}`,
  })
  // table_id stays empty: a table has one main bill. The number is kept for the waiter and the invoice.
  await query(`update coterie.dine_bills set table_number = $2, service_percent = $3, prices_include_tax = $4, discount_percent = $5, discount_reason = $6, discount_by = $7 where id = $1`,
    [second.id, bill.table_number, bill.service_percent, bill.prices_include_tax, bill.discount_percent, bill.discount_reason, bill.discount_by])
  const tickets = new Map<string, string>()
  for (const { want, item } of taken) {
    if (!tickets.has(item.ticket_id)) {
      const { rows: [copy] } = await query(
        `insert into coterie.dine_orders (branch_id, bill_id, table_number, items, note, total, status, ready_in_minutes, request_id, source, waiter_name, kot_number, created_at, priority)
         select branch_id, $2, table_number, '[]', note, 0, status, ready_in_minutes, gen_random_uuid()::text, source, waiter_name, kot_number || '-' || $3, created_at, priority
           from coterie.dine_orders where id = $1 returning id`, [item.ticket_id, second.id, second.order_number])
      tickets.set(item.ticket_id, copy.id)
    }
    const ticketId = tickets.get(item.ticket_id)!
    if (want.quantity === item.quantity) {
      await query('update coterie.order_items set bill_id = $2, ticket_id = $3 where id = $1', [item.id, second.id, ticketId])
    } else {
      await query('update coterie.order_items set quantity = quantity - $2 where id = $1', [item.id, want.quantity])
      await query(
        `insert into coterie.order_items (branch_id, bill_id, ticket_id, food_id, name, category, station_id, quantity, unit_price, options, note, tax_rate, prep_mins, status,
            accepted_at, cooking_at, ready_at, served_at, stock_used_at, unit_cost, created_at)
         select branch_id, $2, $3, food_id, name, category, station_id, $4, unit_price, options, note, tax_rate, prep_mins, status,
            accepted_at, cooking_at, ready_at, served_at, stock_used_at, unit_cost, created_at from coterie.order_items where id = $1`,
        [item.id, second.id, ticketId, want.quantity])
    }
  }
  for (const ticketId of [...tickets.keys(), ...tickets.values()]) {
    await query(
      `update coterie.dine_orders o set items = coalesce(x.items, '[]'), total = coalesce(x.total, 0), status = case when x.items is null then 'Cancelled' else o.status end
         from (select jsonb_agg(jsonb_build_object('foodId', food_id, 'name', name, 'price', unit_price, 'quantity', quantity) order by created_at, id) as items,
                      sum(quantity * unit_price) as total from coterie.order_items where ticket_id = $1 and status <> 'Cancelled') x where o.id = $1`, [ticketId])
  }
  const first = await refreshBill(bill.id)
  const { paid, refunded } = await moneyOf(bill.id)
  if (first.total < round2(paid - refunded)) throw new UserError('More than the rest of this bill is already paid.')
  await event(bill, 'Split', `to ${second.order_number}`, staff)
  await refreshBill(second.id)
  return { billId: second.id, orderNumber: second.order_number }
}))

// ---------------------------------------------------------------- money

const payment = z.object({
  method: z.enum(['cash', 'upi', 'card', 'aggregator']), amount: positive, tip: amount.default(0), reference: text(80),
})
orderRoutes.post('/orders/pay', ...route('payments.take', z.object({ billId: id, payments: z.array(payment).min(1).max(20) }), async ({ input, staff }) => {
  const bill = await takePayments(input.billId, input.payments, staff)
  return { status: bill.status, stage: bill.stage }
}))
orderRoutes.post('/orders/invoice', ...route('payments.take', billOnly, async ({ input, staff }) => {
  const bill = await makeInvoice(input.billId, staff)
  return { invoiceNumber: bill.invoice_number }
}))
orderRoutes.post('/orders/reprint', ...route('orders.view', z.object({ billId: id, what: z.enum(['KOT', 'Bill']) }), async ({ input, staff }) => {
  await event(await lockBill(input.billId), `${input.what} printed`, '', staff)
}))
orderRoutes.post('/orders/delivery', ...route(['delivery.manage', 'delivery.own'], z.object({
  billId: id, step: z.enum(['Food Processing', 'Out for delivery', 'Delivered']), method: z.enum(['cash', 'upi']).default('cash'),
}), async ({ input, staff }) => {
  await mayDeliver(input.billId, staff)
  await asSystem(() => moveDelivery(input.billId, input.step, staff, input.method))
}))
async function mayDeliver(billId: string, staff: Staff) {
  if (can(staff, 'delivery.manage')) return
  const mine = await one('select 1 as x from coterie.dine_bills where id = $1 and delivery_staff_id = $2', [billId, staff.id])
  if (!mine) throw new UserError('This order is not assigned to you.')
}
orderRoutes.post('/orders/rider', ...route('delivery.manage', z.object({ billId: id, employeeId: maybe(id) }), async ({ input, staff }) => {
  const bill = await lockBill(input.billId)
  const rider = input.employeeId ? await one(`select id, name from coterie.employees where id = $1 and status = 'active'`, [input.employeeId]) : null
  if (input.employeeId && !rider) throw new UserError('Employee not found')
  await query('update coterie.dine_bills set delivery_staff_id = $2 where id = $1', [bill.id, rider?.id ?? null])
  await event(bill, 'Rider', rider?.name ?? 'removed', staff)
  if (rider && rider.id !== staff.id && rider.id !== bill.delivery_staff_id) {
    whenSaved(() => tellStaff({ branchId: bill.branch_id, to: { employeeId: rider.id }, title: 'New delivery for you', body: `Order ${bill.order_number}`, path: '/delivery' }))
  }
}))
/** What a rider sees: only their own deliveries, with the address and what to collect. */
orderRoutes.get('/deliveries', ...route(['delivery.manage', 'delivery.own'], none, async ({ staff }) => ({
  orders: await many(
    `select b.id, b.order_number, b.channel, b.stage, b.customer_name, b.phone, b.delivery_address, b.note, b.created_at, b.picked_up_at, b.delivered_at, b.total,
            b.delivery_staff_id, d.name as rider, b.status,
            (select string_agg(i.quantity || ' × ' || i.name, ', ' order by i.created_at) from coterie.order_items i where i.bill_id = b.id and i.status <> 'Cancelled') as dishes,
            case when b.status = 'open' then b.total - (select coalesce(sum(amount), 0) from coterie.dine_payments p where p.bill_id = b.id and p.status = 'paid') else 0 end as due
       from coterie.dine_bills b left join coterie.employees d on d.id = b.delivery_staff_id
      where b.order_type = 'delivery' and b.stage <> 'Refunded' and (b.delivered_at is null or b.delivered_at > now() - interval '12 hours')
        and (b.stage <> 'Cancelled' or b.created_at > now() - interval '24 hours')
        and ($1 or b.delivery_staff_id = $2) order by b.created_at desc limit 100`, [can(staff, 'delivery.manage'), staff.id]),
  riders: can(staff, 'delivery.manage') ? await many(`select id, name from coterie.employees where department = 'Delivery' and status = 'active' order by name`) : [],
})))

/** Older deliveries. A rider only finds their own. */
orderRoutes.get('/deliveries/history', ...route(['delivery.manage', 'delivery.own'], paging.extend(period), ({ input, staff }) => pageOf(
  `select b.id, b.order_number, b.stage, b.customer_name, b.delivery_address, b.total, b.created_at, b.picked_up_at, b.delivered_at, d.name as rider,
          (select string_agg(i.quantity || ' × ' || i.name, ', ' order by i.created_at) from coterie.order_items i where i.bill_id = b.id and i.status <> 'Cancelled') as dishes
     from coterie.dine_bills b left join coterie.employees d on d.id = b.delivery_staff_id
    where b.branch_id = $1 and b.order_type = 'delivery' and (b.delivered_at is not null or b.stage in ('Cancelled', 'Refunded')) and ($2 or b.delivery_staff_id = $3)
      and ($4 = '%%' or b.order_number ilike $4 or b.customer_name ilike $4)
      and ($5::date is null or (b.created_at at time zone 'Asia/Kolkata')::date >= $5) and ($6::date is null or (b.created_at at time zone 'Asia/Kolkata')::date <= $6)`,
  [staff.branchId, can(staff, 'delivery.manage'), staff.id, like(input.q), input.from, input.to], input.page, 'created_at desc, id')))

/** Not inside route(): Razorpay is asked between two separate saves, see giveRefund. */
export const refundInput = z.object({ paymentId: id, amount: positive, reason })
export { giveRefund }
