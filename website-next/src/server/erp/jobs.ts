import { query } from '../config/db.js'
import { notify, retryMessages } from '../services/whatsapp.js'
import { localDateKey, localHour } from '../utils/time.js'
import { many, one } from './http.ts'

/** Remembers that a once-a-day job ran, so a restart or a second server never repeats it. */
const claim = async (id: string) => (await query('insert into coterie.job_runs (id) values ($1) on conflict do nothing', [id])).rowCount === 1

/** A reminder about three hours before a confirmed booking. */
async function remindGuests() {
  const due = await many(
    `update coterie.bookings set reminded_at = clock_timestamp()
      where status = 'Confirmed' and reminded_at is null and phone <> '' and starts_at between clock_timestamp() + interval '30 minutes' and clock_timestamp() + interval '3 hours'
      returning phone, name, to_char(starts_at at time zone 'Asia/Kolkata', 'DD Mon') as day, time`)
  for (const b of due) await notify.bookingReminder(b.phone, b.name, b.day, b.time)
}

/** Rent, internet and the like: next month's entry appears by itself, waiting for approval. */
export async function repeatExpenses(today = localDateKey()) {
  for (;;) {
    const { rowCount } = await query(
      `insert into coterie.expenses (branch_id, category, spent_on, amount, method, vendor, note, repeats, repeated_from, created_by)
       select e.branch_id, e.category, n.day, e.amount, e.method, e.vendor, e.note, e.repeats, e.id, null
         from coterie.expenses e
         cross join lateral (select (e.spent_on + case e.repeats when 'weekly' then interval '7 days' else interval '1 month' end)::date as day) n
        where e.repeats <> 'no' and e.status <> 'rejected' and n.day <= $1::date
          and not exists (select 1 from coterie.expenses x where x.repeated_from = e.id)
       on conflict do nothing`, [today])
    if (!rowCount) return
  }
}

async function morningStockAlert(now: Date) {
  if (localHour(now) < 9 || !(await claim(`low-stock-${localDateKey(now)}`))) return
  const low = await many(`select name from coterie.inventory_items where is_active and reorder_level > 0 and current_stock <= reorder_level order by name limit 15`)
  if (low.length) await notify.lowStock(low.map((i) => i.name).join(', '))
}

const tidy = () => query(`delete from coterie.idempotency_keys where created_at < now() - interval '3 days'`)

export async function runErpJobs(now = new Date()) {
  await retryMessages()
  await remindGuests()
  if (await claim(`daily-${localDateKey(now)}`)) { await repeatExpenses(localDateKey(now)); await tidy() }
  await morningStockAlert(now)
}

/** Today's orders and money of every channel. */
export const todayTotals = (since: Date) => one(
  `select (select count(*) from coterie.dine_bills where created_at >= $1 and stage not in ('Cancelled', 'Pending')) as orders,
          (select coalesce(sum(amount), 0) from coterie.dine_payments where status = 'paid' and paid_at >= $1)
        - (select coalesce(sum(amount), 0) from coterie.refunds where status <> 'failed' and created_at >= $1) as total`, [since])
