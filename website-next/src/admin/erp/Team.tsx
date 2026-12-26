'use client'

import { useState } from 'react'
import { post, useLoad, type Row } from './api'
import { addDays, day, money, num, time, today, words } from './format'
import { ask, Badge, DateRange, Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Pick, Table, Tabs, useAct, useAll, useMe, useTab, useVersion, type Field } from './ui'
import './pos.css'

const DEPARTMENTS = ['Kitchen', 'Service', 'Cashier', 'Management', 'Delivery', 'Cleaning', 'Administration']
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const LEAVE: [string, string][] = [['casual', 'Casual'], ['sick', 'Sick'], ['earned', 'Earned'], ['unpaid', 'Unpaid']]

function People() {
  const { can } = useMe()
  const manage = can('staff.manage')
  const [f, setF] = useState({ department: '', status: '' })
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<'edit' | 'login' | ''>('')
  const roles = useLoad('/roles')
  const { version, changed } = useVersion()
  const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'department', label: 'Department', type: 'select', required: true, options: DEPARTMENTS }, { name: 'designation', label: 'Job' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'joiningDate', label: 'Joined on', type: 'date' }, { name: 'salary', label: 'Salary per month', type: 'number', min: 0 }, { name: 'weeklyOff', label: 'Day off', type: 'select', options: [['', 'None'], ...WEEK.map((d, i): [string, string] => [String(i), d])] }, { name: 'status', label: 'Status', type: 'select', options: ['active', 'on_leave', 'left'], start: 'active' }, { name: 'employeeCode', label: 'Staff number', hint: 'Empty: given automatically' }, { name: 'emergencyContact', label: 'Emergency contact' }, { name: 'address', label: 'Address', wide: true }]
  return (
    <>
      <List path='/employees' version={version} params={f} search='Name, phone or number' empty='No employees yet.' onOpen={setOpen}
        filters={<><Pick label='Department' value={f.department} onChange={(department) => setF({ ...f, department })} options={DEPARTMENTS} /><Pick label='Status' value={f.status} onChange={(status) => setF({ ...f, status })} options={['active', 'on_leave', 'left']} />{manage && <button type='button' className='btn btn-primary' onClick={() => { setOpen(null); setForm('edit') }}>Add an employee</button>}</>}
        columns={[{ label: 'Name', show: (r) => <>{r.name}<small>{r.employeeCode} · {r.designation || r.department}</small></> }, { label: 'Phone', show: (r) => r.phone || '–' }, { label: 'Login', show: (r) => (r.username ? <span>{r.role}<small>{r.username}</small></span> : 'None') }, { label: 'Today', show: (r) => (r.workingSince ? `At work since ${time(r.workingSince)}` : '–') }, { label: 'Status', show: (r) => <Badge value={r.status} /> }]} />
      {open && !form && (
        <Dialog title={open.name} onClose={() => setOpen(null)}>
          <Facts rows={[['Number', open.employeeCode], ['Department', open.department], ['Job', open.designation], ['Phone', open.phone && <a href={`tel:${open.phone}`}>{open.phone}</a>], ['Email', open.email], ['Joined', open.joiningDate && day(open.joiningDate)], ['Salary', manage && money(open.salary)], ['Day off', open.weeklyOff !== null && WEEK[open.weeklyOff]], ['Emergency contact', open.emergencyContact], ['Address', open.address], ['Login', open.username ? `${open.username} (${open.role})` : 'None'], ['Status', <Badge key='s' value={open.status} />]]} />
          {manage && <footer><button type='button' className='btn btn-secondary' onClick={() => setForm('login')}>{open.username ? 'Change login' : 'Give a login'}</button><button type='button' className='btn btn-primary' onClick={() => setForm('edit')}>Edit</button></footer>}
        </Dialog>
      )}
      {form === 'edit' && <FormDialog wide title={open ? 'Edit employee' : 'Add an employee'} value={open ? { ...open, weeklyOff: open.weeklyOff ?? '' } : {}} fields={fields} onClose={() => { setForm(''); setOpen(null) }} onSave={async (v) => { await post('/employees', v); changed() }} />}
      {form === 'login' && open && <FormDialog title={`Login of ${open.name}`} value={{ username: open.username, roleId: open.roleId, allBranches: open.allBranches }} onClose={() => { setForm(''); setOpen(null) }} onSave={async (v) => { await post('/employees/login', { ...v, id: open.id }); changed() }}
        fields={[{ name: 'username', label: 'User name', hint: 'Empty: takes the login away' }, { name: 'roleId', label: 'Role', type: 'select', options: (roles.data?.roles ?? []).map((r: Row) => [r.id, r.name]) }, { name: 'password', label: open.username ? 'New password' : 'Password', type: 'password', hint: open.username ? 'Empty: stays as it is' : 'At least 8 characters' }, { name: 'allBranches', label: 'May see every branch', type: 'check' }]}>
        {(v) => ['owner', 'super_admin'].includes(v.roleId) && <p style={{ marginTop: 12 }}>As soon as an owner has a login, the shared password stops working. Write this one down.</p>}</FormDialog>}
    </>
  )
}

