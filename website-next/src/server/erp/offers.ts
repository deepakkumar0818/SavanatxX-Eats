import { UserError } from '../utils/UserError.js'
import { localDateKey } from '../utils/time.js'
import { many, one } from './http.ts'
import { round2 } from './money.ts'
import { getSettings } from './settings.ts'

const DAY_MS = 24 * 60 * 60 * 1000

/** Within 3 days before or after a yearly date. */
export function isSpecialWeek(date: string | null) {
  if (!date) return false
  const today = Date.parse(localDateKey())
  const year = new Date(today).getUTCFullYear()
  // Next and last year too, for dates around New Year
  return [year - 1, year, year + 1].some((y) => {
    const day = Date.parse(`${y}-${date.slice(5)}`) || Date.parse(`${y}-02-28`)
    return Math.abs(day - today) <= 3 * DAY_MS
  })
}

const clock = (time: string) => time.slice(0, 5)
const nowClock = () => new Date(Date.now() + 330 * 60000).toISOString().slice(11, 16)
const isNow = (c: any) => !c.start_time || !c.end_time || (c.start_time <= c.end_time
  ? nowClock() >= clock(c.start_time) && nowClock() < clock(c.end_time)
  : nowClock() >= clock(c.start_time) || nowClock() < clock(c.end_time))
const isValidDay = (c: any) => (!c.valid_from || localDateKey() >= c.valid_from) && (!c.valid_to || localDateKey() <= c.valid_to)
const isWeekend = () => [0, 6].includes(new Date(localDateKey()).getUTCDay())
const worth = (c: any, subtotal: number) => round2(Math.min(c.amount ?? subtotal * c.percent / 100, c.max_discount ?? Infinity, subtotal))

const USES = `select 1 from coterie.orders o where o.coupon_code = $1 and o.status not in ('Payment Failed', 'Cancelled') and ($2::text is null or o.user_id = $2)
  union all select 1 from coterie.dine_bills b where b.coupon_code = $1 and b.web_order_id is null and b.stage <> 'Cancelled' and ($2::text is null or b.customer_id = $2)`

/** What a coupon takes off, for the website and for the POS. Throws with the reason when it cannot be used. */
export async function findCoupon(rawCode: string, subtotal: number, customerId?: string | null) {
  const code = String(rawCode || '').trim().toUpperCase().slice(0, 30)
  const c = await one(`select * from coterie.coupons where code = $1 and is_active and kind = 'coupon'`, [code])
  if (!c || !isValidDay(c)) throw new UserError('This coupon code is not valid.')
  if (c.min_subtotal && subtotal < c.min_subtotal) throw new UserError(`${code} needs an order of ₹${c.min_subtotal} or more.`)
  if (c.weekend_only && !isWeekend()) throw new UserError(`${code} works on Saturdays and Sundays.`)
  if (!isNow(c)) throw new UserError(`${code} works from ${clock(c.start_time)} to ${clock(c.end_time)}.`)
  if (c.first_order_only && customerId) {
    const before = await one(
      `select 1 as x from coterie.orders where user_id = $1 and status not in ('Payment Failed', 'Pending Payment', 'Cancelled')
       union all select 1 from coterie.dine_bills where customer_id = $1 and web_order_id is null and status = 'paid' limit 1`, [customerId])
    if (before) throw new UserError(`${code} is for your first order only.`)
  }
  for (const [on, field, word] of [[c.birthday_only, 'birthday', 'birthday'], [c.anniversary_only, 'anniversary', 'anniversary']]) {
    if (!on) continue
    if (!customerId) throw new UserError(`Please sign in to use ${code}.`)
    const customer = await one('select birthday, anniversary from coterie.customers where id = $1', [customerId])
    if (!customer?.[field]) throw new UserError(`Add your ${word} in My Account to use this coupon.`)
    if (!isSpecialWeek(customer[field])) throw new UserError(`${code} works around your ${word}.`)
  }
  if (c.usage_limit && (await one(`select count(*) as n from (${USES}) x`, [code, null])).n >= c.usage_limit) {
    throw new UserError(`${code} has been used up.`)
  }
  if (c.per_customer_limit) {
    if (!customerId) throw new UserError(`${code} needs a customer with a phone number or account.`)
    if ((await one(`select count(*) as n from (${USES}) x`, [code, customerId])).n >= c.per_customer_limit) throw new UserError(`You have already used ${code}.`)
  }
  return { id: c.id as string, code, discount: worth(c, subtotal) }
}

/** The best happy-hour offer running right now, or null. */
export async function happyHour(subtotal = Infinity) {
  const offers = (await many(`select * from coterie.coupons where is_active and kind = 'automatic'`))
    .filter((c) => isValidDay(c) && isNow(c) && (!c.weekend_only || isWeekend()) && subtotal >= c.min_subtotal)
  const value = (c: any) => (Number.isFinite(subtotal) ? worth(c, subtotal) : c.percent ?? 0)
  const best = offers.sort((a, b) => value(b) - value(a))[0]
  return best ? { id: best.id as string, code: best.code as string, title: best.title as string, discount: Number.isFinite(subtotal) ? worth(best, subtotal) : 0 } : null
}

/** Points of one customer, straight from the ledger. */
export async function getLoyalty(customerId: string) {
  const { loyalty } = await getSettings('main')
  const row = await one(
    `select coalesce(sum(points), 0) as points,
            coalesce(sum(points) filter (where type not in ('redeem', 'redeem_reversal')), 0) as earned
       from coterie.loyalty_transactions where customer_id = $1`, [String(customerId)])
  const level = loyalty.levels.findLast(({ from }: any) => row.earned >= from) ?? loyalty.levels[0]
  const next = loyalty.levels.find(({ from }: any) => row.earned < from) || null
  return { points: Math.max(row.points, 0), earned: row.earned, level, next }
}

/** What the website shows. The rules stay on the server. */
export async function publicOffers() {
  const { loyalty } = await getSettings('main')
  const coupons = (await many(`select * from coterie.coupons where is_active and is_public and kind = 'coupon' order by created_at`))
    .filter(isValidDay).map(({ code, title, text }) => ({ code, title, text }))
  return { coupons, loyalty }
}
