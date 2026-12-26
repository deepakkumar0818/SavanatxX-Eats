import bcrypt from 'bcrypt'
import { Router } from 'express'
import { z } from 'zod'
import { asSystem, query } from '../config/db.js'
import { normalizePhone } from '../services/whatsapp.js'
import { localDateKey } from '../utils/time.js'
import { UserError } from '../utils/UserError.js'
import { amount, audit, day, flag, id, like, many, maybe, need, nextNumber, none, one, pageOf, paging, route, text } from './http.ts'
import { getLoyalty } from './offers.ts'
import { DEFAULT_ROLES, PERMISSIONS, type Permission } from './permissions.ts'
import { forgetDevice, saveDevice } from './push.ts'
import { resource } from './resource.ts'
import { can, forgetStaff, type Staff } from './staff.ts'

export const peopleRoutes = Router()
const yearly = maybe(day)
const today = `(now() at time zone 'Asia/Kolkata')::date`

// ---------------------------------------------------------------- customers

const SPENT = `(select count(*) as orders, coalesce(sum(b.total), 0) as spent, max(b.created_at) as last_visit, min(b.created_at) as first_visit
   from coterie.dine_bills b where b.customer_id = c.id and b.status = 'paid' and b.stage <> 'Refunded')`
const SEGMENT = `case when c.customer_type = 'VIP' then 'VIP' when s.orders = 0 then 'New' when s.last_visit < now() - interval '60 days' then 'Inactive' when s.orders >= 5 then 'Regular' else 'Occasional' end`
peopleRoutes.get('/customers', ...route('customers.view', paging.extend({ segment: text(20), sort: text(20) }), ({ input }) => pageOf(
  `select * from (select c.id, c.name, c.phone, c.email, c.customer_type, c.marketing_consent, c.birthday, c.created_at, s.*, ${SEGMENT} as segment
     from coterie.customers c cross join lateral ${SPENT} s where $1 = '%%' or c.name ilike $1 or c.phone like $1 or c.email ilike $1) y where $2 = '' or segment = $2`,
  [like(input.q), input.segment], input.page, input.sort === 'spent' ? 'spent desc, id' : input.sort === 'orders' ? 'orders desc, id' : 'last_visit desc nulls last, created_at desc')))
