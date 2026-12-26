import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import { asSystem, query, staffContext, whenSaved, withTransaction } from '../config/db.js'
import upload from '../middleware/upload.js'
import { savePhoto } from '../controllers/foodController.js'
import { runJobs } from '../services/scheduler.js'
import { notify } from '../services/whatsapp.js'
import { localDateKey } from '../utils/time.js'
import { UserError } from '../utils/UserError.js'
import { giveRefund, orderDetails, refundInput } from './api-orders.ts'
import { invoicePdf, partyPdf, reportPdf, toExcel } from './files.ts'
import { amount, audit, camel, day, flag, id, like, many, maybe, need, nextNumber, none, one, pageOf, paging, positive, route, text } from './http.ts'
import { round2 } from './money.ts'
import { customerByPhone, openSession } from './orders.ts'
import { totals, REPORTS, type Report } from './reports.ts'
import { resource } from './resource.ts'
import { DEFAULTS, forgetSettings, getSettings, type SettingsKey } from './settings.ts'
import { again, allow, can, type Staff } from './staff.ts'

export const businessRoutes = Router()
const today = `(now() at time zone 'Asia/Kolkata')::date`
const period = z.object({ from: day, to: day })
const checkPeriod = ({ from, to }: { from: string; to: string }) => {
  if (to < from) throw new UserError('The last day is before the first day.')
  if (Date.parse(to) - Date.parse(from) > 1100 * 86400000) throw new UserError('Please choose at most three years.')
}

/** For answers that are not JSON: files, and refunds that must be saved in two steps. */
const custom = (permission: Parameters<typeof allow>[0], work: (req: Request, res: Response, staff: Staff) => Promise<void>) => [allow(permission), async (req: Request, res: Response) => {
  try { await work(req, res, req.staff!) } catch (error: any) {
    const message = error instanceof UserError ? error.message : error instanceof z.ZodError ? error.issues[0].message : error?.code === 'P0001' ? error.message : null
    if (!message) console.error(`${req.method} ${req.path}:`, error)
    res.status(message ? 200 : 500).json({ success: false, message: message ?? 'Something went wrong. Please try again.' })
  }
}]
const sendFile = (res: Response, name: string, type: string, data: Buffer) =>
  res.setHeader('Content-Type', type).setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\w.-]/g, '-')}"`).setHeader('Cache-Control', 'private, no-store').end(data)

businessRoutes.post('/orders/refund', ...custom('payments.refund', async (req, res, staff) => {
  const input = refundInput.parse(req.body)
  const refund = await giveRefund(input.paymentId, input.amount, input.reason, staff)
  await audit(staff, 'Refund', 'order', refund.bill_id, { amount: input.amount, reason: input.reason, method: refund.method })
  res.json({ success: true, refund: camel(refund) })
}))
/** A refund Razorpay never answered about: staff looked it up in the Razorpay dashboard. */
businessRoutes.post('/orders/refund/settle', ...route('payments.refund', z.object({ refundId: id, done: z.boolean() }), async ({ input, staff }) => {
  const { rows: [refund] } = await query(`update coterie.refunds set status = $2 where id = $1 and status = 'pending' returning *`, [input.refundId, input.done ? 'done' : 'failed'])
  if (!refund) throw new UserError('This refund is not waiting any more.')
  await audit(staff, 'Settled a refund', 'order', refund.bill_id, { done: input.done, amount: refund.amount })
}))
businessRoutes.get('/orders/invoice.pdf', ...custom('orders.view', async (req, res) => {
  const { bill, items, payments } = await withTransaction(() => orderDetails(id.parse(req.query.billId)))
  if (!bill.invoice_number) throw new UserError('Please make the invoice first.')
  sendFile(res, `invoice-${bill.invoice_number}.pdf`, 'application/pdf', await invoicePdf(bill, items.filter((i: any) => i.status !== 'Cancelled'), payments))
}))

// ---------------------------------------------------------------- cash register

