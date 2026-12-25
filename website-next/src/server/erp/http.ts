import type { Request, RequestHandler } from 'express'
import { z } from 'zod'
import { query, withTransaction } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import type { Permission } from './permissions.ts'
import { allow, type Staff } from './staff.ts'

const friendly = (error: any): string | null => {
  if (error instanceof UserError) return error.message
  if (error instanceof z.ZodError) {
    const { path, message } = error.issues[0]
    return path.length ? `${String(path[path.length - 1]).replace(/([A-Z])/g, ' $1').toLowerCase()}: ${message}` : message
  }
  switch (error?.code) {
    case '23505': return 'This already exists.'
    case '23503': return 'This is still used somewhere else, so it cannot be removed.'
    case '23514': return 'Please check the values. One of them is not allowed.'
    case '23P01': case 'P0001': return error.message
    case '42501': return 'Your role does not allow this. Ask the owner or manager.'
    case '22003': return 'That number is too large.'
    default: return null
  }
}

/** Database names (order_number) become the names the screens use (orderNumber). */
export const camel = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(camel)
  if (value === null || typeof value !== 'object' || value instanceof Date) return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()), camel(v)]))
}

type Ctx<T> = { input: T; staff: Staff; req: Request }

/**
 * One staff address. Checks the login, permission and input, and saves everything together or not at all.
 * With an idempotency-key header, a repeated request gets the first answer and changes nothing.
 */
export function route<S extends z.ZodType>(
  permission: Permission | Permission[] | null, schema: S, work: (ctx: Ctx<z.infer<S>>) => Promise<object | void>
): RequestHandler[] {
  const needed = permission === null ? [] : [permission].flat()
  return [allow(...needed) as RequestHandler, async (req, res) => {
    try {
      const input = schema.parse(req.method === 'GET' ? req.query : req.body ?? {})
      const key = req.method === 'GET' ? '' : String(req.headers['idempotency-key'] || '').slice(0, 100)
      const answer = await withTransaction(async () => {
        if (key) {
          const { rowCount } = await query('insert into coterie.idempotency_keys (key) values ($1) on conflict do nothing', [key])
          if (!rowCount) return (await query('select response from coterie.idempotency_keys where key = $1', [key])).rows[0]?.response ?? {}
        }
        const result = (await work({ input, staff: req.staff!, req })) ?? {}
        if (key) await query('update coterie.idempotency_keys set response = $2 where key = $1', [key, JSON.stringify(result)])
        return result
      })
      res.json({ success: true, ...(camel(answer) as object) })
    } catch (error: any) {
      const message = friendly(error)
      if (message) { res.status(error?.code === '42501' ? 403 : 200).json({ success: false, message }); return }
      console.error(`${req.method} ${req.path}:`, error)
      res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
    }
  }]
}

// ---------------------------------------------------------------- input

export const none = z.object({})
export const id = z.string().regex(/^[a-z0-9]{1,24}$/, 'not valid')
export const text = (max = 300) => z.string().trim().max(max).default('')
export const need = (max = 150) => z.string().trim().min(1, 'please fill this in').max(max)
export const amount = z.coerce.number().min(0, 'cannot be below 0').max(99999999)
export const positive = z.coerce.number().positive('must be more than 0').max(99999999)
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'choose a date').refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'choose a date')
/** Empty form fields arrive as "" */
export const maybe = <T extends z.ZodType>(type: T) => z.preprocess((v) => (v === '' || v === undefined ? null : v), type.nullable())
export const flag = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean())
export const paging = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), q: z.string().trim().max(80).default('') })
export const PAGE_SIZE = 25

/** Rows of a SELECT, one page at a time, with the total number of rows. The SQL is ours; params come from the visitor. */
export async function pageOf(sql: string, params: unknown[], page: number, orderBy: string) {
  const { rows } = await query(`select *, count(*) over () as "fullCount" from (${sql}) x order by ${orderBy} limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`, params)
  const total = rows[0]?.fullCount ?? 0
  return { rows: rows.map(({ fullCount: _, ...row }: any) => row), total, pages: Math.max(Math.ceil(total / PAGE_SIZE), 1), page }
}

export const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`
export const one = async (sql: string, params: unknown[] = []) => (await query(sql, params)).rows[0] ?? null
export const many = async (sql: string, params: unknown[] = []): Promise<any[]> => (await query(sql, params)).rows

/** Who did what. Can never be changed afterwards. */
export const audit = (staff: { name: string } | null, action: string, entity: string, entityId: string, details: object = {}) =>
  query('insert into coterie.audit_logs (staff_name, action, entity, entity_id, details) values ($1, $2, $3, $4, $5)',
    [staff?.name ?? 'System', action, entity, entityId, JSON.stringify(details)])

export const nextNumber = async (branchId: string, name: string, prefix: string) =>
  `${prefix}${(await one('select coterie.next_number($1, $2) as n', [branchId, name])).n}`
