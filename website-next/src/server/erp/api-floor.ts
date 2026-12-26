import { Router } from 'express'
import { z } from 'zod'
import { asSystem, query, whenSaved } from '../config/db.js'
import { diningTables } from '../db/tables.js'
import { openTableBill } from '../services/dineIn.js'
import { normalizePhone, notify } from '../services/whatsapp.js'
import { localDateKey } from '../utils/time.js'
import { UserError } from '../utils/UserError.js'
import { mergeBills } from './api-orders.ts'
import { amount, audit, day, id, like, many, maybe, need, none, one, pageOf, paging, route, text } from './http.ts'
import { addTicket, customerByPhone, event, openSession, readDishes } from './orders.ts'
import { bookingTimes } from './reservations.ts'
import { resource } from './resource.ts'
import { getSettings } from './settings.ts'

export const floorRoutes = Router()

// ---------------------------------------------------------------- kitchen

resource(floorRoutes, 'stations', {
  table: 'kitchen_stations', read: null, write: 'menu.manage', orderBy: 'sort, name', remove: 'deactivate',
  fields: z.object({ name: need(60), categories: z.array(z.string().max(60)).default([]), sort: z.coerce.number().int().min(0).max(999).default(0), isActive: z.boolean().default(true) }),
})

floorRoutes.get('/kitchen', ...route('kitchen.view', none, async ({ staff }) => ({
  now: new Date(),
  tickets: await many(
    `select o.id, o.kot_number, o.table_number, o.note, o.priority, o.waiter_name, o.source, o.created_at, o.ready_in_minutes, o.bill_id, b.order_number, b.order_type, b.channel,
            jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity, 'options', i.options, 'note', i.note, 'status', i.status,
                'stationId', i.station_id, 'prepMins', i.prep_mins, 'cookingAt', i.cooking_at) order by i.created_at, i.id) as items
       from coterie.dine_orders o join coterie.dine_bills b on b.id = o.bill_id join coterie.order_items i on i.ticket_id = o.id and i.status not in ('Cancelled', 'Served')
      where o.branch_id = $1 and o.status not in ('Served', 'Cancelled')
      group by o.id, b.id order by o.priority desc, o.created_at`, [staff.branchId]),
  calls: await many(`select id, table_number, reason, created_at from coterie.waiter_calls where status = 'open' and branch_id = $1 order by created_at`, [staff.branchId]),
  stations: await many('select id, name from coterie.kitchen_stations where is_active and branch_id = $1 order by sort, name', [staff.branchId]),
})))
/** What left the kitchen today, newest first. */
floorRoutes.get('/kitchen/completed', ...route('kitchen.view', none, async ({ staff }) => ({
  tickets: await many(
    `select o.id, o.kot_number, o.table_number, o.waiter_name, o.created_at, o.served_at, b.order_number, b.order_type, b.channel,
            jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity, 'options', i.options, 'note', i.note) order by i.created_at, i.id) as items
       from coterie.dine_orders o join coterie.dine_bills b on b.id = o.bill_id join coterie.order_items i on i.ticket_id = o.id and i.status = 'Served'
      where o.branch_id = $1 and o.status = 'Served' and (o.served_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
      group by o.id, b.id order by o.served_at desc limit 60`, [staff.branchId]),
})))
floorRoutes.post('/calls/done', ...route(['tables.service', 'kitchen.update'], z.object({ id }), async ({ input }) => {
  await query(`update coterie.waiter_calls set status = 'done' where id = $1`, [input.id])
}))
floorRoutes.post('/kitchen/priority', ...route('kitchen.update', z.object({ ticketId: id, priority: z.boolean() }), async ({ input }) => {
  await query('update coterie.dine_orders set priority = $2 where id = $1', [input.ticketId, input.priority])
}))
floorRoutes.post('/kitchen/station', ...route('kitchen.update', z.object({ itemId: id, stationId: maybe(id) }), async ({ input }) => {
  await query('update coterie.order_items set station_id = $2 where id = $1', [input.itemId, input.stationId])
}))

// ---------------------------------------------------------------- tables