peopleRoutes.get('/customers/details', ...route('customers.view', z.object({ id }), async ({ input }) => {
  const customer = await one(`select c.id, c.name, c.phone, c.email, c.address, c.birthday, c.anniversary, c.customer_type, c.notes, c.preferences, c.marketing_consent, c.consent_at, c.referral_code,
      c.created_at, c.password is not null as has_account, r.name as referred_by_name, s.*, ${SEGMENT} as segment from coterie.customers c cross join lateral ${SPENT} s left join coterie.customers r on r.id = c.referred_by where c.id = $1`, [input.id])
  if (!customer) throw new UserError('Customer not found')
  return {
    customer, loyalty: await getLoyalty(input.id),
    orders: await many(`select id, order_number, channel, order_type, stage, total, created_at from coterie.dine_bills where customer_id = $1 and merged_into is null order by created_at desc limit 50`, [input.id]),
    favourites: await many(`select i.name, sum(i.quantity) as times from coterie.order_items i join coterie.dine_bills b on b.id = i.bill_id where b.customer_id = $1 and i.status <> 'Cancelled' group by i.name order by times desc, i.name limit 5`, [input.id]),
    points: await many('select type, points, note, source, created_at from coterie.loyalty_transactions where customer_id = $1 order by id desc limit 50', [input.id]),
    feedback: await many('select id, rating, comment, status, created_at from coterie.feedback where customer_id = $1 order by created_at desc limit 20', [input.id]),
    bookings: await many('select id, date, time, guests, status from coterie.bookings where customer_id = $1 order by date desc limit 20', [input.id]),
  }
}))
peopleRoutes.post('/customers', ...route('customers.manage', z.object({
  id: id.optional(), name: need(100), phone: text(20), email: text(150), address: text(400), birthday: yearly, anniversary: yearly,
  customerType: z.enum(['Regular', 'VIP', 'Corporate', 'Blocked']).default('Regular'), notes: text(2000), preferences: text(500), marketingConsent: flag.default(false), referredByCode: text(20),
}), async ({ input, staff }) => {
  const phone = normalizePhone(input.phone)
  if (input.phone && !phone) throw new UserError('Please check the phone number.')
  if (!phone && !input.email) throw new UserError('Please enter a phone number or an email.')
  const email = input.email.toLowerCase() || null
  const values = [input.name, phone, email, input.address, input.birthday, input.anniversary, input.customerType, input.notes, input.preferences, input.marketingConsent]
  if (input.id) {
    const now = await one('select email, password from coterie.customers where id = $1 for update', [input.id])
    if (!now) throw new UserError('Customer not found')
    if (now.password && now.email !== email) throw new UserError('This customer signs in with their email, so only they can change it.')
    await query(`update coterie.customers set name=$1, phone=$2, email=$3, address=$4, birthday=$5, anniversary=$6, customer_type=$7, notes=$8, preferences=$9, marketing_consent=$10,
        consent_at = case when $10 and not marketing_consent then clock_timestamp() when not $10 then null else consent_at end where id = $11`, [...values, input.id])
    return { id: input.id }
  }
  const referrer = input.referredByCode ? await one('select id from coterie.customers where referral_code = upper($1)', [input.referredByCode]) : null
  if (input.referredByCode && !referrer) throw new UserError('This referral code is not known.')
  const { rows: [row] } = await query(
    `insert into coterie.customers (name, phone, email, address, birthday, anniversary, customer_type, notes, preferences, marketing_consent, consent_at, referred_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, case when $10 then clock_timestamp() end, $11) returning id`, [...values, referrer?.id ?? null])
  await audit(staff, 'Added', 'customer', row.id, { name: input.name })
  return { id: row.id }
}))
peopleRoutes.post('/customers/points', ...route('customers.manage', z.object({ id, points: z.coerce.number().int().min(-100000).max(100000).refine((n) => n !== 0, 'enter a number'), reason: need(200), requestId: z.string().min(8).max(64) }), async ({ input, staff }) => {
  await query('select 1 from coterie.customers where id = $1 for update', [input.id])
  if (input.points < 0 && (await getLoyalty(input.id)).points + input.points < 0) throw new UserError('The customer does not have that many points.')
  const { rowCount } = await query(`insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, note) values ($1,$2,'adjustment',$3,$4,$5) on conflict do nothing`,
    [staff.branchId, input.id, input.points, `manual:${input.requestId}`, input.reason])
  if (rowCount) await audit(staff, 'Changed points', 'customer', input.id, { points: input.points, reason: input.reason })
}))
peopleRoutes.post('/customers/referral', ...route('customers.view', z.object({ id }), async ({ input }) => {
  const { rows: [row] } = await query(`update coterie.customers set referral_code = coalesce(referral_code, upper(substr(md5(id || clock_timestamp()::text), 1, 7))) where id = $1 returning referral_code`, [input.id])
  if (!row) throw new UserError('Customer not found')
  return { code: row.referral_code }
}))

peopleRoutes.get('/feedback', ...route('customers.view', paging.extend({ status: text(20), low: text(5) }), ({ input, staff }) => pageOf(
  `select f.*, b.order_number, b.table_number, e.name as handler from coterie.feedback f left join coterie.dine_bills b on b.id = f.bill_id left join coterie.employees e on e.id = f.handled_by
    where f.branch_id = $1 and ($2 = '' or f.status = $2) and ($3 = '' or f.rating <= 3) and ($4 = '%%' or f.comment ilike $4 or f.customer_name ilike $4)`,
  [staff.branchId, input.status, input.low, like(input.q)], input.page, 'created_at desc')))
peopleRoutes.post('/feedback/handle', ...route('customers.manage', z.object({ id, status: z.enum(['new', 'in_progress', 'resolved']), resolution: text(1000) }), async ({ input, staff }) => {
  if (input.status === 'resolved' && !input.resolution) throw new UserError('Please write how it was solved.')
  const { rowCount } = await query(`update coterie.feedback set status = $2, resolution = $3, handled_by = $4, resolved_at = case when $2 = 'resolved' then clock_timestamp() end where id = $1`,
    [input.id, input.status, input.resolution, staff.id || null])
  if (!rowCount) throw new UserError('Feedback not found')
}))

