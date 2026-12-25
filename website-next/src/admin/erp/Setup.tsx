'use client'

import { useState } from 'react'
import { DISH_CATEGORIES } from '../../utils/category'
import { post, useLoad, type Row } from './api'
import { day, when, words } from './format'
import { Badge, DateRange, Dialog, Empty, Facts, Fields, FormDialog, List, Loaded, Page, Problem, Table, Tabs, useAct, useAll, useMe, useTab, useVersion, type Field } from './ui'

const FORMS: { key: string; title: string; text?: string; fields: Field[] }[] = [
  { key: 'profile', title: 'Restaurant', text: 'Printed on bills and invoices. Empty fields use the branch.', fields: [{ name: 'name', label: 'Name' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'address', label: 'Address', wide: true }] },
  { key: 'tax', title: 'GST and licences', text: 'GST is only added to bills once a GSTIN is saved here. Ask your accountant for the right rate.', fields: [{ name: 'legalName', label: 'Registered name' }, { name: 'gstin', label: 'GSTIN' }, { name: 'fssai', label: 'FSSAI licence number' }, { name: 'defaultRate', label: 'GST % for dishes', type: 'number', min: 0, max: 100, hint: 'A dish can have its own rate.' }, { name: 'pricesIncludeTax', label: 'Menu prices already include GST', type: 'check' }] },
  { key: 'billing', title: 'Billing', fields: [{ name: 'invoicePrefix', label: 'Letters before invoice numbers' }, { name: 'servicePercent', label: 'Service charge % (dine-in)', type: 'number', min: 0, max: 30, hint: 'Guests may refuse it, so staff can remove it on a bill.' }, { name: 'discountApprovalPercent', label: 'Discounts above this % need a manager', type: 'number', min: 0, max: 100 }, { name: 'paperWidth', label: 'Receipt paper', type: 'select', options: [['80', '80 mm'], ['58', '58 mm']] }, { name: 'receiptFooter', label: 'Text at the end of a bill', wide: true }, { name: 'roundToRupee', label: 'Round the total to full rupees', type: 'check' }] },
  { key: 'kitchen', title: 'Kitchen', fields: [{ name: 'stockEvent', label: 'Take ingredients out of stock when a dish is', type: 'select', required: true, options: [['cooking', 'being cooked'], ['ready', 'ready']] }] },
  { key: 'stock', title: 'Stock', fields: [{ name: 'expiryAlertDays', label: 'Warn this many days before expiry', type: 'number', min: 1, max: 90, step: '1' }, { name: 'allowNegative', label: 'Allow stock below zero', type: 'check', hint: 'If off, a dish cannot be started when an ingredient is missing.' }] },
  { key: 'booking', title: 'Reservations', fields: [{ name: 'durationMins', label: 'A visit takes (minutes)', type: 'number', min: 15, max: 480, step: '1' }, { name: 'bufferMins', label: 'Time to clean (minutes)', type: 'number', min: 0, max: 120, step: '1' }] },
  { key: 'delivery', title: 'Delivery', fields: [{ name: 'charge', label: 'Delivery charge', type: 'number', min: 0 }, { name: 'freeAbove', label: 'Free from an order of', type: 'number', min: 0, hint: '0: never free' }] },
  { key: 'messages', title: 'WhatsApp messages to guests', fields: [{ name: 'orderAccepted', label: 'Order accepted', type: 'check' }, { name: 'orderReady', label: 'Order ready', type: 'check' }, { name: 'bookingConfirmed', label: 'Booking confirmed', type: 'check' }, { name: 'bookingReminder', label: 'Booking reminder', type: 'check' }, { name: 'lowStock', label: 'Low stock (to the staff number)', type: 'check' }] },
]
function SettingForm({ title, text, fields, value, onSave, children }: { title: string; text?: string; fields: Field[]; value: Row; onSave: (v: Row) => Promise<unknown>; children?: (v: Row, set: (v: Row) => void) => React.ReactNode }) {
  const [v, setV] = useState(value)
  const { busy, act } = useAct()
  return (
    <form className='erp-card' onSubmit={(e) => { e.preventDefault(); act(() => onSave(v), `${title}: saved`) }}>
      <h2>{title}</h2>{text && <p style={{ marginBottom: 12 }}>{text}</p>}<Fields fields={fields} value={v} onChange={setV} />{children?.(v, setV)}
      <button className='btn btn-primary' style={{ marginTop: 14 }} disabled={busy}>Save</button>
    </form>
  )
}