floorRoutes.get('/floor', ...route('tables.view', none, async ({ staff }) => ({
  tables: await many(
    `select t.id, t.table_number, t.table_name, t.capacity, t.floor, t.section, t.table_type, t.location, t.status, t.is_active, t.pos_x, t.pos_y, t.waiter_id, w.name as waiter,
            t.merged_into, m.table_number as merged_number, b.id as bill_id, b.order_number, b.total, b.stage, b.guests, b.customer_name, b.created_at as occupied_since,
            (select jsonb_build_object('id', k.id, 'name', k.name, 'time', k.time, 'guests', k.guests) from coterie.bookings k where k.table_id = t.id and k.status in ('Pending', 'Confirmed')
                and k.starts_at between now() - interval '1 hour' and now() + interval '12 hours' order by k.starts_at limit 1) as next_booking,
            exists (select 1 from coterie.waiter_calls c where c.table_id = t.id and c.status = 'open') as calling
       from coterie.dining_tables t left join coterie.employees w on w.id = t.waiter_id left join coterie.dining_tables m on m.id = t.merged_into
       left join coterie.dine_bills b on b.table_id = t.id and b.status = 'open'
      where t.branch_id = $1 order by t.floor, length(t.table_number), t.table_number`, [staff.branchId]),
  waiters: await many(`select id, name from coterie.employees where department = 'Service' and status = 'active' and branch_id = $1 order by name`, [staff.branchId]),
  me: staff.id,
})))
/** The table behind a scanned QR code. */
floorRoutes.get('/floor/scan', ...route('tables.view', z.object({ token: need(200) }), async ({ input, staff }) => {
  const table = await one('select id, table_number, is_active from coterie.dining_tables where qr_token = $1 and branch_id = $2', [input.token, staff.branchId])
  if (!table) throw new UserError('This QR code belongs to no table of this branch. It may be an old print.')
  return { table }
}))
floorRoutes.post('/floor/status', ...route('tables.service', z.object({ tableId: id, status: z.enum(['available', 'reserved', 'cleaning', 'maintenance']) }), async ({ input, staff }) => {
  const table = await one('select * from coterie.dining_tables where id = $1 for update', [input.tableId])
  if (!table) throw new UserError('Table not found')
  if (await one(`select 1 as x from coterie.dine_bills where table_id = $1 and status = 'open'`, [table.id])) throw new UserError('This table still has an open bill.')
  await query('update coterie.dining_tables set status = $2 where id = $1', [table.id, input.status])
  await audit(staff, 'Table status', 'table', table.id, { table: table.table_number, from: table.status, to: input.status })
}))
floorRoutes.post('/floor/waiter', ...route('tables.service', z.object({ tableId: id, waiterId: maybe(id) }), async ({ input }) => {
  await query('update coterie.dining_tables set waiter_id = $2 where id = $1', [input.tableId, input.waiterId])
  await query(`update coterie.dine_bills set waiter_id = $2 where table_id = $1 and status = 'open'`, [input.tableId, input.waiterId])
}))
floorRoutes.post('/floor/layout', ...route('tables.manage', z.object({
  tables: z.array(z.object({ id, x: z.coerce.number().int().min(0).max(100), y: z.coerce.number().int().min(0).max(100) })).max(300),
}), async ({ input }) => {
  for (const t of input.tables) await query('update coterie.dining_tables set pos_x = $2, pos_y = $3 where id = $1', [t.id, t.x, t.y])
}))
floorRoutes.post('/floor/details', ...route('tables.manage', z.object({ id, floor: need(40), section: text(40), tableType: text(40) }), async ({ input }) => {
  await query('update coterie.dining_tables set floor = $2, section = $3, table_type = $4 where id = $1', [input.id, input.floor, input.section, input.tableType])
}))
floorRoutes.post('/floor/join', ...route('orders.edit', z.object({ tableId: id, intoId: id }), async ({ input, staff }) => {
  if (input.tableId === input.intoId) throw new UserError('Choose another table.')
  await query('select 1 from coterie.dining_tables where id = any($1) order by id for update', [[input.tableId, input.intoId]])
  const [a, b] = [await one('select * from coterie.dining_tables where id = $1', [input.tableId]), await one('select * from coterie.dining_tables where id = $1', [input.intoId])]
  if (!a || !b || a.merged_into || b.merged_into || await one('select 1 as x from coterie.dining_tables where merged_into = $1', [a.id])) throw new UserError('One of these tables is already joined.')
  const bill = async (tableId: string) => (await one(`select id from coterie.dine_bills where table_id = $1 and status = 'open'`, [tableId]))?.id
  const [billA, billB] = [await bill(a.id), await bill(b.id)]
  if (billA && billB) await mergeBills(billA, billB, staff)
  else if (billA) {
    await query('update coterie.dine_bills set table_id = $2, table_number = $3 where id = $1', [billA, b.id, b.table_number])
    await query('update coterie.dine_orders set table_id = $2, table_number = $3 where bill_id = $1', [billA, b.id, b.table_number])
  }
  await query(`update coterie.dining_tables set merged_into = $2, status = 'occupied' where id = $1`, [a.id, b.id])
  if (billA || billB) await query(`update coterie.dining_tables set status = 'occupied' where id = $1`, [b.id])
  await audit(staff, 'Joined tables', 'table', a.id, { from: a.table_number, into: b.table_number })
}))
floorRoutes.post('/floor/separate', ...route('orders.edit', z.object({ tableId: id }), async ({ input }) => {
  await query(`update coterie.dining_tables set merged_into = null, status = 'cleaning' where id = $1 and merged_into is not null`, [input.tableId])
}))

