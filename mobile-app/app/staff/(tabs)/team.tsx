import { useState } from 'react'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { changed, useLoad } from '@/lib/queries'
import { Badge, Small } from '@/ui/base'
import { FormSheet } from '@/ui/form'
import { List } from '@/ui/list'

/** Logins, roles and forgotten passwords. New employees, shifts and salaries are on the staff website. */
export default function Team() {
  const roles = useLoad('/roles')
  const [open, setOpen] = useState<Row | null>(null)
  return (
    <Module name='team'>
      <List path='/employees' search='Name, phone or code' empty='No employees yet. Add them on the staff website under Staff.' onOpen={setOpen} top={<Small>Tap a name to give a login, change the role or set a new password when somebody has forgotten it.</Small>}
        line={(r) => ({ title: r.name, sub: [r.employeeCode, r.department].filter(Boolean).join(' · '), more: r.username ? `User name: ${r.username}` : 'No login', badge: <>{r.role && <Badge value={r.role} tone='info' />}{r.workingSince && <Badge value='At work' tone='good' />}</> })} />
      {open && <FormSheet title={`Login of ${open.name}`} value={{ username: open.username, roleId: open.roleId, allBranches: open.allBranches }} onClose={() => setOpen(null)} onSave={async (v) => { await post('/employees/login', { id: open.id, username: v.username, password: v.password, roleId: v.roleId, allBranches: v.allBranches }); await changed() }}
        fields={[{ name: 'username', label: 'User name', hint: 'Empty: takes the login away' }, { name: 'roleId', label: 'Role', type: 'select', options: (roles.data?.roles ?? []).map((r: Row): [string, string] => [r.id, r.name]) }, { name: 'password', label: open.username ? 'New password' : 'Password', type: 'password', hint: open.username ? 'Empty: stays as it is' : 'At least 8 characters' }, { name: 'allBranches', label: 'May see every branch', type: 'check' }]} />}
    </Module>
  )
}