resource(peopleRoutes, 'coupons', {
  table: 'coupons', read: null, write: 'offers.manage', search: ['code', 'title'], remove: 'deactivate', filters: ['kind'],
  extra: `(select count(*) from coterie.orders o where o.coupon_code = t.code and o.status not in ('Payment Failed', 'Cancelled')) +
          (select count(*) from coterie.dine_bills b where b.coupon_code = t.code and b.web_order_id is null and b.stage <> 'Cancelled') as used`,
  fields: z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/, 'use letters and digits only'), title: need(100), text: text(200), kind: z.enum(['coupon', 'automatic']).default('coupon'),
    percent: maybe(z.coerce.number().positive().max(100)), amount: maybe(z.coerce.number().positive()), maxDiscount: maybe(z.coerce.number().positive()), minSubtotal: amount.default(0),
    firstOrderOnly: flag.default(false), weekendOnly: flag.default(false), birthdayOnly: flag.default(false), anniversaryOnly: flag.default(false), validFrom: maybe(day), validTo: maybe(day),
    startTime: maybe(z.string().regex(/^\d{2}:\d{2}/)), endTime: maybe(z.string().regex(/^\d{2}:\d{2}/)), usageLimit: maybe(z.coerce.number().int().positive()),
    perCustomerLimit: maybe(z.coerce.number().int().positive()), isPublic: flag.default(true), isActive: flag.default(true),
  }),
  before: (v) => {
    if ((v.percent === null) === (v.amount === null)) throw new UserError('Fill in either a percentage or an amount.')
    if ((v.startTime === null) !== (v.endTime === null)) throw new UserError('Fill in both times, or none.')
  },
})

// ---------------------------------------------------------------- campaigns and the WhatsApp log

resource(peopleRoutes, 'campaigns', {
  table: 'campaigns', read: 'messages.view', write: 'messages.send',
  fields: z.object({ title: need(100), template: z.string().trim().regex(/^[a-z0-9_]{1,100}$/, 'use the template name from WhatsApp Manager'), audience: z.enum(['all', 'vip', 'inactive', 'birthday']) }),
  before: (_v, current) => { if (current?.status === 'sent') throw new UserError('This campaign is already sent.') },
})
const AUDIENCE: Record<string, string> = {
  all: 'true', vip: `c.customer_type = 'VIP'`, inactive: `not exists (select 1 from coterie.dine_bills b where b.customer_id = c.id and b.created_at > now() - interval '60 days')`,
  birthday: `to_char(c.birthday::date, 'MM') = to_char(${today}, 'MM')`,
}
/** Only customers who agreed to offers are ever included. */
const audienceOf = (kind: string) => many(`select c.phone, c.name from coterie.customers c where c.marketing_consent and c.phone <> '' and c.customer_type <> 'Blocked' and ${AUDIENCE[kind]} order by c.id limit 1000`)
peopleRoutes.get('/campaigns/audience', ...route('messages.view', z.object({ audience: z.enum(['all', 'vip', 'inactive', 'birthday']) }), async ({ input }) => ({ count: (await audienceOf(input.audience)).length })))
peopleRoutes.post('/campaigns/send', ...route('messages.send', z.object({ id }), async ({ input, staff }) => {
  if (!process.env.WA_PHONE_ID || !process.env.WA_TOKEN) throw new UserError('WhatsApp is not connected yet. Add WA_PHONE_ID and WA_TOKEN to the website settings.')
  const campaign = await one('select * from coterie.campaigns where id = $1 for update', [input.id])
  if (campaign?.status !== 'draft') throw new UserError('This campaign is already sent.')
  const people = await audienceOf(campaign.audience)
  if (!people.length) throw new UserError('No customer in this group has agreed to receive offers.')
  await query(`update coterie.campaigns set status = 'sent', sent_at = clock_timestamp(), recipients = $2 where id = $1`, [input.id, people.length])
  // Queued for the timed job, which also repeats what fails
  for (const p of people) {
    await query(`insert into coterie.message_logs (phone, kind, payload, campaign_id, retry_at) values ($1,$2,$3,$4,clock_timestamp()) on conflict do nothing`,
      [p.phone, campaign.template, JSON.stringify({ type: 'template', template: { name: campaign.template, language: { code: process.env.WA_TEMPLATE_LANG || 'en' } } }), campaign.id])
  }
  await audit(staff, 'Sent a campaign', 'campaign', input.id, { recipients: people.length })
  return { recipients: people.length }
}))
peopleRoutes.get('/messages/log', ...route('messages.view', paging.extend({ status: text(20) }), async ({ input, staff }) => ({
  ...await pageOf(`select id, phone, kind, status, error, attempts, retry_at, created_at, updated_at from coterie.message_logs where branch_id = $1 and ($2 = '' or status = $2) and ($3 = '%%' or phone like $3 or kind ilike $3)`,
    [staff.branchId, input.status, like(input.q)], input.page, 'created_at desc, id'),
  connected: Boolean(process.env.WA_PHONE_ID && process.env.WA_TOKEN),
})))
peopleRoutes.post('/messages/retry', ...route('messages.send', z.object({ id }), async ({ input }) => {
  const { rowCount } = await query(`update coterie.message_logs set retry_at = clock_timestamp(), attempts = 0 where id = $1 and status in ('failed', 'skipped')`, [input.id])
  if (!rowCount) throw new UserError('Only messages that failed can be sent again.')
}))

