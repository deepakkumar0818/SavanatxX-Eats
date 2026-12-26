import { query, staffContext } from '../config/db.js'
import type { Permission } from './permissions.ts'
import { ownerHasLogin } from './staff.ts'

/*
 * Notifications on the phones of the app, for staff and for customers, through Expo and Firebase.
 * They pass through other companies, so they never contain a guest's name, phone number or address.
 */
type Message = {
  branchId: string; title: string; body: string
  /** Screen of the app that opens with a tap */
  path: string
  /** One person, or everybody who may do this */
  to: { employeeId: string } | { may: Permission[] }
}
const missingTable = (error: any) => error?.code === '42P01'

async function devicesFor({ branchId, to }: Message): Promise<string[]> {
  if ('employeeId' in to) {
    const { rows } = await query(`select d.token from coterie.push_devices d join coterie.employees e on e.id = d.employee_id
        where e.id = $1 and e.status = 'active' and e.password is not null`, [to.employeeId])
    return rows.map((r: any) => r.token)
  }
  const { rows } = await query(
    `select d.token, d.employee_id from coterie.push_devices d left join coterie.employees e on e.id = d.employee_id
      where d.branch_id = $1 and (d.employee_id is null or (e.status = 'active' and e.password is not null and (e.role_id in ('owner', 'super_admin')
        or exists (select 1 from coterie.role_permissions p where p.role_id = e.role_id and p.permission = any($2)))))`, [branchId, to.may])
  // Devices of the shared password only count while that password still works
  const shared = rows.some((r: any) => !r.employee_id) && !(await ownerHasLogin())
  return rows.filter((r: any) => r.employee_id || shared).map((r: any) => r.token)
}

async function sendTo(tokens: string[], table: 'push_devices' | 'customer_devices', message: { title: string; body: string; path: string }) {
  for (let i = 0; i < tokens.length; i += 100) {
    const some = tokens.slice(i, i + 100)
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify(some.map((to) => ({ to, title: message.title, body: message.body.slice(0, 180), data: { path: message.path }, sound: 'default', priority: 'high', channelId: 'orders' }))),
    })
    const { data } = await response.json() as { data?: any[] }
    // The app was removed from these phones
    const gone = some.filter((_, n) => data?.[n]?.details?.error === 'DeviceNotRegistered')
    if (gone.length) await query(`delete from coterie.${table} where token = any($1)`, [gone])
  }
}

export const tellStaff = (message: Message) => later(async () => sendTo(await devicesFor(message), 'push_devices', message))

/** News about the customer's own order, on the phones where they are signed in. */
export function tellCustomer(customerId: string | null, message: { title: string; body: string; path: string }) {
  if (!customerId) return
  later(async () => {
    const { rows } = await query('select token from coterie.customer_devices where customer_id = $1', [customerId])
    await sendTo(rows.map((r: any) => r.token), 'customer_devices', message)
  })
}
/** Never throws and is never waited for: an order must not fail because a phone cannot be reached. */
function later(work: () => Promise<void>) {
  const job = staffContext.exit(work).catch((error: any) => { if (!missingTable(error)) console.error('Push:', error.message) })
  // Vercel stops a finished request; this keeps it alive until the message is out
  ;(globalThis as any)[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(job)
}

export async function saveDevice(token: string, employeeId: string, branchId: string) {
  try {
    await staffContext.exit(() => query(
      `insert into coterie.push_devices (token, employee_id, branch_id) values ($1, $2, $3)
       on conflict (token) do update set employee_id = excluded.employee_id, branch_id = excluded.branch_id, last_seen_at = now()`, [token, employeeId || null, branchId]))
    return { on: true }
  } catch (error) {
    if (missingTable(error)) return { on: false }
    throw error
  }
}
/** Answers { on: false } while the table is missing, so the app can say so instead of failing. */
export async function saveCustomerDevice(token: string, customerId: string) {
  try {
    await query(`insert into coterie.customer_devices (token, customer_id) values ($1, $2)
      on conflict (token) do update set customer_id = excluded.customer_id, last_seen_at = now()`, [token, customerId])
    return { on: true }
  } catch (error) {
    if (missingTable(error)) return { on: false }
    throw error
  }
}
export const forgetCustomerDevice = (token: string, customerId: string) => query('delete from coterie.customer_devices where token = $1 and customer_id = $2', [token, customerId])
  .catch((error: any) => { if (!missingTable(error)) throw error })
export async function forgetDevice(token: string) {
  await staffContext.exit(() => query('delete from coterie.push_devices where token = $1', [token])).catch((error: any) => { if (!missingTable(error)) throw error })
}