function Roster() {
  const { can } = useMe()
  const manage = can('attendance.manage')
  const monday = (d: string) => addDays(d, -((new Date(d).getUTCDay() + 6) % 7))
  const [from, setFrom] = useState(monday(today()))
  const loaded = useLoad(`/roster?from=${from}`)
  const shifts = useAll('/shifts')
  const [shift, setShift] = useState<Row | null>(null)
  const [mark, setMark] = useState<Row | null>(null)
  const { busy, act } = useAct()
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
  const clock = (d: string | null) => (d ? new Date(Date.parse(d) + 330 * 60000).toISOString().slice(11, 16) : '')
  return (
    <section className='erp-card'>
      <div className='erp-filters'>
        <div className='erp-week'><button type='button' className='btn btn-secondary small' onClick={() => setFrom(addDays(from, -7))}>Week before</button><b>{day(from)} to {day(days[6])}</b><button type='button' className='btn btn-secondary small' onClick={() => setFrom(addDays(from, 7))}>Next week</button></div>
        {manage && <button type='button' className='btn btn-primary small' onClick={() => setShift({})}>Add a shift</button>}
        {shifts.rows.filter((s) => s.isActive).map((s) => <button type='button' key={s.id} className='erp-link' disabled={!manage} onClick={() => setShift(s)}>{s.name} {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}</button>)}
      </div>
      <Loaded from={loaded}>
        {(r) => (r.people.length === 0 ? <Empty>Add employees first.</Empty> : <div className='roster'><Table rows={r.people} columns={[{ label: 'Name', show: (p) => <span><b>{p.name}</b><small>{p.department}</small></span> }, ...days.map((d) => ({
          label: new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }), show: (p: Row) => {
            const planned = r.roster.find((x: Row) => x.employeeId === p.id && x.day === d)
            const was = r.attendance.find((x: Row) => x.employeeId === p.id && x.day === d)
            const away = r.leave.some((l: Row) => l.employeeId === p.id && l.fromDay <= d && l.toDay >= d)
            return (
              <span>
                {away ? <Badge value='Leave' tone='wait' /> : manage ? <select aria-label={`${p.name}, ${day(d)}`} disabled={busy} value={planned?.shiftId ?? ''} onChange={(e) => act(async () => { await post('/roster', { employeeId: p.id, day: d, shiftId: e.target.value }); await loaded.refresh() })}><option value=''>{p.weeklyOff === new Date(d).getUTCDay() ? 'Day off' : '–'}</option>{r.shifts.map((s: Row) => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : r.shifts.find((s: Row) => s.id === planned?.shiftId)?.name ?? '–'}
                {d <= today() && (manage ? <button type='button' className='erp-link' style={{ fontSize: 12 }} aria-label={`Attendance of ${p.name}, ${day(d)}`} onClick={() => setMark({ employeeId: p.id, name: p.name, day: d, status: was?.status ?? 'present', checkIn: clock(was?.checkIn), checkOut: clock(was?.checkOut), note: was?.note ?? '' })}>{was ? `${words(was.status)}${was.checkIn ? ` ${clock(was.checkIn)}–${clock(was.checkOut) || '…'}` : ''}` : 'Mark'}</button> : was && <small>{words(was.status)}</small>)}
              </span>
            )
          },
        }))]} /></div>)}
      </Loaded>
      {shift && <FormDialog title={shift.id ? 'Shift' : 'Add a shift'} value={{ isActive: true, ...shift }} onClose={() => setShift(null)} onSave={async (v) => { await post('/shifts', v); shifts.refresh(); loaded.refresh() }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'startTime', label: 'From', type: 'time', required: true }, { name: 'endTime', label: 'To', type: 'time', required: true }, { name: 'isActive', label: 'In use', type: 'check' }]} />}
      {mark && <FormDialog title={`${mark.name}, ${day(mark.day)}`} value={mark} onClose={() => setMark(null)} onSave={async (v) => { await post('/attendance', v); await loaded.refresh() }} fields={[{ name: 'status', label: 'Attendance', type: 'select', required: true, options: ['present', 'half_day', 'absent', 'leave', 'weekly_off'] }, { name: 'checkIn', label: 'Came', type: 'time' }, { name: 'checkOut', label: 'Left', type: 'time' }, { name: 'note', label: 'Note', wide: true }]} />}
    </section>
  )
}