resource(businessRoutes, 'registers', {
  table: 'cash_registers', read: null, write: 'settings.manage', orderBy: 'name', remove: 'deactivate', fields: z.object({ name: need(60), isActive: flag.default(true) }),
})
async function sessionTotals(sessionId: string) {
  const s = await one('select * from coterie.register_sessions where id = $1', [sessionId])
  const t = await one(
    `select (select coalesce(sum(amount + tip), 0) from coterie.dine_payments where session_id = $1 and method = 'cash' and status = 'paid') as sales,
            (select coalesce(sum(amount), 0) from coterie.party_payments where session_id = $1 and method = 'cash') as parties,
            (select coalesce(sum(amount), 0) from coterie.refunds where session_id = $1 and method = 'cash' and status <> 'failed') as refunds,
            (select coalesce(sum(amount), 0) from coterie.cash_movements where session_id = $1 and type = 'deposit') as deposits,
            (select coalesce(sum(amount), 0) from coterie.cash_movements where session_id = $1 and type = 'withdrawal') as withdrawals,
            (select coalesce(sum(amount), 0) from coterie.cash_movements where session_id = $1 and type = 'expense') as expenses`, [sessionId])
  return { ...t, opening: s.opening_cash, expected: round2(s.opening_cash + t.sales + t.parties + t.deposits - t.refunds - t.withdrawals - t.expenses) }
}
const mayUse = (session: any, staff: Staff) => {
  if (!session || session.status !== 'open') throw new UserError('This register is not open.')
  if (session.cashier_id && session.cashier_id !== staff.id && !can(staff, 'register.manage')) throw new UserError(`This register belongs to ${session.cashier_name}.`)
}
businessRoutes.get('/register', ...route('register.use', none, async ({ staff }) => {
  const open = await many(
    `select s.*, r.name as register from coterie.register_sessions s join coterie.cash_registers r on r.id = s.register_id where s.status = 'open' and s.branch_id = $1 and ($2 or s.cashier_id is not distinct from $3) order by s.opened_at`,
    [staff.branchId, can(staff, 'register.manage'), staff.id || null])
  return {
    sessions: await Promise.all(open.map(async (s) => ({
      ...s, totals: await asSystem(() => sessionTotals(s.id)), movements: await many('select m.*, e.name as by from coterie.cash_movements m left join coterie.employees e on e.id = m.created_by where m.session_id = $1 order by m.created_at', [s.id]),
    }))),
    free: await many(`select id, name from coterie.cash_registers r where r.is_active and r.branch_id = $1 and not exists (select 1 from coterie.register_sessions s where s.register_id = r.id and s.status = 'open') order by name`, [staff.branchId]),
  }
}))
businessRoutes.post('/register/open', ...route('register.use', z.object({ registerId: id, openingCash: amount }), async ({ input, staff }) => {
  if (staff.id && await one(`select 1 as x from coterie.register_sessions where cashier_id = $1 and status = 'open'`, [staff.id])) throw new UserError('You already have an open register.')
  const { rowCount } = await query('insert into coterie.register_sessions (register_id, cashier_id, cashier_name, opening_cash) values ($1,$2,$3,$4) on conflict do nothing', [input.registerId, staff.id || null, staff.name, input.openingCash])
  if (!rowCount) throw new UserError('This register is already open.')
  await audit(staff, 'Opened a register', 'register', input.registerId, { cash: input.openingCash })
}))
businessRoutes.post('/register/move', ...route('register.use', z.object({ sessionId: id, type: z.enum(['deposit', 'withdrawal']), amount: positive, reason: need(200) }), async ({ input, staff }) => {
  mayUse(await one('select * from coterie.register_sessions where id = $1 for update', [input.sessionId]), staff)
  if (input.type === 'withdrawal' && input.amount > (await asSystem(() => sessionTotals(input.sessionId)) as any).expected) throw new UserError('There is not that much cash in the register.')
  await query('insert into coterie.cash_movements (session_id, type, amount, reason) values ($1,$2,$3,$4)', [input.sessionId, input.type, input.amount, input.reason])
}))
businessRoutes.post('/register/close', ...route('register.use', z.object({ sessionId: id, countedCash: amount, note: text(500) }), async ({ input, staff }) => {
  const session = await one('select * from coterie.register_sessions where id = $1 for update', [input.sessionId])
  mayUse(session, staff)
  const t = await asSystem(() => sessionTotals(session.id)) as any
  const difference = round2(input.countedCash - t.expected)
  if (difference && !input.note) throw new UserError(`The cash differs by ₹${difference}. Please write why.`)
  const methods = await asSystem(() => many(`select method, sum(amount) as amount from coterie.dine_payments where branch_id = $1 and status = 'paid' and method <> 'cash' and paid_at >= $2 and created_by is not distinct from $3 group by method`, [session.branch_id, session.opened_at, session.cashier_id]))
  await query(`update coterie.register_sessions set status = 'closed', expected_cash = $2, counted_cash = $3, difference = $4, note = $5, summary = $6, closed_at = clock_timestamp() where id = $1`,
    [session.id, t.expected, input.countedCash, difference, input.note, JSON.stringify({ ...t, otherMethods: methods })])
  await audit(staff, 'Closed a register', 'register', session.id, { expected: t.expected, counted: input.countedCash, difference })
  return { expected: t.expected, difference }
}))
businessRoutes.get('/register/history', ...route('register.use', paging, ({ input, staff }) => pageOf(
  `select s.*, r.name as register from coterie.register_sessions s join coterie.cash_registers r on r.id = s.register_id where s.branch_id = $1 and s.status = 'closed' and ($2 or s.cashier_id is not distinct from $3)`,
  [staff.branchId, can(staff, 'register.manage'), staff.id || null], input.page, 'closed_at desc')))