// ---------------------------------------------------------------- reservations

const bookingFields = z.object({
  id: id.optional(), name: need(100), phone: need(20), email: text(150), date: day, time: z.string().regex(/^\d{1,2}:\d{2} (AM|PM)$/, 'choose a time'),
  guests: z.coerce.number().int().min(1).max(100), tableId: maybe(id), occasion: text(100), specialRequests: text(1000),
  durationMins: maybe(z.coerce.number().int().min(15).max(720)), source: z.enum(['phone', 'walk_in', 'website']).default('phone'),
  advancePaid: amount.default(0), advanceMethod: z.enum(['', 'cash', 'upi', 'card']).default(''),
})
floorRoutes.get('/reservations', ...route('reservations.view', paging.extend({ from: maybe(day), to: maybe(day), status: text(20), id: text(24) }), ({ input, staff }) => pageOf(
  `select k.* from coterie.bookings k where k.branch_id = $1 and ($2 = '%%' or k.name ilike $2 or k.phone like $2 or k.email ilike $2)
      and ($3 = '' or k.status = $3) and ($4::date is null or (coalesce(k.starts_at, k.date) at time zone 'Asia/Kolkata')::date >= $4)
      and ($5::date is null or (coalesce(k.starts_at, k.date) at time zone 'Asia/Kolkata')::date <= $5) and ($6 = '' or k.id = $6)`,
  [staff.branchId, like(input.q), input.status, input.from, input.to, input.id], input.page, 'starts_at, id')))
/** How many bookings there are in each state, and today. */
floorRoutes.get('/reservations/counts', ...route('reservations.view', none, ({ staff }) => one(
  `select count(*) as total, count(*) filter (where status = 'Pending') as pending, count(*) filter (where status = 'Confirmed') as confirmed, count(*) filter (where status = 'Completed') as completed,
          count(*) filter (where status = 'Cancelled') as cancelled, count(*) filter (where (coalesce(starts_at, date) at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date) as today
     from coterie.bookings where branch_id = $1`, [staff.branchId])))