// ---------------------------------------------------------------- employees and logins

export const DEPARTMENTS = ['Kitchen', 'Service', 'Cashier', 'Management', 'Delivery', 'Cleaning', 'Administration'] as const
const hideSalary = (row: any, staff: Staff) => { const { password: _, session_version: _v, ...rest } = row; if (!can(staff, 'staff.manage')) delete rest.salary; return rest }
peopleRoutes.get('/employees', ...route('staff.view', paging.extend({ department: text(30), status: text(20), all: text(5) }), async ({ input, staff }) => {
  const result = await pageOf(
    `select e.*, r.name as role, (select a.check_in from coterie.attendance a where a.employee_id = e.id and a.day = ${today} and a.check_out is null) as working_since
       from coterie.employees e left join coterie.roles r on r.id = e.role_id where e.branch_id = $1 and ($2 = '%%' or e.name ilike $2 or e.phone like $2 or e.employee_code ilike $2)
        and ($3 = '' or e.department = $3) and (case when $4 = '' then e.status <> 'left' else e.status = $4 end)`, [staff.branchId, like(input.q), input.department, input.status], input.page, 'name, id')
  return { ...result, rows: result.rows.map((r: any) => hideSalary(r, staff)) }
}))
peopleRoutes.get('/employees/names', ...route(null, none, async ({ staff }) => ({ people: await many(`select id, name, department from coterie.employees where branch_id = $1 and status <> 'left' order by name`, [staff.branchId]) })))
peopleRoutes.post('/employees', ...route('staff.manage', z.object({
  id: id.optional(), employeeCode: text(20), name: need(100), phone: text(20), email: text(150), address: text(400), department: z.enum(DEPARTMENTS), designation: text(80), joiningDate: maybe(day),
  salary: maybe(amount), status: z.enum(['active', 'on_leave', 'left']).default('active'), emergencyContact: text(150), weeklyOff: maybe(z.coerce.number().int().min(0).max(6)),
}), async ({ input, staff }) => {
  const { id: personId, ...v } = input
  const code = v.employeeCode || await nextNumber(staff.branchId, 'employee', 'E')
  const values = [code, v.name, v.phone, v.email, v.address, v.department, v.designation, v.joiningDate, v.salary, v.status, v.emergencyContact, v.weeklyOff]
  if (personId) {
    if (personId === staff.id && v.status === 'left') throw new UserError('You cannot remove yourself.')
    const { rowCount } = await query(`update coterie.employees set employee_code=$1, name=$2, phone=$3, email=$4, address=$5, department=$6, designation=$7, joining_date=$8, salary=$9, status=$10,
        emergency_contact=$11, weekly_off=$12, session_version = session_version + case when $10 = 'left' then 1 else 0 end where id = $13`, [...values, personId])
    if (!rowCount) throw new UserError('Employee not found')
    forgetStaff()
    await audit(staff, 'Changed', 'employee', personId, { name: v.name, status: v.status })
    return { id: personId }
  }
  const { rows: [row] } = await query(`insert into coterie.employees (employee_code, name, phone, email, address, department, designation, joining_date, salary, status, emergency_contact, weekly_off)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, values)
  await audit(staff, 'Added', 'employee', row.id, { name: v.name })
  return { id: row.id }
}))
const isOwner = (staff: Staff) => staff.permissions === '*'
/** Gives an employee a login, changes it, or takes it away. */
peopleRoutes.post('/employees/login', ...route('staff.manage', z.object({
  id, username: z.string().trim().toLowerCase().regex(/^$|^[a-z0-9._-]{3,40}$/, 'use 3 to 40 small letters, digits, dots or dashes'), password: z.string().max(200).default(''),
  roleId: maybe(z.string().max(40)), allBranches: flag.default(false),
}), async ({ input, staff }) => {
  const person = await one('select * from coterie.employees where id = $1 for update', [input.id])
  if (!person) throw new UserError('Employee not found')
  const strong = ['owner', 'super_admin']
  if (!isOwner(staff) && (strong.includes(person.role_id) || strong.includes(input.roleId ?? '') || input.allBranches !== person.all_branches)) throw new UserError('Only the owner can do this.')
  if (!isOwner(staff) && input.roleId) {
    // Nobody can hand out more than they are allowed themselves
    const more = await one('select 1 as x from coterie.role_permissions where role_id = $1 and permission <> all($2) limit 1', [input.roleId, [...staff.permissions as Set<string>]])
    if (more) throw new UserError('This role may do more than you, so only the owner can give it.')
  }
  if (input.username && !input.roleId) throw new UserError('Please choose a role.')
  if (input.username && !person.password && !input.password) throw new UserError('Please set a password.')
  if (input.password && input.password.length < 8) throw new UserError('The password needs at least 8 characters.')
  if (strong.includes(person.role_id) && person.password && (!input.username || !strong.includes(input.roleId ?? ''))) {
    const { n } = await one(`select count(*) as n from coterie.employees where role_id in ('owner', 'super_admin') and password is not null and status <> 'left' and id <> $1`, [input.id])
    if (!n) throw new UserError('This is the last owner login. Give another owner a login first.')
  }
  await query(
    `update coterie.employees set username = $2, role_id = $3, all_branches = $4, password = case when $2::text is null then null else coalesce($5, password) end, session_version = session_version + 1 where id = $1`,
    [input.id, input.username || null, input.roleId, input.allBranches, input.password ? await bcrypt.hash(input.password, 10) : null])
  forgetStaff()
  await audit(staff, input.username ? 'Changed a login' : 'Removed a login', 'employee', input.id, { username: input.username, role: input.roleId })
}))
peopleRoutes.get('/me', ...route(null, none, async ({ staff }) => ({
  me: { id: staff.id, name: staff.name, role: staff.role, branchId: staff.branchId, allBranches: staff.allBranches, permissions: staff.permissions === '*' ? '*' : [...staff.permissions] },
  branches: staff.allBranches ? await many('select id, name, code from coterie.branches where is_active order by created_at') : await many('select id, name, code from coterie.branches where id = $1', [staff.branchId]),
  working: staff.id ? await one(`select check_in, check_out from coterie.attendance where employee_id = $1 and day = ${today}`, [staff.id]) : null,
})))
/** Notifications of the staff app on this phone. `on: false` means the table for them is not set up yet. */
const pushToken = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[\w-]{10,200}\]$/, 'not valid') })
peopleRoutes.post('/me/device', ...route(null, pushToken, ({ input, staff }) => saveDevice(input.token, staff.id, staff.branchId)))
peopleRoutes.post('/me/device/remove', ...route(null, pushToken, ({ input }) => forgetDevice(input.token)))
peopleRoutes.post('/me/password', ...route(null, z.object({ current: z.string().max(200), next: z.string().min(8, 'use at least 8 characters').max(200) }), async ({ input, staff }) => {
  if (!staff.id) throw new UserError('The shared password is changed in the website settings (ADMIN_PASSWORD).')
  const me = await asSystem(() => one('select password from coterie.employees where id = $1 for update', [staff.id])) as any
  if (!(await bcrypt.compare(input.current, me.password))) throw new UserError('Your current password is not right.')
  await asSystem(() => query('update coterie.employees set password = $2, session_version = session_version + 1 where id = $1', [staff.id, bcrypt.hashSync(input.next, 10)]))
  forgetStaff()
}))
peopleRoutes.post('/me/clock', ...route(null, z.object({ action: z.enum(['in', 'out']) }), async ({ input, staff }) => {
  if (!staff.id) throw new UserError('Sign in with your own login to check in.')
  if (input.action === 'in') {
    const { rowCount } = await query(`insert into coterie.attendance (employee_id, day, check_in) values ($1, ${today}, clock_timestamp()) on conflict (employee_id, day) do update set check_in = excluded.check_in, status = 'present'
        where attendance.check_in is null`, [staff.id])
    if (!rowCount) throw new UserError('You already checked in today.')
  } else {
    // Late shifts end after midnight, so the open check-in counts, not the date
    const { rowCount } = await query(`update coterie.attendance set check_out = clock_timestamp() where id = (select id from coterie.attendance where employee_id = $1 and check_in is not null and check_out is null
        and check_in > now() - interval '20 hours' order by check_in desc limit 1)`, [staff.id])
    if (!rowCount) throw new UserError('You have not checked in.')
  }
}))

// ---------------------------------------------------------------- shifts, attendance, leave

resource(peopleRoutes, 'shifts', {
  table: 'shifts', read: 'staff.view', write: 'attendance.manage', orderBy: 'start_time', remove: 'deactivate',
  fields: z.object({ name: need(60), startTime: z.string().regex(/^\d{2}:\d{2}/, 'enter a time'), endTime: z.string().regex(/^\d{2}:\d{2}/, 'enter a time'), isActive: flag.default(true) }),
})
peopleRoutes.get('/roster', ...route('staff.view', z.object({ from: day }), async ({ input, staff }) => {
  const to = new Date(Date.parse(input.from) + 6 * 86400000).toISOString().slice(0, 10)
  return {
    people: await many(`select id, name, department, weekly_off from coterie.employees where branch_id = $1 and status <> 'left' order by department, name`, [staff.branchId]),
    shifts: await many('select id, name, start_time, end_time from coterie.shifts where branch_id = $1 and is_active order by start_time', [staff.branchId]),
    roster: await many('select employee_id, shift_id, day from coterie.roster where branch_id = $1 and day between $2 and $3', [staff.branchId, input.from, to]),
    attendance: await many('select * from coterie.attendance where branch_id = $1 and day between $2 and $3', [staff.branchId, input.from, to]),
    leave: await many(`select employee_id, from_day, to_day, kind from coterie.leave_requests where branch_id = $1 and status = 'approved' and from_day <= $3 and to_day >= $2`, [staff.branchId, input.from, to]),
  }
}))
peopleRoutes.post('/roster', ...route('attendance.manage', z.object({ employeeId: id, day, shiftId: maybe(id) }), async ({ input }) => {
  if (!input.shiftId) await query('delete from coterie.roster where employee_id = $1 and day = $2', [input.employeeId, input.day])
  else await query('insert into coterie.roster (employee_id, day, shift_id) values ($1,$2,$3) on conflict (employee_id, day) do update set shift_id = excluded.shift_id', [input.employeeId, input.day, input.shiftId])
}))
peopleRoutes.post('/attendance', ...route('attendance.manage', z.object({
  employeeId: id, day, status: z.enum(['present', 'absent', 'half_day', 'leave', 'weekly_off']), checkIn: maybe(z.string().regex(/^\d{2}:\d{2}$/)), checkOut: maybe(z.string().regex(/^\d{2}:\d{2}$/)), note: text(200),
}), async ({ input, staff }) => {
  if (input.day > localDateKey()) throw new UserError('Attendance cannot be entered for the future.')
  const at = (time: string | null, next = false) => time && new Date(Date.parse(`${input.day}T${time}:00Z`) - 330 * 60000 + (next ? 86400000 : 0))
  const checkOut = at(input.checkOut, Boolean(input.checkIn && input.checkOut && input.checkOut < input.checkIn))
  await query(`insert into coterie.attendance (employee_id, day, status, check_in, check_out, note) values ($1,$2,$3,$4,$5,$6)
      on conflict (employee_id, day) do update set status = excluded.status, check_in = excluded.check_in, check_out = excluded.check_out, note = excluded.note`,
    [input.employeeId, input.day, input.status, at(input.checkIn), checkOut, input.note])
  await audit(staff, 'Changed attendance', 'employee', input.employeeId, { day: input.day, status: input.status })
}))
peopleRoutes.get('/leave', ...route(null, paging.extend({ status: text(20) }), ({ input, staff }) => pageOf(
  `select l.*, e.name, d.name as decided_name from coterie.leave_requests l join coterie.employees e on e.id = l.employee_id left join coterie.employees d on d.id = l.decided_by
    where l.branch_id = $1 and ($2 = '' or l.status = $2) and ($3 or l.employee_id = $4)`, [staff.branchId, input.status, can(staff, 'staff.view'), staff.id], input.page, 'created_at desc')))
peopleRoutes.post('/leave', ...route(null, z.object({ employeeId: maybe(id), fromDay: day, toDay: day, kind: z.enum(['casual', 'sick', 'earned', 'unpaid']), reason: text(300) }), async ({ input, staff }) => {
  const person = input.employeeId ?? staff.id
  if (!person) throw new UserError('Please choose an employee.')
  if (person !== staff.id && !can(staff, 'attendance.manage')) throw new UserError('You can only ask for your own leave.')
  if (input.toDay < input.fromDay) throw new UserError('The last day is before the first day.')
  if (await one(`select 1 as x from coterie.leave_requests where employee_id = $1 and status <> 'rejected' and from_day <= $3 and to_day >= $2`, [person, input.fromDay, input.toDay])) throw new UserError('There is already leave on these days.')
  await query('insert into coterie.leave_requests (employee_id, from_day, to_day, kind, reason) values ($1,$2,$3,$4,$5)', [person, input.fromDay, input.toDay, input.kind, input.reason])
}))
peopleRoutes.post('/leave/decide', ...route('attendance.manage', z.object({ id, approve: z.boolean() }), async ({ input, staff }) => {
  const leave = await one('select * from coterie.leave_requests where id = $1 for update', [input.id])
  if (leave?.status !== 'pending') throw new UserError('This request is already decided.')
  if (leave.employee_id === staff.id) throw new UserError('Someone else has to decide about your own leave.')
  await query('update coterie.leave_requests set status = $2, decided_by = $3 where id = $1', [input.id, input.approve ? 'approved' : 'rejected', staff.id || null])
  await audit(staff, input.approve ? 'Approved leave' : 'Rejected leave', 'employee', leave.employee_id, { from: leave.from_day, to: leave.to_day })
}))
peopleRoutes.get('/staff/performance', ...route('staff.view', z.object({ from: day, to: day }), async ({ input, staff }) => ({
  people: await many(
    `select e.id, e.name, e.department, coalesce(o.orders, 0) as orders, coalesce(o.sales, 0) as sales, coalesce(p.taken, 0) as payments_taken, coalesce(a.days, 0) as days_present, coalesce(a.hours, 0) as hours
       from coterie.employees e
       left join lateral (select count(*) as orders, sum(b.total) as sales from coterie.dine_bills b where b.waiter_id = e.id and b.status = 'paid' and (b.created_at at time zone 'Asia/Kolkata')::date between $2 and $3) o on true
       left join lateral (select sum(amount) as taken from coterie.dine_payments p where p.created_by = e.id and p.status = 'paid' and (p.paid_at at time zone 'Asia/Kolkata')::date between $2 and $3) p on true
       left join lateral (select count(*) filter (where status in ('present', 'half_day')) as days, round(sum(extract(epoch from check_out - check_in) / 3600), 1) as hours from coterie.attendance a where a.employee_id = e.id and a.day between $2 and $3) a on true
      where e.branch_id = $1 and e.status <> 'left' order by sales desc, e.name`, [staff.branchId, input.from, input.to]),
})))

// ---------------------------------------------------------------- roles

peopleRoutes.get('/roles', ...route(null, none, async () => ({
  roles: await many(`select r.id, r.name, r.is_system, array(select permission from coterie.role_permissions p where p.role_id = r.id) as permissions,
      (select count(*) from coterie.employees e where e.role_id = r.id and e.password is not null and e.status <> 'left') as people from coterie.roles r order by array_position($1, r.id), r.name`, [Object.keys(DEFAULT_ROLES)]),
  permissions: Object.entries(PERMISSIONS).map(([key, [area, label]]) => ({ key, area, label })),
})))
peopleRoutes.post('/roles', ...route('roles.manage', z.object({
  id: maybe(z.string().regex(/^[a-z0-9_]{1,40}$/)), name: need(60), permissions: z.array(z.enum(Object.keys(PERMISSIONS) as [Permission, ...Permission[]])),
}), async ({ input, staff }) => {
  if (['owner', 'super_admin'].includes(input.id ?? '')) throw new UserError('The owner may always do everything.')
  const { rows: [role] } = input.id ? await query('update coterie.roles set name = $2 where id = $1 returning id', [input.id, input.name]) : await query('insert into coterie.roles (name) values ($1) returning id', [input.name])
  if (!role) throw new UserError('Role not found')
  await query('delete from coterie.role_permissions where role_id = $1', [role.id])
  await query('insert into coterie.role_permissions select $1, unnest($2::text[])', [role.id, [...new Set(input.permissions)]])
  forgetStaff()
  await audit(staff, 'Changed a role', 'role', role.id, { name: input.name, permissions: input.permissions })
}))