// ---------------------------------------------------------------- expenses

export const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Water', 'Internet', 'Salaries', 'Maintenance', 'Transportation', 'Marketing', 'Cleaning', 'Other'] as const
businessRoutes.get('/expenses', ...route('expenses.view', paging.extend({ status: text(20), category: text(30), from: maybe(day), to: maybe(day) }), ({ input, staff }) => pageOf(
  `select x.*, e.name as by, d.name as decided_name from coterie.expenses x left join coterie.employees e on e.id = x.created_by left join coterie.employees d on d.id = x.decided_by
    where x.branch_id = $1 and ($2 = '' or x.status = $2) and ($3 = '' or x.category = $3) and ($4::date is null or x.spent_on >= $4) and ($5::date is null or x.spent_on <= $5) and ($6 = '%%' or x.vendor ilike $6 or x.note ilike $6)`,
  [staff.branchId, input.status, input.category, input.from, input.to, like(input.q)], input.page, 'spent_on desc, created_at desc')))
businessRoutes.post('/expenses', ...route('expenses.manage', z.object({
  id: id.optional(), category: z.enum(EXPENSE_CATEGORIES), spentOn: day, amount: positive, method: z.enum(['cash', 'upi', 'card', 'bank']), vendor: text(150), note: text(500), repeats: z.enum(['no', 'weekly', 'monthly']).default('no'),
}), async ({ input, staff }) => {
  if (input.spentOn > localDateKey()) throw new UserError('The date is in the future.')
  const values = [input.category, input.spentOn, input.amount, input.method, input.vendor, input.note, input.repeats]
  if (input.id) {
    const { rowCount } = await query(`update coterie.expenses set category=$1, spent_on=$2, amount=$3, method=$4, vendor=$5, note=$6, repeats=$7 where id=$8 and status='pending'`, [...values, input.id])
    if (!rowCount) throw new UserError('This expense is already decided, so it cannot change.')
    return { id: input.id }
  }
  const { rows: [row] } = await query('insert into coterie.expenses (category, spent_on, amount, method, vendor, note, repeats) values ($1,$2,$3,$4,$5,$6,$7) returning id', values)
  return { id: row.id }
}))
businessRoutes.post('/expenses/decide', ...route('expenses.approve', z.object({ id, approve: z.boolean() }), async ({ input, staff }) => {
  const expense = await one('select * from coterie.expenses where id = $1 for update', [input.id])
  if (expense?.status !== 'pending') throw new UserError('This expense is already decided.')
  await asSystem(async () => {
    const session = input.approve && expense.method === 'cash' ? await openSession(expense.branch_id) : null
    await query('update coterie.expenses set status = $2, decided_by = $3, decided_at = clock_timestamp(), session_id = $4 where id = $1', [input.id, input.approve ? 'approved' : 'rejected', staff.id || null, session])
    if (session) await query(`insert into coterie.cash_movements (session_id, type, amount, reason, expense_id) values ($1, 'expense', $2, $3, $4)`, [session, expense.amount, `${expense.category}${expense.vendor && `: ${expense.vendor}`}`, expense.id])
  })
  await audit(staff, input.approve ? 'Approved an expense' : 'Rejected an expense', 'expense', input.id, { amount: expense.amount, category: expense.category })
}))
businessRoutes.post('/expenses/attachment', allow('expenses.manage'), upload.single('image'), again, ...route('expenses.manage', z.object({ id }), async ({ input, req }) => {
  if (!req.file) throw new UserError('Please choose a photo of the bill.')
  if (!/^image\/(jpeg|png|webp)$/.test(req.file.mimetype)) throw new UserError('Please choose a JPG, PNG or WebP photo.')
  const { rowCount } = await query('update coterie.expenses set attachment = $2 where id = $1', [input.id, await savePhoto(req.file)])
  if (!rowCount) throw new UserError('Expense not found')
}))