const leaveFields: Field[] = [{ name: 'fromDay', label: 'From', type: 'date', required: true }, { name: 'toDay', label: 'To', type: 'date', required: true }, { name: 'kind', label: 'Kind', type: 'select', required: true, options: LEAVE }, { name: 'reason', label: 'Reason', wide: true }]
function Leave({ own }: { own?: boolean }) {
  const { me, can } = useMe()
  const manage = can('attendance.manage') && !own
  const [status, setStatus] = useState('')
  const [form, setForm] = useState(false)
  const people = useLoad(manage ? '/employees/names' : '')
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const decide = async (id: string, approve: boolean) => { await act(() => post('/leave/decide', { id, approve }), 'Saved'); changed() }
  return (
    <>
      <List path='/leave' version={version} params={{ status }} search={false} empty='No leave requests.' filters={<><Pick label='Status' value={status} onChange={setStatus} options={['pending', 'approved', 'rejected']} />{(me.id || manage) && <button type='button' className='btn btn-primary' onClick={() => setForm(true)}>{own ? 'Ask for leave' : 'Add leave'}</button>}</>}
        columns={[{ label: 'Name', show: (r) => <b>{r.name}</b> }, { label: 'Days', show: (r) => `${day(r.fromDay)} to ${day(r.toDay)}` }, { label: 'Kind', show: (r) => <span>{words(r.kind)}<small>{r.reason}</small></span> }, { label: 'Status', show: (r) => <span><Badge value={r.status} /><small>{r.decidedName}</small></span> }, ...(manage ? [{ label: '', show: (r: Row) => r.status === 'pending' && r.employeeId !== me.id && <div className='erp-row'><button type='button' className='btn btn-secondary small' disabled={busy} onClick={() => decide(r.id, false)}>Reject</button><button type='button' className='btn btn-primary small' disabled={busy} onClick={() => decide(r.id, true)}>Approve</button></div> }] : [])]} />
      {form && <FormDialog title='Leave' onClose={() => setForm(false)} onSave={async (v) => { await post('/leave', v); changed() }} fields={[...(manage ? [{ name: 'employeeId', label: 'Employee', type: 'select' as const, required: !me.id, options: (people.data?.people ?? []).map((p: Row) => [p.id, p.name]) }] : []), ...leaveFields]} />}
    </>
  )
}

function Performance() {
  const [range, setRange] = useState({ from: addDays(today(), -29), to: today() })
  const loaded = useLoad(range.from && range.to ? `/staff/performance?from=${range.from}&to=${range.to}` : '')
  return <section className='erp-card'><div className='erp-filters'><DateRange {...range} onChange={(from, to) => setRange({ from, to })} /></div><Loaded from={loaded}>{({ people }) => (people.length ? <Table rows={people} columns={[{ label: 'Name', show: (p) => <span><b>{p.name}</b><small>{p.department}</small></span> }, { label: 'Orders', right: true, show: (p) => p.orders }, { label: 'Sales', right: true, show: (p) => money(p.sales) }, { label: 'Payments taken', right: true, show: (p) => money(p.paymentsTaken) }, { label: 'Days at work', right: true, show: (p) => p.daysPresent }, { label: 'Hours', right: true, show: (p) => num(p.hours) }]} /> : <Empty>No employees yet.</Empty>)}</Loaded></section>
}