/** Number of guests per day, for the calendar. */
floorRoutes.get('/reservations/month', ...route('reservations.view', z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), async ({ input, staff }) => ({
  days: await many(
    `select (starts_at at time zone 'Asia/Kolkata')::date as day, count(*) as bookings, sum(nullif(regexp_replace(guests, '\\D', '', 'g'), '')::int) as guests
       from coterie.bookings where branch_id = $1 and status not in ('Cancelled', 'No Show') and to_char(starts_at at time zone 'Asia/Kolkata', 'YYYY-MM') = $2
      group by 1 order by 1`, [staff.branchId, input.month]),
})))
floorRoutes.get('/reservations/tables', ...route('reservations.view', z.object({
  date: day, time: z.string(), guests: z.coerce.number().default(1), except: text(24), durationMins: maybe(z.coerce.number()),
}), async ({ input, staff }) => {
  const { startsAt, endsAt } = await bookingTimes(input.date, input.time, staff.branchId, input.durationMins ?? undefined)
  return {
    tables: await many(
      `select t.id, t.table_number, t.table_name, t.capacity from coterie.dining_tables t where t.branch_id = $1 and t.is_active and t.status <> 'maintenance' and t.capacity >= $2
          and not exists (select 1 from coterie.bookings k where k.table_id = t.id and k.id <> $5 and k.status in ('Pending', 'Confirmed', 'Seated') and k.starts_at < $4 and k.ends_at > $3)
        order by t.capacity, length(t.table_number), t.table_number`, [staff.branchId, input.guests, startsAt, endsAt, input.except]),
  }
}))
floorRoutes.post('/reservations', ...route('reservations.manage', bookingFields, async ({ input, staff }) => {
  if (!normalizePhone(input.phone)) throw new UserError('Please check the phone number.')
  if (input.date < localDateKey() && !input.id) throw new UserError('Please choose a date from today on.')
  const { startsAt, endsAt } = await bookingTimes(input.date, input.time, staff.branchId, input.durationMins ?? undefined)
  const table = input.tableId ? await one('select id, table_number, table_name from coterie.dining_tables where id = $1 and is_active', [input.tableId]) : null
  if (input.tableId && !table) throw new UserError('Table not found')
  if (input.advancePaid > 0 && !input.advanceMethod) throw new UserError('Please choose how the advance was paid.')
  const customer = await customerByPhone(input.phone, input.name)
  const values = [input.name, input.email, input.phone, input.date, input.time, String(input.guests), table?.id ?? null, table?.table_number ?? '', table?.table_name ?? '',
    input.occasion, input.specialRequests, startsAt, endsAt, customer?.id ?? null, input.advancePaid, input.advanceMethod]
  if (input.id) {
    const { rowCount } = await query(
      `update coterie.bookings set name=$1, email=$2, phone=$3, date=$4, time=$5, guests=$6, table_id=$7, table_number=$8, table_name=$9, occasion=$10, special_requests=$11,
          starts_at=$12, ends_at=$13, customer_id=$14, advance_paid=$15, advance_method=$16 where id = $17 and status in ('Pending', 'Confirmed')`, [...values, input.id])
    if (!rowCount) throw new UserError('This booking can no longer be changed.')
    return { id: input.id }
  }
  const { rows: [row] } = await query(
    `insert into coterie.bookings (name, email, phone, date, time, guests, table_id, table_number, table_name, occasion, special_requests, starts_at, ends_at, customer_id,
        advance_paid, advance_method, source, status) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'Confirmed') returning id`, [...values, input.source])
  if (input.advancePaid > 0 && input.advanceMethod === 'cash') {
    const session = await openSession(staff.branchId)
    if (session) await asSystem(() => query(`insert into coterie.cash_movements (session_id, type, amount, reason) values ($1, 'deposit', $2, $3)`, [session, input.advancePaid, `Booking advance: ${input.name}`]))
  }
  if (input.source === 'phone') whenSaved(() => notify.bookingConfirmed(input.phone, input.name, input.date, input.time))
  return { id: row.id }
}))
const freeReserved = (tableId: string | null, bookingId: string) => tableId && query(
  `update coterie.dining_tables set status = 'available' where id = $1 and status = 'reserved' and not exists (select 1 from coterie.bookings where table_id = $1 and id <> $2
      and status in ('Pending', 'Confirmed') and (starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date)`, [tableId, bookingId])
