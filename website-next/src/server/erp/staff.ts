import crypto from 'crypto'
import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { query, staffContext } from '../config/db.js'
import { getJwtSecret } from '../config/jwtSecret.js'
import type { Permission } from './permissions.ts'

export type Staff = {
  id: string; name: string; role: string; branchId: string; allBranches: boolean; permissions: '*' | Set<string>
}
declare module 'express-serve-static-core' { interface Request { staff?: Staff } }

const recent = new Map<string, { at: number; staff: any }>()
export const forgetStaff = () => recent.clear()

/** The shared password works until the first owner has a login of their own. */
export async function ownerHasLogin() {
  const { rows } = await query(
    `select 1 from coterie.employees where role_id in ('owner', 'super_admin') and password is not null and status <> 'left' limit 1`
  )
  return rows.length > 0
}

async function findStaff(token: string): Promise<any> {
  const key = crypto.createHash('sha256').update(token).digest('hex')
  const known = recent.get(key)
  if (known && Date.now() - known.at < 5000) return known.staff
  const payload = jwt.verify(token, getJwtSecret()) as any
  let staff: any = null
  if (payload.role === 'admin') {
    if (!(await ownerHasLogin())) staff = { id: '', name: 'Admin', role: 'Shared password', branchId: 'main', allBranches: true, permissions: '*' }
  } else if (payload.role === 'staff') {
    const { rows: [row] } = await query(
      `select e.id, e.name, e.branch_id, e.all_branches, e.role_id, r.name as role, e.session_version,
              array(select permission from coterie.role_permissions p where p.role_id = e.role_id) as permissions
         from coterie.employees e join coterie.roles r on r.id = e.role_id
        where e.id = $1 and e.status <> 'left' and e.password is not null`,
      [String(payload.sid)]
    )
    if (row && row.session_version === payload.v) {
      staff = {
        id: row.id, name: row.name, role: row.role, branchId: row.branch_id, allBranches: row.all_branches,
        permissions: ['owner', 'super_admin'].includes(row.role_id) ? '*' : new Set(row.permissions),
      }
    }
  }
  if (recent.size > 500) recent.clear()
  recent.set(key, { at: Date.now(), staff })
  return staff
}

export const can = (staff: Staff | undefined, permission: Permission) =>
  staff?.permissions === '*' || Boolean(staff?.permissions.has(permission))

/** Runs `next` with the database told who is asking. */
export const enter = (staff: Staff, next: () => unknown) => staffContext.run({
  branch: staff.branchId, staff: staff.id, perms: staff.permissions === '*' ? '*' : `,${[...staff.permissions].join(',')},`,
}, next)

/** Only signed-in staff with one of these permissions may continue. Without any, every signed-in staff member may. */
export const allow = (...needed: Permission[]) => async (req: Request, res: Response, next: NextFunction) => {
  let staff: Staff | null = null
  try {
    const found = await findStaff(String(req.headers.token || ''))
    staff = found && { ...found }
  } catch (error: any) {
    if (!(error instanceof jwt.JsonWebTokenError)) {
      console.error('Checking the login:', error.message)
      res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
      return
    }
  }
  if (!staff) {
    res.status(401).json({ success: false, message: 'Please sign in to the admin panel.' })
    return
  }
  const branch = String(req.headers.branch || '')
  if (branch && staff.allBranches && /^[a-z0-9]{1,24}$/.test(branch)) staff.branchId = branch
  if (needed.length && !needed.some((p) => can(staff!, p))) {
    res.status(403).json({ success: false, message: 'Your role does not allow this. Ask the owner or manager.' })
    return
  }
  req.staff = staff
  enter(staff, next)
}

/** After a file upload, whose events do not remember who was asking. */
export const again = (req: Request, _res: Response, next: NextFunction) => { enter(req.staff!, next) }