function General() {
  const loaded = useLoad('/settings')
  const save = (key: string) => async (value: Row) => { await post('/settings', { key, value }) }
  return (
    <Loaded from={loaded}>
      {({ settings, integrations }) => (
        <div className='erp-grid'>
          {FORMS.map(({ key, ...f }) => <SettingForm key={key} {...f} value={settings[key]} onSave={save(key)} />)}
          <SettingForm title='Loyalty points' value={settings.loyalty} onSave={save('loyalty')} fields={[{ name: 'pointsPer100', label: 'Points for every ₹100', type: 'number', min: 0 }, { name: 'pointValue', label: 'One point is worth ₹', type: 'number', min: 0.01 }, { name: 'maxShare', label: 'Points pay at most this part', type: 'number', min: 0, max: 1, hint: '0.5 is half of the dishes' }, { name: 'minPoints', label: 'Points can be used from', type: 'number', min: 0, step: '1' }, { name: 'referralPoints', label: 'Points for inviting somebody', type: 'number', min: 0, step: '1', hint: 'Given when the invited guest pays the first bill. 0: none' }]}>
            {(v, set) => <><h3>Levels</h3>{v.levels.map((l: Row, i: number) => { const change = (more: Row) => set({ ...v, levels: v.levels.map((x: Row, n: number) => (n === i ? { ...x, ...more } : x)) }); return (
              <div className='erp-line' key={i} style={{ marginBottom: 8 }}><input aria-label='Level name' required value={l.name} onChange={(e) => change({ name: e.target.value })} /><label>from <input type='number' min='0' step='1' required value={l.from} onChange={(e) => change({ from: e.target.value })} /> points</label><label><input type='number' min='0' max='100' required value={l.percent} style={{ width: 80 }} onChange={(e) => change({ percent: e.target.value })} /> % off</label>
                <button type='button' className='btn btn-secondary small' aria-label={`Remove level ${l.name}`} disabled={v.levels.length === 1} onClick={() => set({ ...v, levels: v.levels.filter((_: Row, n: number) => n !== i) })}>✕</button></div>) })}
              <button type='button' className='btn btn-secondary small' onClick={() => set({ ...v, levels: [...v.levels, { name: '', from: '', percent: 0 }] })}>Add a level</button></>}
          </SettingForm>
          <section className='erp-card'><h2>Connected services</h2><p style={{ marginBottom: 10 }}>Keys are kept in the settings of the hosting service, never here.</p><Table keyOf={(r) => r.name} rows={integrations} columns={[{ label: 'Service', show: (r) => <span><b>{r.name}</b>{!r.on && <small>Needs {r.needs}</small>}</span> }, { label: 'Status', show: (r) => <Badge value={r.on ? 'Connected' : 'Not connected'} tone={r.on ? 'good' : 'wait'} /> }]} /></section>
        </div>
      )}
    </Loaded>
  )
}