const NEXT: Record<string, string[]> = { Pending: ['Confirmed', 'Cancelled', 'No Show'], Confirmed: ['Cancelled', 'No Show'], Seated: ['Completed'] }
floorRoutes.post('/reservations/status', ...route('reservations.manage', z.object({ id, status: z.enum(['Confirmed', 'Cancelled', 'No Show', 'Completed']) }), async ({ input, staff }) => {
  const booking = await one('select * from coterie.bookings where id = $1 for update', [input.id])
  if (!booking) throw new UserError('Booking not found')
  if (!NEXT[booking.status]?.includes(input.status)) throw new UserError(`A ${booking.status.toLowerCase()} booking cannot become ${input.status.toLowerCase()}.`)
  await query('update coterie.bookings set status = $2 where id = $1', [input.id, input.status])
  if (input.status !== 'Confirmed') await freeReserved(booking.table_id, booking.id)
  else whenSaved(() => notify.bookingConfirmed(booking.phone, booking.name, booking.date.toISOString().slice(0, 10), booking.time))
  await audit(staff, 'Booking status', 'booking', input.id, { from: booking.status, to: input.status, name: booking.name })
}))
/** The guests have arrived: their table opens a bill, with pre-ordered dishes and money already paid. */
floorRoutes.post('/reservations/seat', ...route('reservations.manage', z.object({ id, tableId: maybe(id) }), async ({ input, staff }) => {
  const tableId = input.tableId ?? (await one('select table_id from coterie.bookings where id = $1', [input.id]))?.table_id
  if (!tableId) throw new UserError('Please choose a table.')
  await query('select 1 from coterie.dining_tables where id = $1 for update', [tableId])
  const booking = await one('select * from coterie.bookings where id = $1 for update', [input.id])
  if (!booking || !['Pending', 'Confirmed'].includes(booking.status)) throw new UserError('This booking cannot be seated.')
  const table = await diningTables.findOne({ _id: tableId, isActive: true })
  if (!table || ['occupied', 'maintenance', 'cleaning'].includes(table.status)) throw new UserError('This table is not free yet.')
  if (await one(`select 1 as x from coterie.dine_bills where table_id = $1 and status = 'open'`, [tableId])) throw new UserError('This table still has an open bill.')
  let bill = await openTableBill(table, normalizePhone(booking.phone), 'pos', { customerName: booking.name, guests: parseInt(booking.guests) || null, who: staff })
  const dishes = booking.pre_ordered_items as { _id: string; quantity: number; price: number }[]
  if (dishes.length) {
    const lines = await readDishes(dishes.map((d) => ({ id: d._id, quantity: d.quantity })), staff.branchId, { lenient: true })
    // The price the guest agreed to when booking
    lines.forEach((l) => { l.unitPrice = dishes.find((d) => d._id === l.foodId)?.price ?? l.unitPrice })
    bill = (await addTicket(bill, lines, { source: 'website', note: 'Pre-ordered with the booking', who: staff })).bill
  }
  await query(`update coterie.dining_tables set status = 'occupied' where id = $1`, [tableId])
  await asSystem(async () => {
    const early = [
      booking.pre_order_payment && { amount: booking.pre_order_total, method: 'online', reference: `Booking ${booking.payment_id}`, paymentId: booking.payment_id },
      booking.advance_paid > 0 && { amount: booking.advance_paid, method: booking.advance_method, reference: 'Booking advance', paymentId: '' },
    ].filter(Boolean) as { amount: number; method: string; reference: string; paymentId: string }[]
    for (const p of early) {
      await query(`insert into coterie.dine_payments (branch_id, bill_id, amount, method, status, reference, payment_id, paid_at) values ($1,$2,$3,$4,'paid',$5,$6,clock_timestamp())`,
        [bill.branch_id, bill.id, p.amount, p.method, p.reference, p.paymentId])
      await event(bill, 'Payment', `₹${p.amount} paid with the booking`, staff)
    }
  })
  await query(`update coterie.bookings set status = 'Seated', seated_at = clock_timestamp(), bill_id = $2, table_id = $3, table_number = $4 where id = $1`,
    [booking.id, bill.id, tableId, table.tableNumber])
  return { billId: bill.id }
}))
floorRoutes.get('/booking-settings', ...route('reservations.view', none, async ({ staff }) => ({ booking: (await getSettings(staff.branchId)).booking })))
