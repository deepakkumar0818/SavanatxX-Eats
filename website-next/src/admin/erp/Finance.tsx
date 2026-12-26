'use client'

import { useState } from 'react'
import Link from 'next/link'
import axios from 'axios'
import { API_URL } from '../config'
import { download, post, query, useLoad, type Row } from './api'
import { addDays, ago, amountOf, day, money, num, time, today, when, words } from './format'
import { Badge, Bars, Columns, DateRange, Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Pick, Stat, Table, Tabs, useAct, useMe, useVersion } from './ui'
import { OrderDialog } from './OrderDialog'

const CATEGORIES = ['Rent', 'Electricity', 'Water', 'Internet', 'Salaries', 'Maintenance', 'Transportation', 'Marketing', 'Cleaning', 'Other']
const RANGES: [string, string, () => [string, string]][] = [
  ['today', 'Today', () => [today(), today()]], ['yesterday', 'Yesterday', () => [addDays(today(), -1), addDays(today(), -1)]], ['week', 'Last 7 days', () => [addDays(today(), -6), today()]], ['month', 'This month', () => [`${today().slice(0, 8)}01`, today()]], ['last30', 'Last 30 days', () => [addDays(today(), -29), today()]],
  ['year', 'This year', () => [`${today().slice(0, 4)}-01-01`, today()]], ['own', 'Other days', () => [today(), today()]],
]
function useRange(first: string) {
  const [kind, setKind] = useState(first)
  const [[from, to], setDays] = useState(() => RANGES.find(([k]) => k === first)![2]())
  const control = (
    <div className='erp-row'><Tabs tabs={RANGES.map(([k, label]) => [k, label])} value={kind} onChange={(k) => { setKind(k); if (k !== 'own') setDays(RANGES.find((r) => r[0] === k)![2]()) }} />{kind === 'own' && <DateRange from={from} to={to} onChange={(a, b) => setDays([a, b])} />}</div>
  )
  return { from, to, ready: Boolean(from && to), control }
}

// ---------------------------------------------------------------- expenses