// ---------------------------------------------------------------- party bookings

businessRoutes.get('/parties', ...route('events.manage', paging.extend({ status: text(20) }), ({ input, staff }) => pageOf(
  `select p.*, (select coalesce(sum(amount), 0) from coterie.party_payments x where x.party_id = p.id) as paid from coterie.party_bookings p where p.branch_id = $1 and ($2 = '' or p.status = $2)
      and ($3 = '%%' or p.customer_name ilike $3 or p.phone like $3 or p.number ilike $3)`, [staff.branchId, input.status, like(input.q)], input.page, `event_date < ${today}, abs(event_date - ${today}), id`)))
businessRoutes.get('/parties/details', ...route('events.manage', z.object({ id }), async ({ input }) => ({
  party: await one('select * from coterie.party_bookings where id = $1', [input.id]), payments: await many('select * from coterie.party_payments where party_id = $1 order by created_at', [input.id]),
})))
businessRoutes.post('/parties', ...route('events.manage', z.object({
  id: id.optional(), customerName: need(100), phone: text(20), email: text(150), eventType: z.enum(['Birthday', 'Corporate', 'Private party', 'Catering', 'Anniversary', 'Other']), eventDate: day,
  startTime: maybe(z.string().regex(/^\d{2}:\d{2}/)), guests: z.coerce.number().int().min(1).max(5000), venue: text(200), menu: text(3000), perPerson: amount.default(0), decoration: amount.default(0), otherCharges: amount.default(0),
  discount: amount.default(0), taxRate: z.coerce.number().min(0).max(100).default(0), note: text(1000),
}), async ({ input, staff }) => {
  const net = input.guests * input.perPerson + input.decoration + input.otherCharges - input.discount
  if (net < 0) throw new UserError('The discount is more than the price.')
  const total = round2(net * (1 + input.taxRate / 100))
  const customer = input.phone ? await customerByPhone(input.phone, input.customerName) : null
  const values = [customer?.id ?? null, input.customerName, input.phone, input.email, input.eventType, input.eventDate, input.startTime, input.guests, input.venue, input.menu, input.perPerson, input.decoration, input.otherCharges, input.discount, input.taxRate, total, input.note]
  if (input.id) {
    const now = await one('select status, invoice_number from coterie.party_bookings where id = $1 for update', [input.id])
    if (!now || now.invoice_number || ['Completed', 'Cancelled'].includes(now.status)) throw new UserError('This event can no longer be changed.')
    const { paid } = await one('select coalesce(sum(amount), 0) as paid from coterie.party_payments where party_id = $1', [input.id])
    if (paid > total) throw new UserError('More than this total is already paid.')
    await query(`update coterie.party_bookings set customer_id=$1, customer_name=$2, phone=$3, email=$4, event_type=$5, event_date=$6, start_time=$7, guests=$8, venue=$9, menu=$10, per_person=$11, decoration=$12, other_charges=$13, discount=$14, tax_rate=$15, total=$16, note=$17 where id=$18`, [...values, input.id])
    return { id: input.id }
  }
  const number = await nextNumber(staff.branchId, 'event', 'EV')
  const { rows: [row] } = await query(`insert into coterie.party_bookings (customer_id, customer_name, phone, email, event_type, event_date, start_time, guests, venue, menu, per_person, decoration, other_charges, discount, tax_rate, total, note, number)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`, [...values, number])
  return { id: row.id }
}))
const PARTY_NEXT: Record<string, string[]> = { Enquiry: ['Quoted', 'Confirmed', 'Cancelled'], Quoted: ['Confirmed', 'Cancelled'], Confirmed: ['Completed', 'Cancelled'] }
businessRoutes.post('/parties/status', ...route('events.manage', z.object({ id, status: z.enum(['Quoted', 'Confirmed', 'Completed', 'Cancelled']) }), async ({ input, staff }) => {
  const party = await one('select * from coterie.party_bookings where id = $1 for update', [input.id])
  if (!party || !PARTY_NEXT[party.status]?.includes(input.status)) throw new UserError('This step is not possible now.')
  await query('update coterie.party_bookings set status = $2 where id = $1', [input.id, input.status])
  await audit(staff, 'Event status', 'event', input.id, { from: party.status, to: input.status })
}))
businessRoutes.post('/parties/invoice', ...route('events.manage', z.object({ id }), async ({ input, staff }) => {
  const party = await one('select * from coterie.party_bookings where id = $1 for update', [input.id])
  if (!party || !['Confirmed', 'Completed'].includes(party.status)) throw new UserError('Confirm the event first.')
  if (!party.invoice_number) await query('update coterie.party_bookings set invoice_number = $2 where id = $1', [input.id, await nextNumber(staff.branchId, 'event invoice', 'EVI-')])
}))
businessRoutes.post('/parties/pay', ...route('events.manage', z.object({ id, amount: positive, method: z.enum(['cash', 'upi', 'card', 'bank']), reference: text(80) }), async ({ input, staff }) => {
  const party = await one('select * from coterie.party_bookings where id = $1 for update', [input.id])
  if (!party || party.status === 'Cancelled') throw new UserError('This event is cancelled.')
  const { paid } = await one('select coalesce(sum(amount), 0) as paid from coterie.party_payments where party_id = $1', [input.id])
  if (round2(paid + input.amount) > party.total) throw new UserError(`Only ₹${round2(party.total - paid)} is left to pay.`)
  await query('insert into coterie.party_payments (party_id, amount, method, reference, session_id) values ($1,$2,$3,$4,$5)', [input.id, input.amount, input.method, input.reference, input.method === 'cash' ? await openSession(staff.branchId) : null])
  await audit(staff, 'Event payment', 'event', input.id, { amount: input.amount, method: input.method })
}))
businessRoutes.post('/parties/remind', ...route('events.manage', z.object({ id }), async ({ input }) => {
  const p = await one('select p.*, p.total - (select coalesce(sum(amount), 0) from coterie.party_payments where party_id = p.id) as due from coterie.party_bookings p where id = $1', [input.id])
  if (!p?.phone || p.due <= 0) throw new UserError('There is nothing to remind about, or no phone number.')
  whenSaved(() => notify.paymentDue(p.phone, p.due, `${p.event_type} ${p.number}`))
}))
businessRoutes.get('/parties/document.pdf', ...custom('events.manage', async (req, res, staff) => {
  const party = await one('select * from coterie.party_bookings where id = $1', [id.parse(req.query.id)])
  if (!party) throw new UserError('Event not found')
  const { profile, tax } = await getSettings(staff.branchId)
  const branch = await one('select name, address, phone from coterie.branches where id = $1', [staff.branchId])
  sendFile(res, `${party.invoice_number || party.number}.pdf`, 'application/pdf', await partyPdf(party, await many('select * from coterie.party_payments where party_id = $1 order by created_at', [party.id]),
    { brand: profile.name || branch.name, address: profile.address || branch.address, phone: profile.phone || branch.phone, gstin: tax.gstin }))
}))

