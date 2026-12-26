'use client'

import { useEffect, useState } from 'react'
import { TIME_SLOTS } from '../../utils/timeSlots'
import { get, post, useLoad, type Row } from './api'
import { day, money, today, words } from './format'
import { ask, Badge, Counters, DateRange, Dialog, Facts, FormDialog, List, Page, Pick, Tabs, useAct, useMe, useVersion } from './ui'
import { OrderDialog } from './OrderDialog'
import './pos.css'

const STATUSES = ['Pending', 'Confirmed', 'Seated', 'Completed', 'Cancelled', 'No Show']

function Month({ chosen, onChoose, version }: { chosen: string; onChoose: (d: string) => void; version: number }) {
  const [month, setMonth] = useState(chosen.slice(0, 7))
  const { data, refresh } = useLoad(`/reservations/month?month=${month}`)
  useEffect(() => { if (version) refresh() }, [version, refresh])
  const [y, m] = month.split('-').map(Number)
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const go = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7))
  return (
    <section className='erp-card'>
      <div className='erp-row' style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <button type='button' className='btn btn-secondary small' onClick={() => go(-1)}>Previous</button>
        <b>{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button type='button' className='btn btn-secondary small' onClick={() => go(1)}>Next</button>
      </div>
      <div className='cal'>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <i key={i} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`
          const busy = data?.days.find((x: Row) => x.day === d)
          return <button type='button' key={d} className={d === today() ? 'now' : ''} aria-pressed={d === chosen} aria-label={`${day(d)}, ${busy?.bookings ?? 0} bookings`} onClick={() => onChoose(d)}>{i + 1}{busy && <small style={{ display: 'block' }}>{busy.bookings} · {busy.guests} 👤</small>}</button>
        })}
      </div>
    </section>
  )
}

/** Free tables for the chosen day, time and number of guests. */
function TablePick({ v, set }: { v: Row; set: (v: Row) => void }) {
  const ready = v.date && v.time && Number(v.guests) > 0
  const { data, error } = useLoad(ready ? `/reservations/tables?date=${v.date}&time=${encodeURIComponent(v.time)}&guests=${v.guests}&except=${v.id ?? ''}&durationMins=${v.durationMins ?? ''}` : '')
  return (
    <label className='erp-field wide' style={{ marginTop: 14 }}>Table
      <select value={v.tableId ?? ''} onChange={(e) => set({ ...v, tableId: e.target.value })}><option value=''>Choose later</option>
        {v.tableId && !data?.tables.some((t: Row) => t.id === v.tableId) && <option value={v.tableId}>Table {v.tableNumber}</option>}
        {data?.tables.map((t: Row) => <option key={t.id} value={t.id}>{t.tableNumber} · {t.tableName} · {t.capacity} seats</option>)}</select>
      <small>{error || (!ready ? 'Choose the day, time and guests first.' : data && !data.tables.length ? 'No table is free then.' : 'Only tables that are free at that time.')}</small>
    </label>
  )
}

export default function Reservations({ find = '' }: { find?: string }) {
  const { can } = useMe()
  const { busy, act } = useAct()
  const [tab, setTab] = useState(find ? 'all' : 'day')
  const [date, setDate] = useState(today())
  const [status, setStatus] = useState('')
  const [days, setDays] = useState({ from: '', to: '' })
  const counts = useLoad('/reservations/counts', 30000)
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<Row | null>(null)
  const [bill, setBill] = useState('')
  const { version, changed } = useVersion()
  const { refresh: recount } = counts
  useEffect(() => { if (version) recount() }, [version, recount])
  const n = counts.data
  // "today" is a day, the others are states of a booking
  const isToday = days.from === today() && days.to === today()
  const show = (key: string) => { setTab('all'); setStatus(key === 'today' ? '' : key); setDays(key === 'today' ? { from: today(), to: today() } : { from: '', to: '' }) }
  const manage = can('reservations.manage')
  const change = async (path: string, body: Row, done: string) => { if (await act(async () => { const r = await post(path, body); if (r.billId) setBill(r.billId) }, done)) { setOpen(null); changed() } }
  useEffect(() => { if (find) get(`/reservations?id=${find}`).then(({ rows }) => rows[0] && setOpen(rows[0]), () => {}) }, [find])

  return (
    <Page title='Reservations' actions={manage && <button type='button' className='btn btn-primary' onClick={() => setForm({ date, guests: 2, source: 'phone' })}>New booking</button>}>
      <Counters value={tab === 'all' ? (isToday && !status ? 'today' : !days.from && !days.to ? status : '-') : '-'} onChange={show} items={[
        ['', 'All bookings', n?.total], ['today', 'Today', n?.today, 'busy'], ['Pending', 'Pending', n?.pending, 'warn'], ['Confirmed', 'Confirmed', n?.confirmed, 'good'], ['Completed', 'Completed', n?.completed, 'info'], ['Cancelled', 'Cancelled', n?.cancelled, 'bad'],
      ]} />
      <Tabs tabs={[['day', 'Calendar'], ['all', 'All bookings']]} value={tab} onChange={setTab} />
      {tab === 'day' && <Month chosen={date} onChoose={setDate} version={version} />}
      {tab === 'day' && <h2>{day(date)}</h2>}
      <List path='/reservations' version={version} everyMs={30000} search='Name, phone or email' empty={tab === 'day' ? 'No bookings on this day.' : 'No bookings yet.'} onOpen={setOpen}
        params={{ status, ...(tab === 'day' ? { from: date, to: date } : days) }} filters={<><Pick label='Status' value={status} onChange={setStatus} options={STATUSES} />{tab === 'all' && <DateRange from={days.from} to={days.to} onChange={(from, to) => setDays({ from, to })} />}</>}
        columns={[
          { label: 'Guest', show: (r) => <>{r.name}<small>{r.phone}</small></> }, { label: 'When', show: (r) => <span>{r.time}<small>{day(r.startsAt ?? r.date)}</small></span> },
          { label: 'Guests', show: (r) => r.guests }, { label: 'Table', show: (r) => r.tableNumber || 'Not chosen' }, { label: 'Status', show: (r) => <Badge value={r.status} /> },
          { label: 'Paid before', right: true, show: (r) => money((r.preOrderPayment ? r.preOrderTotal : 0) + r.advancePaid) },
        ]} />
      {open && (
        <Dialog title={`${open.name}, ${open.time}`} onClose={() => setOpen(null)}>
          <Facts rows={[['Status', <Badge key='s' value={open.status} />], ['Day', day(open.startsAt ?? open.date)], ['Guests', open.guests], ['Table', open.tableNumber || 'Not chosen'], ['Phone', <a key='p' href={`tel:${open.phone}`}>{open.phone}</a>], ['Email', open.email], ['Occasion', open.occasion], ['Wishes', open.specialRequests],
            ['Booked by', words(open.source)], ['Advance', open.advancePaid > 0 && `${money(open.advancePaid)} ${words(open.advanceMethod)}`]]} />
          {open.preOrderedItems?.length > 0 && <><h3>Ordered in advance</h3><p>{open.preOrderedItems.map((i: Row) => `${i.quantity} × ${i.name}`).join(', ')}: {money(open.preOrderTotal)}, {open.preOrderPayment ? 'paid online' : 'not paid'}</p></>}
          <footer>
            {manage && ['Pending', 'Confirmed'].includes(open.status) && <>
              <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'Cancel this booking?', text: open.advancePaid + (open.preOrderPayment ? open.preOrderTotal : 0) > 0 ? 'Something is already paid. Remember to give it back.' : undefined, yes: 'Cancel the booking', danger: true })) change('/reservations/status', { id: open.id, status: 'Cancelled' }, 'Booking cancelled') }}>Cancel booking</button>
              <button type='button' className='btn btn-secondary' disabled={busy} onClick={() => change('/reservations/status', { id: open.id, status: 'No Show' }, 'Saved')}>Did not come</button>
              <button type='button' className='btn btn-secondary' onClick={() => { setForm({ ...open, date: (open.startsAt ? new Date(Date.parse(open.startsAt) + 330 * 60000).toISOString() : open.date).slice(0, 10), guests: parseInt(open.guests) }); setOpen(null) }}>Change</button></>}
            {manage && open.status === 'Pending' && <button type='button' className='btn btn-primary' disabled={busy} onClick={() => change('/reservations/status', { id: open.id, status: 'Confirmed' }, 'Booking confirmed')}>Confirm</button>}
            {manage && open.status === 'Confirmed' && <button type='button' className='btn btn-primary' disabled={busy || !open.tableId} title={open.tableId ? '' : 'Choose a table first'} onClick={() => change('/reservations/seat', { id: open.id }, 'Guests are seated')}>Guests are here</button>}
            {manage && open.status === 'Seated' && <button type='button' className='btn btn-primary' disabled={busy} onClick={() => change('/reservations/status', { id: open.id, status: 'Completed' }, 'Saved')}>Visit is over</button>}
            {open.billId && can('orders.view') && <button type='button' className='btn btn-secondary' onClick={() => { setBill(open.billId); setOpen(null) }}>Open the bill</button>}
          </footer>
        </Dialog>
      )}
      {form && (
        <FormDialog title={form.id ? 'Change booking' : 'New booking'} value={form} onClose={() => setForm(null)}
          onSave={async (v) => { await post('/reservations', { ...v, source: ['phone', 'walk_in', 'website'].includes(v.source) ? v.source : 'phone', email: v.email ?? '' }); setDate(v.date); changed() }}
          fields={[{ name: 'name', label: 'Name', required: true }, { name: 'phone', label: 'Phone', type: 'tel', required: true }, { name: 'date', label: 'Day', type: 'date', required: true, min: form.id ? undefined : today() }, { name: 'time', label: 'Time', type: 'select', required: true, options: [...new Set([...TIME_SLOTS, ...(form.time ? [form.time] : [])])] as string[] },
            { name: 'guests', label: 'Guests', type: 'number', required: true, min: 1, max: 100, step: '1' }, ...(form.id ? [] : [{ name: 'source', label: 'Booked by', type: 'select' as const, options: [['phone', 'Phone'], ['walk_in', 'Walk-in']] as [string, string][] }]),
            { name: 'occasion', label: 'Occasion' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'advancePaid', label: 'Advance paid', type: 'number', min: 0, start: 0 }, { name: 'advanceMethod', label: 'Advance paid by', type: 'select', options: [['', 'No advance'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']] }, { name: 'specialRequests', label: 'Wishes', type: 'area' }]}>
          {(v, set) => <TablePick v={v} set={set} />}
        </FormDialog>
      )}
      {bill && <OrderDialog billId={bill} onClose={() => { setBill(''); changed() }} />}
    </Page>
  )
}