export function Expenses() {
  const { can } = useMe()
  const [f, setF] = useState({ status: '', category: '' })
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<Row | null>(null)
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const decide = async (approve: boolean) => { if (await act(() => post('/expenses/decide', { id: open!.id, approve }), 'Saved')) { setOpen(null); changed() } }
  const attach = (file: File | undefined) => file && act(async () => {
    const body = new FormData()
    body.append('id', open!.id); body.append('image', file)
    const { data } = await axios.post(`${API_URL}/api/erp/expenses/attachment`, body)
    if (!data.success) throw new Error(data.message)
    setOpen(null); changed()
  }, 'Photo saved')
  return (
    <Page title='Expenses' actions={can('expenses.manage') && <button type='button' className='btn btn-primary' onClick={() => setForm({ spentOn: today(), repeats: 'no' })}>Add an expense</button>}>
      <List path='/expenses' version={version} params={f} search='Vendor or note' empty='No expenses yet.' onOpen={setOpen} filters={<><Pick label='Status' value={f.status} onChange={(status) => setF({ ...f, status })} options={['pending', 'approved', 'rejected']} /><Pick label='Category' value={f.category} onChange={(category) => setF({ ...f, category })} options={CATEGORIES} /></>}
        columns={[{ label: 'Expense', show: (r) => <>{r.category}<small>{[r.vendor, r.note].filter(Boolean).join(': ')}</small></> }, { label: 'Day', show: (r) => day(r.spentOn) }, { label: 'Paid by', show: (r) => words(r.method) }, { label: 'Status', show: (r) => <Badge value={r.status} /> }, { label: 'Amount', right: true, show: (r) => money(r.amount) }]} />
      {open && (
        <Dialog title={`${open.category}: ${money(open.amount)}`} onClose={() => setOpen(null)}>
          <Facts rows={[['Status', <Badge key='s' value={open.status} />], ['Day', day(open.spentOn)], ['Paid by', words(open.method)], ['Vendor', open.vendor], ['Note', open.note], ['Repeats', open.repeats !== 'no' && words(open.repeats)], ['Added by', open.by ?? 'Automatic'], ['Decided by', open.decidedName], ['Bill', open.attachment && <a href={open.attachment} target='_blank' rel='noreferrer'>Open the photo</a>]]} />
          {can('expenses.manage') && <label className='erp-field' style={{ marginTop: 14 }}>{open.attachment ? 'Replace the photo of the bill' : 'Add a photo of the bill'}<input type='file' accept='image/jpeg,image/png,image/webp' disabled={busy} onChange={(e) => attach(e.target.files?.[0])} /></label>}
          {open.status === 'pending' && <footer>{can('expenses.manage') && <button type='button' className='btn btn-secondary' onClick={() => { setForm(open); setOpen(null) }}>Edit</button>}{can('expenses.approve') && <><button type='button' className='btn btn-secondary' disabled={busy} onClick={() => decide(false)}>Reject</button><button type='button' className='btn btn-primary' disabled={busy} onClick={() => decide(true)}>Approve</button></>}</footer>}
        </Dialog>
      )}
      {form && <FormDialog title={form.id ? 'Edit expense' : 'Add an expense'} value={form} onClose={() => setForm(null)} onSave={async (v) => { await post('/expenses', v); changed() }} fields={[{ name: 'category', label: 'Category', type: 'select', required: true, options: CATEGORIES }, { name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'spentOn', label: 'Day', type: 'date', required: true, max: today() }, { name: 'method', label: 'Paid by', type: 'select', required: true, options: [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']] }, { name: 'vendor', label: 'Paid to' }, { name: 'repeats', label: 'Repeats', type: 'select', options: [['no', 'No'], ['weekly', 'Every week'], ['monthly', 'Every month']] }, { name: 'note', label: 'Note', wide: true }]} />}
    </Page>
  )
}

// ---------------------------------------------------------------- reports

const TITLES: Record<string, string> = { daily: 'By day', weekly: 'By week', monthly: 'By month', yearly: 'By year', hourly: 'By hour', type: 'By order type', channel: 'By channel', category: 'By category', items: 'Dishes and margin', leastSelling: 'Least selling', categoryProfit: 'Profit by category', profit: 'Profit and loss', gst: 'GST summary', payments: 'Payments by method', reconciliation: 'Payment check', invoices: 'Invoices for Tally', expenses: 'Expenses', stock: 'Stock value', consumption: 'Ingredients used', wastage: 'Wastage', purchases: 'Purchases', kitchen: 'Kitchen speed', tables: 'Tables', reservations: 'Reservations', delivery: 'Deliveries', staff: 'By waiter', cancellations: 'Cancelled dishes', satisfaction: 'Ratings' }
export function Reports() {
  const { me, branches } = useMe()
  const range = useRange('month')
  const [name, setName] = useState('daily')
  const list = useLoad<{ reports: Row[] }>('/reports')
  const path = `/reports/run${query({ name, from: range.from, to: range.to })}`
  const loaded = useLoad(range.ready && name !== 'branches' ? path : '')
  const compare = useLoad(range.ready && name === 'branches' ? `/reports/branches${query({ from: range.from, to: range.to })}` : '')
  const { busy, act } = useAct()
  const cell = (v: any, isMoney?: boolean) => (v === null || v === undefined || v === '' ? '–' : isMoney ? money(v) : typeof v === 'number' ? num(v) : v)
  return (
    <Page title='Reports' actions={name !== 'branches' && <><button type='button' className='btn btn-secondary' disabled={busy || !range.ready} onClick={() => act(() => download(`${path}&format=xlsx`))}>Excel</button><button type='button' className='btn btn-secondary' disabled={busy || !range.ready} onClick={() => act(() => download(`${path}&format=pdf`))}>PDF</button></>}>
      {range.control}
      <Loaded from={list}>{({ reports }) => <select aria-label='Report' style={{ maxWidth: 360, width: '100%' }} value={name} onChange={(e) => setName(e.target.value)}>{[...new Set(reports.map((r) => r.group))].map((g) => <optgroup key={g} label={g}>{reports.filter((r) => r.group === g).map((r) => <option key={r.key} value={r.key}>{TITLES[r.key] ?? r.key}</option>)}</optgroup>)}{me.allBranches && branches.length > 1 && <optgroup label='Branches'><option value='branches'>Compare branches</option></optgroup>}</select>}</Loaded>
      <section className='erp-card'>
        {name === 'branches' ? <Loaded from={compare}>{({ rows }) => <Table rows={rows} columns={[{ label: 'Branch', show: (r) => <b>{r.name}</b> }, { label: 'Orders', right: true, show: (r) => r.orders }, { label: 'Net sales', right: true, show: (r) => money(r.net) }, { label: 'Food cost', right: true, show: (r) => money(r.cogs) }, { label: 'Expenses', right: true, show: (r) => money(r.expenses) }, { label: 'Net profit', right: true, show: (r) => money(r.netProfit) }]} />}</Loaded> : (
          <Loaded from={loaded}>{({ report }) => <><h2>{report.title}</h2>{report.rows.length ? <Table keyOf={(_r, i) => String(i)} rows={report.rows} columns={report.columns.map((c: Row) => ({ label: c.label || ' ', right: Boolean(c.money) || typeof report.rows[0][c.key] === 'number', show: (r: Row) => cell(r[c.key], c.money) }))} /> : <Empty>Nothing in this period.</Empty>}{report.note && <p style={{ marginTop: 12 }}><small>{report.note}</small></p>}</>}</Loaded>
        )}
      </section>
    </Page>
  )
}

// ---------------------------------------------------------------- dashboard

export function Dashboard() {
  const range = useRange('today')
  const { can } = useMe()
  const [bill, setBill] = useState('')
  const loaded = useLoad(range.ready ? `/dashboard${query({ from: range.from, to: range.to })}` : '', 30000)
  const floor = useLoad(can('tables.view') ? '/floor' : '', 30000)
  const tables = ((floor.data?.tables ?? []) as Row[]).filter((t) => t.isActive)
  const amount = (n: number) => money(Math.round(n))
  return (
    <Page title='Dashboard' actions={can('orders.create') && <Link className='btn btn-primary' href='/admin/pos'>New order</Link>}>
      {range.control}
      <Loaded from={loaded}>
        {(d) => {
          const t = d.totals
          return (
            <>
              <div className='erp-stats swipe'>
                <Stat label='Sales' value={money(t.total)} note={`${t.orders} paid order${t.orders === 1 ? '' : 's'}`} /><Stat label='Delivery sales' value={money(d.types.find((x: Row) => x.label === 'Delivery')?.total ?? 0)} /><Stat label='Average order' value={money(t.average)} />
                {d.seesMoney && <><Stat label='Discounts' value={money(t.discount)} /><Stat label='Refunds' value={money(t.refunds)} /><Stat label='GST collected' value={money(t.tax)} /><Stat label='Net revenue' value={money(t.net)} note='Without GST' />
                  <Stat label='Food cost' value={money(t.cogs)} note={t.costKnown < 100 ? `Known for ${t.costKnown}% of dishes` : undefined} /><Stat label='Gross profit' value={money(t.grossProfit)} /><Stat label='Expenses' value={money(t.expenses)} /><Stat label='Net profit' value={money(t.netProfit)} /></>}
              </div>
              <h2>Right now</h2>
              <div className='erp-stats'><Stat label='Tables occupied' value={d.now.activeTables} note={`${d.now.reservedTables} reserved, ${d.now.cleaningTables} to clean`} /><Stat label='Tables free' value={d.now.freeTables} /><Stat label='Open orders' value={d.now.openOrders} /><Stat label='In the kitchen' value={d.now.kitchen} note={d.now.late ? `${d.now.late} late` : 'None late'} /><Stat label='Low stock' value={d.now.lowStock} note='ingredients' /><Stat label='Dishes off the menu' value={d.now.hiddenDishes} /><Stat label='At work' value={d.working.length} note='checked in' /><Stat label='Customers' value={num(d.now.customers)} /></div>
              {tables.length > 0 && (
                <section className='erp-card'><h2>Live tables</h2>
                  <div className='mini-tables'>{tables.map((x) => <Link key={x.id} href='/admin/floor' className={x.billId || x.mergedInto ? 'occupied' : x.status}><b>{x.tableNumber}</b>{x.billId ? `${money(x.total)} · ${ago(x.occupiedSince)}` : x.mergedInto ? `With ${x.mergedNumber}` : words(x.status)}</Link>)}</div>
                </section>
              )}
              <div className='erp-grid'>
                <section className='erp-card'><h2>Sales</h2><Columns title='Sales' rows={d.sales} value='total' show={amount} /></section>
                {d.seesMoney && d.cost.length > 1 && <section className='erp-card'><h2>Food cost</h2><Columns title='Food cost' rows={d.cost} value='cost' show={amount} /></section>}
                <section className='erp-card'><h2>By order type</h2><Bars rows={d.types} value='total' show={money} /></section>
                <section className='erp-card'><h2>How guests paid</h2><Bars rows={d.methods} value='received' show={money} /></section>
                <section className='erp-card'><h2>Best categories</h2><Bars rows={d.categories.slice(0, 8)} value='net' show={money} /></section>
                <section className='erp-card'><h2>Best selling dishes</h2><Bars rows={d.best} value='quantity' show={num} /></section>
                <section className='erp-card'><h2>Least selling dishes</h2><Bars rows={d.least} value='quantity' show={num} empty='No dishes yet.' /></section>
                <section className='erp-card'><h2>Open orders</h2>{d.live.length ? <Table rows={d.live} onOpen={can('orders.view') ? (r) => setBill(r.id) : undefined} columns={[{ label: 'Order', show: (r) => <>{r.orderNumber}<small>{r.tableNumber ? `Table ${r.tableNumber}` : words(r.orderType)}</small></> }, { label: 'Since', show: (r) => ago(r.createdAt) }, { label: 'Status', show: (r) => <Badge value={r.stage} /> }, { label: 'Total', right: true, show: (r) => money(r.total) }]} /> : <Empty>No open orders.</Empty>}</section>
                <section className='erp-card'><h2>Latest payments</h2>{d.payments.length ? <Table rows={d.payments} onOpen={can('orders.view') ? (r) => setBill(r.billId) : undefined} columns={[{ label: 'Order', show: (r) => r.orderNumber }, { label: 'When', show: (r) => when(r.paidAt) }, { label: 'By', show: (r) => words(r.method) }, { label: 'Amount', right: true, show: (r) => money(r.amount) }]} /> : <Empty>No payments yet.</Empty>}</section>
                <section className='erp-card'><h2>Next bookings</h2>{d.bookings.length ? <Table rows={d.bookings} columns={[{ label: 'Guest', show: (r) => <b>{r.name}</b> }, { label: 'When', show: (r) => when(r.startsAt) }, { label: 'Guests', right: true, show: (r) => r.guests }, { label: 'Status', show: (r) => <Badge value={r.status} /> }]} /> : <Empty>No bookings ahead.</Empty>}</section>
                <section className='erp-card'><h2>Low stock</h2>{d.low.length ? <Table rows={d.low} columns={[{ label: 'Ingredient', show: (r) => <b>{r.name}</b> }, { label: 'Left', right: true, show: (r) => amountOf(r.currentStock, r.unit) }]} /> : <Empty>Nothing is running low.</Empty>}</section>
                <section className='erp-card'><h2>Dishes off the menu</h2>{d.hidden.length ? <Table rows={d.hidden} columns={[{ label: 'Dish', show: (r) => <b>{r.name}</b> }, { label: 'Status', right: true, show: (r) => <Badge value={r.status} /> }]} /> : <Empty>Every dish is available.</Empty>}{can('menu.manage') && <Link className='erp-link' href='/admin/list'>Open the menu</Link>}</section>
                <section className='erp-card'><h2>At work now</h2>{d.working.length ? <Table rows={d.working} columns={[{ label: 'Name', show: (r) => <b>{r.name}</b> }, { label: 'Department', show: (r) => r.department }, { label: 'Since', show: (r) => time(r.checkIn) }]} /> : <Empty>Nobody has checked in.</Empty>}</section>
                <section className='erp-card'><h2>Latest feedback</h2>{d.feedback.length ? d.feedback.map((x: Row) => <p key={x.id} style={{ padding: '6px 0' }}><span aria-label={`${x.rating} of 5 stars`}>{'★'.repeat(x.rating)}{'☆'.repeat(5 - x.rating)}</span> {x.comment || 'No comment'}<small>{x.customerName} {when(x.createdAt)}</small></p>) : <Empty>No feedback yet.</Empty>}</section>
                {d.activity.length > 0 && <section className='erp-card'><h2>What staff did</h2>{d.activity.map((x: Row) => <p key={x.id} style={{ padding: '5px 0' }}><b>{x.staffName}</b>: {x.action}<small>{when(x.createdAt)}</small></p>)}</section>}
              </div>
            </>
          )
        }}
      </Loaded>
      {bill && <OrderDialog billId={bill} onClose={() => { setBill(''); loaded.refresh() }} />}
    </Page>
  )
}