// ---------------------------------------------------------------- dashboard and reports

businessRoutes.get('/dashboard', ...route('dashboard.view', period, async ({ input, staff }) => {
  checkPeriod(input)
  const b = staff.branchId
  const args: [string, string, string] = [b, input.from, input.to]
  const money = can(staff, 'reports.view')
  // The dashboard adds up figures from areas this person may not open, so the database is asked as the system
  return asSystem(async () => {
    const t = await totals(...args)
    const run = async (name: string) => (await REPORTS[name].run(...args)).rows
    const [now] = await many(
      `select (select count(*) from coterie.dining_tables where branch_id = $1 and is_active and status = 'occupied') as active_tables, (select count(*) from coterie.dining_tables where branch_id = $1 and is_active and status = 'available') as free_tables,
              (select count(*) from coterie.dining_tables where branch_id = $1 and is_active and status = 'reserved') as reserved_tables, (select count(*) from coterie.dining_tables where branch_id = $1 and is_active and status = 'cleaning') as cleaning_tables,
              (select count(*) from coterie.dine_orders where branch_id = $1 and status in ('New', 'Accepted', 'Cooking')) as kitchen, (select count(*) from coterie.dine_orders where branch_id = $1 and status in ('New', 'Accepted', 'Cooking')
                  and created_at < now() - make_interval(mins => ready_in_minutes)) as late,
              (select count(*) from coterie.dine_bills where branch_id = $1 and stage not in ('Completed', 'Cancelled', 'Refunded', 'Pending')) as open_orders,
              (select count(*) from coterie.foods where (branch_id is null or branch_id = $1) and status <> 'available') as hidden_dishes, (select count(*) from coterie.customers) as customers, (select count(*) from coterie.inventory_items where branch_id = $1 and is_active and reorder_level > 0 and current_stock <= reorder_level) as low_stock`, [b])
    const oneDay = input.from === input.to
    return {
      totals: money ? t : { orders: t.orders, average: t.average, gross: t.gross, total: t.total }, now, seesMoney: money,
      sales: await run(oneDay ? 'hourly' : Date.parse(input.to) - Date.parse(input.from) > 92 * 86400000 ? 'monthly' : 'daily'),
      types: await run('type'), methods: await run('payments'), categories: await run('category'),
      best: (await run('items')).slice(0, 8), least: (await run('leastSelling')).slice(0, 8),
      cost: money ? await many(`select (b.paid_at at time zone 'Asia/Kolkata')::date::text as label, round(sum(i.quantity * i.unit_price), 2) as sales, round(coalesce(sum(i.quantity * i.unit_cost), 0), 2) as cost from coterie.order_items i join coterie.dine_bills b on b.id = i.bill_id
          where b.branch_id = $1 and b.status = 'paid' and i.status <> 'Cancelled' and (b.paid_at at time zone 'Asia/Kolkata')::date between $2 and $3 group by 1 order by 1`, args) : [],
      live: await many(`select id, order_number, channel, order_type, table_number, customer_name, stage, total, created_at from coterie.dine_bills where branch_id = $1 and stage not in ('Completed', 'Cancelled', 'Refunded', 'Pending') order by created_at desc limit 10`, [b]),
      payments: await many(`select p.id, b.order_number, p.method, p.amount, p.paid_at, p.bill_id from coterie.dine_payments p join coterie.dine_bills b on b.id = p.bill_id where p.branch_id = $1 and p.status = 'paid' order by p.paid_at desc limit 8`, [b]),
      hidden: await many(`select id, name, category, status from coterie.foods where (branch_id is null or branch_id = $1) and status <> 'available' order by name limit 8`, [b]),
      low: await many('select id, name, unit, current_stock, reorder_level from coterie.inventory_items where branch_id = $1 and is_active and reorder_level > 0 and current_stock <= reorder_level order by current_stock / reorder_level limit 8', [b]),
      working: await many(`select e.id, e.name, e.department, a.check_in from coterie.attendance a join coterie.employees e on e.id = a.employee_id where a.branch_id = $1 and a.check_out is null and a.check_in > now() - interval '20 hours' order by a.check_in`, [b]),
      bookings: await many(`select id, name, time, guests, table_number, status, starts_at from coterie.bookings where branch_id = $1 and status in ('Pending', 'Confirmed') and starts_at >= now() - interval '1 hour' order by starts_at limit 8`, [b]),
      feedback: await many('select id, rating, comment, customer_name, status, created_at from coterie.feedback where branch_id = $1 order by created_at desc limit 6', [b]),
      activity: can(staff, 'audit.view') ? await many('select id, staff_name, action, entity, created_at from coterie.audit_logs where branch_id = $1 order by id desc limit 8', [b]) : [],
    }
  })
}))
businessRoutes.get('/reports', ...route('reports.view', none, async () => ({ reports: Object.entries(REPORTS).map(([key, { group }]) => ({ key, group })) })))
const reportInput = period.extend({ name: z.string().refine((n) => Object.hasOwn(REPORTS, n), 'unknown report'), format: z.enum(['json', 'xlsx', 'pdf']).default('json') })
businessRoutes.get('/reports/run', ...custom('reports.view', async (req, res, staff) => {
  const input = reportInput.parse(req.query)
  checkPeriod(input)
  const report = await withTransaction(() => asSystem(() => REPORTS[input.name].run(staff.branchId, input.from, input.to))) as Report
  const file = `${input.name}-${input.from}-${input.to}`
  if (input.format === 'xlsx') sendFile(res, `${file}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toExcel(report))
  else if (input.format === 'pdf') sendFile(res, `${file}.pdf`, 'application/pdf', await reportPdf(report, `${input.from} to ${input.to}`))
  else res.json({ success: true, report })
}))
/** All branches side by side, for the owner. */
businessRoutes.get('/reports/branches', ...route('reports.view', period, async ({ input, staff }) => {
  checkPeriod(input)
  if (!staff.allBranches) throw new UserError('Only for people who may see every branch.')
  const branches = await many('select id, name from coterie.branches where is_active order by created_at')
  const rows = []
  for (const branch of branches) {
    // The database shows one branch at a time
    await query(`select set_config('coterie.branch', $1, true)`, [branch.id])
    rows.push({ id: branch.id, name: branch.name, ...await asSystem(() => totals(branch.id, input.from, input.to)) as object })
  }
  await query(`select set_config('coterie.branch', $1, true)`, [staff.branchId])
  return { rows }
}))

/** What needs attention, for the bell in the top bar. */
let jobsRan = 0
// On hosting without a program that keeps running, open staff screens keep reminders and repeats going
businessRoutes.get('/alerts', allow(), async (_req, _res, next) => {
  if (process.env.VERCEL && Date.now() - jobsRan > 60000) {
    jobsRan = Date.now()
    await staffContext.exit(() => runJobs()).catch((e: Error) => console.error('Jobs:', e.message))
  }
  next()
}, ...route(null, none, async ({ staff }) => {
  const alerts: { kind: string; text: string; link: string }[] = []
  const add = async (permission: Parameters<typeof can>[1], sql: string, make: (n: number) => string, link: string) => {
    if (!can(staff, permission)) return
    const { n } = await one(sql, sql.includes('$1') ? [staff.branchId] : [])
    if (n > 0) alerts.push({ kind: link, text: make(n), link })
  }
  const s = (n: number) => (n === 1 ? '' : 's')
  await add('tables.service', `select count(*) as n from coterie.waiter_calls where branch_id = $1 and status = 'open'`, (n) => `${n} table${s(n)} calling a waiter`, '/admin/floor')
  await add('kitchen.view', `select count(*) as n from coterie.dine_orders where branch_id = $1 and status in ('New', 'Accepted', 'Cooking') and created_at < now() - make_interval(mins => ready_in_minutes)`, (n) => `${n} late kitchen ticket${s(n)}`, '/admin/kitchen')
  await add('inventory.view', `select count(*) as n from coterie.inventory_items where branch_id = $1 and is_active and reorder_level > 0 and current_stock <= reorder_level`, (n) => `${n} ingredient${s(n)} running low`, '/admin/stock?tab=alerts')
  await add('inventory.view', `select count(*) as n from coterie.stock_batches where branch_id = $1 and quantity > 0 and expiry_date <= ${today} + 3`, (n) => `${n} batch${n === 1 ? '' : 'es'} expiring within 3 days`, '/admin/stock?tab=alerts')
  await add('purchase.approve', `select count(*) as n from coterie.purchase_requests where branch_id = $1 and status = 'pending'`, (n) => `${n} purchase request${s(n)} to approve`, '/admin/purchase')
  await add('suppliers.pay', `select count(*) as n from coterie.supplier_invoices i where i.branch_id = $1 and i.due_date <= ${today} + 2 and i.amount > (select coalesce(sum(p.amount), 0) from coterie.supplier_payments p where p.invoice_id = i.id)`, (n) => `${n} supplier invoice${s(n)} to pay`, '/admin/purchase?tab=suppliers')
  await add('expenses.approve', `select count(*) as n from coterie.expenses where branch_id = $1 and status = 'pending'`, (n) => `${n} expense${s(n)} to approve`, '/admin/expenses')
  await add('attendance.manage', `select count(*) as n from coterie.leave_requests where branch_id = $1 and status = 'pending'`, (n) => `${n} leave request${s(n)}`, '/admin/team?tab=leave')
  await add('customers.manage', `select count(*) as n from coterie.feedback where branch_id = $1 and status = 'new'`, (n) => `${n} complaint${s(n)} to answer`, '/admin/feedback')
  await add('messages.view', `select count(*) as n from coterie.messages where branch_id = $1 and status = 'new'`, (n) => `${n} new message${s(n)}`, '/admin/messages')
  await add('payments.refund', `select count(*) as n from coterie.refunds where branch_id = $1 and status = 'pending' and created_at < now() - interval '5 minutes'`, (n) => `${n} refund${s(n)} not confirmed by Razorpay`, '/admin/orders')
  return { alerts }
}))

// ---------------------------------------------------------------- settings, branches, activity

businessRoutes.get('/settings', ...route('settings.manage', none, async ({ staff }) => ({
  settings: await getSettings(staff.branchId),
  integrations: [
    { name: 'Razorpay payments', on: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET), needs: 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET' },
    { name: 'Razorpay webhook', on: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET), needs: 'RAZORPAY_WEBHOOK_SECRET' },
    { name: 'WhatsApp messages', on: Boolean(process.env.WA_PHONE_ID && process.env.WA_TOKEN), needs: 'WA_PHONE_ID, WA_TOKEN' },
    { name: 'WhatsApp replies', on: Boolean(process.env.WA_APP_SECRET && process.env.WA_VERIFY_TOKEN), needs: 'WA_APP_SECRET, WA_VERIFY_TOKEN' },
    { name: 'Photo storage (Cloudinary)', on: Boolean(process.env.CLOUDINARY_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_SECRET_KEY), needs: 'CLOUDINARY_NAME, CLOUDINARY_API_KEY, CLOUDINARY_SECRET_KEY' },
    { name: 'Google review link', on: Boolean(process.env.GOOGLE_REVIEW_URL), needs: 'GOOGLE_REVIEW_URL' },
    { name: 'Timed jobs from outside', on: Boolean(process.env.CRON_SECRET), needs: 'CRON_SECRET' },
  ],
})))
const percent = z.coerce.number().min(0).max(100)
const SHAPES: Record<SettingsKey, z.ZodObject> = {
  profile: z.object({ name: text(100), address: text(300), phone: text(40), email: text(150), logo: text(300) }),
  tax: z.object({ legalName: text(150), gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/, 'this is not a GSTIN'), fssai: z.string().trim().regex(/^$|^\d{14}$/, 'must have 14 digits'), defaultRate: percent, pricesIncludeTax: flag }),
  billing: z.object({ invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{0,6}$/, 'use up to 6 letters or digits'), servicePercent: z.coerce.number().min(0).max(30), roundToRupee: flag, discountApprovalPercent: percent, receiptFooter: text(300), paperWidth: z.coerce.number().pipe(z.union([z.literal(58), z.literal(80)])) }),
  kitchen: z.object({ stockEvent: z.enum(['cooking', 'ready']) }),
  stock: z.object({ allowNegative: flag, expiryAlertDays: z.coerce.number().int().min(1).max(90) }),
  booking: z.object({ durationMins: z.coerce.number().int().min(15).max(480), bufferMins: z.coerce.number().int().min(0).max(120) }),
  delivery: z.object({ charge: amount, freeAbove: amount }),
  loyalty: z.object({ pointsPer100: z.coerce.number().min(0).max(1000), pointValue: z.coerce.number().positive().max(100), maxShare: z.coerce.number().min(0).max(1),
    minPoints: z.coerce.number().int().min(0).max(100000), referralPoints: z.coerce.number().int().min(0).max(100000),
    levels: z.array(z.object({ name: need(30), from: z.coerce.number().int().min(0), percent })).min(1).max(10) }),
  messages: z.object({ orderAccepted: flag, orderReady: flag, bookingConfirmed: flag, bookingReminder: flag, lowStock: flag }),
}
businessRoutes.post('/settings', ...route('settings.manage', z.object({ key: z.enum(Object.keys(DEFAULTS) as [SettingsKey, ...SettingsKey[]]), value: z.record(z.string(), z.unknown()) }), async ({ input, staff }) => {
  const value: any = SHAPES[input.key].parse(input.value)
  if (input.key === 'loyalty') {
    value.levels.sort((a: any, b: any) => a.from - b.from)
    if (value.levels[0].from !== 0) throw new UserError('The first level must start at 0 points.')
  }
  const before = (await getSettings(staff.branchId))[input.key]
  await query(`insert into coterie.settings (key, value) values ($1, $2) on conflict (branch_id, key) do update set value = excluded.value, updated_at = clock_timestamp(), updated_by = coterie.this_staff()`, [input.key, JSON.stringify(value)])
  forgetSettings()
  whenSaved(forgetSettings)
  await audit(staff, 'Changed settings', 'settings', input.key, { before, after: value })
}))
resource(businessRoutes, 'branches', {
  table: 'branches', read: null, write: 'branches.manage', orderBy: 'created_at',
  fields: z.object({ name: need(100), code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, 'use 1 to 6 letters or digits'), address: text(300), phone: text(40), isActive: flag.default(true) }),
  before: (values, current) => { if (current?.id === 'main' && !values.isActive) throw new UserError('The first branch cannot be switched off.') },
})
businessRoutes.get('/audit', ...route('audit.view', paging.extend({ from: maybe(day), to: maybe(day) }), ({ input, staff }) => pageOf(
  `select * from coterie.audit_logs where branch_id = $1 and ($2 = '%%' or staff_name ilike $2 or action ilike $2 or entity ilike $2 or details::text ilike $2)
      and ($3::date is null or (created_at at time zone 'Asia/Kolkata')::date >= $3) and ($4::date is null or (created_at at time zone 'Asia/Kolkata')::date <= $4)`, [staff.branchId, like(input.q), input.from, input.to], input.page, 'id desc')))
