import type { Router } from 'express'
import { z } from 'zod'
import { query } from '../config/db.js'
import { UserError } from '../utils/UserError.js'
import { audit, id, like, one, pageOf, paging, route } from './http.ts'
import type { Permission } from './permissions.ts'

type Definition = {
  table: string
  read: Permission | null
  write: Permission
  fields: z.ZodObject
  search?: string[]
  orderBy?: string
  /** Extra columns for the list, written with t. for the table itself. */
  extra?: string
  /** Column names (snake_case) that can be used as ?column=value */
  filters?: string[]
  json?: string[]
  remove?: 'delete' | 'deactivate' | null
  /** Runs before saving; may change the values or refuse them. */
  before?: (values: any, current: any | null) => Promise<void> | void
  hideFromList?: string[]
}

const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** List, search, add, change and remove for one simple table, so that every module works the same way. */
export function resource(router: Router, name: string, def: Definition) {
  const table = `coterie.${def.table}`
  const filters = def.filters ?? []

  router.get(`/${name}`, ...route(def.read, paging.extend({ all: z.string().optional() }).loose(), async ({ input }: any) => {
    const params: unknown[] = []
    const where: string[] = []
    if (input.q && def.search?.length) {
      params.push(like(input.q))
      where.push(`(${def.search.map((c) => `t.${c} ilike $1`).join(' or ')})`)
    }
    for (const column of filters) {
      const value = input[column]
      if (value === undefined || value === '') continue
      params.push(String(value))
      where.push(`t.${column}::text = $${params.length}`)
    }
    const sql = `select t.*${def.extra ? `, ${def.extra}` : ''} from ${table} t${where.length ? ` where ${where.join(' and ')}` : ''}`
    const orderBy = def.orderBy ?? 'created_at desc, id'
    if (input.all) return { rows: (await query(`select * from (${sql}) x order by ${orderBy} limit 1000`, params)).rows }
    return pageOf(sql, params, input.page, orderBy)
  }))

  router.post(`/${name}`, ...route(def.write, def.fields.extend({ id: id.optional() }), async ({ input, staff }: any) => {
    const { id: rowId, ...values } = input
    const current = rowId ? await one(`select * from ${table} where id = $1 for update`, [rowId]) : null
    if (rowId && !current) throw new UserError('Not found. Please refresh.')
    await def.before?.(values, current)
    const entries = Object.entries(values).filter(([, v]) => v !== undefined)
    const params = entries.map(([k, v]) => (def.json?.includes(k) ? JSON.stringify(v) : v))
    const columns = entries.map(([k]) => `"${snake(k)}"`)
    const { rows: [row] } = rowId
      ? await query(`update ${table} set ${columns.map((c, i) => `${c} = $${i + 1}`).join(', ')} where id = $${columns.length + 1} returning *`, [...params, rowId])
      : await query(`insert into ${table} (${columns.join(', ')}) values (${params.map((_, i) => `$${i + 1}`).join(', ')}) returning *`, params)
    await audit(staff, rowId ? 'Changed' : 'Added', def.table, row.id, { name: row.name ?? row.title ?? row.code ?? row.number ?? '' })
    return { row }
  }))

  if (def.remove) {
    router.post(`/${name}/remove`, ...route(def.write, z.object({ id }), async ({ input, staff }) => {
      const { rows: [row] } = await query(def.remove === 'delete'
        ? `delete from ${table} where id = $1 returning *` : `update ${table} set is_active = false where id = $1 returning *`, [input.id])
      if (!row) throw new UserError('Not found. Please refresh.')
      await audit(staff, def.remove === 'delete' ? 'Deleted' : 'Switched off', def.table, input.id, { name: row.name ?? row.title ?? row.code ?? '' })
    }))
  }
}