function Simple({ path, title, text, fields, start, columns }: { path: string; title: string; text?: string; fields: Field[]; start: Row; columns: { label: string; show: (r: any) => React.ReactNode }[] }) {
  const { rows, refresh } = useAll(path)
  const [form, setForm] = useState<Row | null>(null)
  return (
    <section className='erp-card'><div className='erp-head' style={{ marginBottom: 10 }}><h2>{title}</h2><button type='button' className='btn btn-primary small' onClick={() => setForm(start)}>Add</button></div>{text && <p style={{ marginBottom: 10 }}>{text}</p>}
      {rows.length ? <Table rows={rows} onOpen={setForm} columns={columns} /> : <Empty>None yet.</Empty>}
      {form && <FormDialog title={form.id ? form.name : `Add: ${title}`} value={form} fields={fields} onClose={() => setForm(null)} onSave={async (v) => { await post(path, v); refresh() }}>
        {(v, set) => 'categories' in v && <><h3>Dishes of these categories go here</h3><div className='erp-row'>{[...new Set([...DISH_CATEGORIES, ...v.categories])].map((c: string) => <label key={c} className='erp-field check'><input type='checkbox' checked={v.categories.includes(c)} onChange={(e) => set({ ...v, categories: e.target.checked ? [...v.categories, c] : v.categories.filter((x: string) => x !== c) })} />{c}</label>)}</div></>}
      </FormDialog>}
    </section>
  )
}
const used = { label: 'Used', show: (r: Row) => (r.isActive ? 'Yes' : 'No') }
const inUse: Field = { name: 'isActive', label: 'In use', type: 'check' }

export function Settings() {
  const { can } = useMe()
  const tabs = ([['general', 'General', can('settings.manage')], ['kitchen', 'Kitchen stations', can('menu.manage')], ['registers', 'Cash registers', can('settings.manage')], ['branches', 'Branches', can('branches.manage')]] as [string, string, boolean][]).filter((t) => t[2]).map(([k, l]): [string, string] => [k, l])
  const [tab, setTab] = useTab(tabs[0][0])
  return (
    <Page title='Settings'>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {!tabs.some(([k]) => k === tab) ? <Problem text='Your role does not allow this.' /> : tab === 'general' ? <General />
        : tab === 'kitchen' ? <Simple path='/stations' title='Kitchen stations' text='For example grill, pizza, bar. Each one can have its own screen.' start={{ categories: [], isActive: true, sort: 0 }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'sort', label: 'Order in lists', type: 'number', min: 0, step: '1' }, inUse]} columns={[{ label: 'Station', show: (r) => r.name }, { label: 'Categories', show: (r) => <span>{r.categories.join(', ') || '–'}</span> }, used]} />
          : tab === 'registers' ? <Simple path='/registers' title='Cash registers' start={{ isActive: true }} fields={[{ name: 'name', label: 'Name', required: true }, inUse]} columns={[{ label: 'Register', show: (r) => r.name }, used]} />
            : <Simple path='/branches' title='Branches' text='A new branch starts empty: add its tables, staff, stations and registers after choosing it at the top.' start={{ isActive: true }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'code', label: 'Short code', required: true, hint: 'Starts its order numbers' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'address', label: 'Address', wide: true }, inUse]} columns={[{ label: 'Branch', show: (r) => r.name }, { label: 'Code', show: (r) => r.code }, used]} />}
    </Page>
  )
}

export function Activity() {
  const [range, setRange] = useState({ from: '', to: '' })
  const [open, setOpen] = useState<Row | null>(null)
  const { version } = useVersion()
  const plain = (v: any): string => (v === null || v === undefined || v === '' ? '–' : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${plain(x)}`).join(', ') : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? day(v) : String(v))
  return (
    <Page title='Activity log'>
      <List path='/audit' version={version} params={range} search='Person, action or detail' empty='Nothing is recorded yet.' onOpen={setOpen} filters={<DateRange {...range} onChange={(from, to) => setRange({ from, to })} />}
        columns={[{ label: 'What', show: (r) => <>{r.action}<small>{words(r.entity)}</small></> }, { label: 'Who', show: (r) => r.staffName }, { label: 'When', show: (r) => when(r.createdAt) }, { label: 'Details', show: (r) => <span>{plain(r.details).slice(0, 120)}</span> }]} />
      {open && <Dialog title={open.action} onClose={() => setOpen(null)}><Facts rows={[['Who', open.staffName], ['When', when(open.createdAt)], ['On', words(open.entity)], ...Object.entries(open.details).map(([k, v]): [string, string] => [k.replace(/([A-Z])/g, ' $1').toLowerCase(), plain(v)])]} /></Dialog>}
    </Page>
  )
}