function Roles() {
  const { can } = useMe()
  const loaded = useLoad('/roles')
  const [form, setForm] = useState<Row | null>(null)
  const manage = can('roles.manage')
  const fixed = (r: Row) => ['owner', 'super_admin'].includes(r.id)
  return (
    <section className='erp-card'>
      {manage && <div className='erp-filters'><button type='button' className='btn btn-primary' onClick={() => setForm({ permissions: [] })}>Add a role</button></div>}
      <Loaded from={loaded}>{({ roles, permissions }) => (
        <>
          <Table rows={roles} onOpen={manage ? (r) => !fixed(r) && setForm(r) : undefined} columns={[{ label: 'Role', show: (r) => r.name }, { label: 'People', right: true, show: (r) => r.people }, { label: 'May', show: (r) => <span>{fixed(r) ? 'Everything' : `${r.permissions.length} of ${permissions.length} things`}</span> }]} />
          {form && <FormDialog wide title={form.id ? form.name : 'Add a role'} value={form} onClose={() => setForm(null)} onSave={async (v) => { await post('/roles', { id: v.id ?? '', name: v.name, permissions: v.permissions }); await loaded.refresh() }} fields={[{ name: 'name', label: 'Name', required: true }]}>
            {(v, set) => <div className='erp-grid' style={{ marginTop: 14 }}>{[...new Set(permissions.map((p: Row) => p.area))].map((area) => <fieldset key={area as string} style={{ border: 0 }}><legend><b>{area as string}</b></legend>{permissions.filter((p: Row) => p.area === area).map((p: Row) => <label key={p.key} className='erp-field check'><input type='checkbox' checked={v.permissions.includes(p.key)} onChange={(e) => set({ ...v, permissions: e.target.checked ? [...v.permissions, p.key] : v.permissions.filter((x: string) => x !== p.key) })} />{p.label}</label>)}</fieldset>)}</div>}
          </FormDialog>}
        </>
      )}</Loaded>
    </section>
  )
}

export default function Team() {
  const [tab, setTab] = useTab('people')
  return (
    <Page title='Staff'>
      <Tabs tabs={[['people', 'Employees'], ['roster', 'Shifts and attendance'], ['leave', 'Leave'], ['performance', 'Performance'], ['roles', 'Roles']]} value={tab} onChange={setTab} />
      {tab === 'people' && <People />}{tab === 'roster' && <Roster />}{tab === 'leave' && <Leave />}{tab === 'performance' && <Performance />}{tab === 'roles' && <Roles />}
    </Page>
  )
}

/** What everyone can do for themselves. */
export function MyPage() {
  const { me, working, refresh } = useMe()
  const { busy, act } = useAct()
  const [password, setPassword] = useState(false)
  const atWork = working?.checkIn && !working.checkOut
  return (
    <Page title={me.name}>
      <section className='erp-card'><Facts rows={[['Role', me.role], ['Came today', working?.checkIn && time(working.checkIn)], ['Left today', working?.checkOut && time(working.checkOut)]]} />
        {me.id ? <div className='erp-row' style={{ marginTop: 14 }}>
          {!working?.checkIn && <button type='button' className='btn btn-primary' disabled={busy} onClick={() => act(async () => { await post('/me/clock', { action: 'in' }); refresh() }, 'Good to see you!')}>Start work</button>}
          {!working?.checkOut && <button type='button' className={`btn ${atWork ? 'btn-primary' : 'btn-secondary'}`} disabled={busy} onClick={async () => { if (await ask({ title: 'Finish work now?', yes: 'Finish' })) act(async () => { await post('/me/clock', { action: 'out' }); refresh() }, 'See you!') }}>Finish work</button>}
          <button type='button' className='btn btn-secondary' onClick={() => setPassword(true)}>Change password</button></div>
          : <p style={{ marginTop: 14 }}>You are signed in with the shared password. Give everyone their own login under Staff, so it is clear who did what.</p>}
      </section>
      {me.id && <><h2>My leave</h2><Leave own /></>}
      {password && <FormDialog title='Change password' save='Change' onClose={() => setPassword(false)} onSave={async (v) => { if (v.next !== v.again) throw new Error('The two new passwords are not the same.'); await post('/me/password', { current: v.current, next: v.next }) }} fields={[{ name: 'current', label: 'Password now', type: 'password', required: true }, { name: 'next', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters. You sign in again afterwards.' }, { name: 'again', label: 'New password again', type: 'password', required: true }]} />}
    </Page>
  )
}
