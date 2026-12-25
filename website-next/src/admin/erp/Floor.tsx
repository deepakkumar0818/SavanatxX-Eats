'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { post, useLoad, type Row } from './api'
import { ago, money, words } from './format'
import { ask, Badge, Dialog, Empty, Facts, FormDialog, Loaded, Page, Pick, Tabs, useAct, useMe } from './ui'
import { OrderDialog } from './OrderDialog'
import './pos.css'

const TableCard = ({ t, ...rest }: { t: Row; [k: string]: any }) => (
  <button type='button' {...rest} className={`floor-table ${t.mergedInto ? 'occupied' : t.status}`}>
    <b>{t.tableNumber}</b>
    <span>{t.mergedInto ? `Joined to table ${t.mergedNumber}` : words(t.status)} · {t.capacity} seats</span>
    {t.billId && <span><b style={{ fontSize: 15 }}>{money(t.total)}</b> · {ago(t.occupiedSince)}</span>}
    {t.waiter && <span>{t.waiter}</span>}
    {!t.billId && t.nextBooking && <span>Booked {t.nextBooking.time}, {t.nextBooking.guests} guests</span>}
    {t.calling && <span className='calling'>Calling</span>}
  </button>
)

export default function Floor() {
  const loaded = useLoad('/floor', 8000)
  const { can } = useMe()
  const { busy, act } = useAct()
  const router = useRouter()
  const [view, setView] = useState('list')
  const [f, setF] = useState({ floor: '', status: '', waiter: '' })
  const [chosen, setChosen] = useState('')
  const [form, setForm] = useState<'join' | 'details' | ''>('')
  const [bill, setBill] = useState('')
  const [places, setPlaces] = useState<Record<string, { x: number; y: number }>>({})
  const [moving, setMoving] = useState(false)
  const map = useRef<HTMLDivElement>(null)
  const change = (path: string, body: Row, done = '') => act(async () => { await post(path, body); await loaded.refresh() }, done)

  // A table nobody has placed yet stands at 0, 0 in the database; here it gets a free spot in rows
  const place = (t: Row, i: number) => places[t.id] ?? (t.posX || t.posY ? { x: t.posX, y: t.posY } : { x: (i % 5) * 19 + 1, y: Math.floor(i / 5) * 18 + 2 })
  const drag = (t: Row) => (down: React.PointerEvent) => {
    if (!moving) return
    const box = map.current!.getBoundingClientRect()
    const button = down.currentTarget as HTMLElement
    const grab = button.getBoundingClientRect()
    button.setPointerCapture(down.pointerId)
    button.onpointermove = (e) => setPlaces((all) => ({ ...all, [t.id]: {
      x: Math.round(Math.min(Math.max((e.clientX - (down.clientX - grab.left) - box.left) / box.width * 100, 0), 90)),
      y: Math.round(Math.min(Math.max((e.clientY - (down.clientY - grab.top) - box.top) / box.height * 100, 0), 88)),
    } }))
    button.onpointerup = () => { button.onpointermove = null }
  }

  return (
    <Page title='Tables' actions={<Tabs tabs={[['list', 'List'], ['map', 'Floor plan']]} value={view} onChange={setView} />}>
      <Loaded from={loaded}>
        {({ tables, waiters, me }) => {
          const all = (tables as Row[]).filter((t) => t.isActive)
          const floors = [...new Set(all.map((t) => t.floor))] as string[]
          const shown = all.filter((t) => (!f.floor || t.floor === f.floor) && (!f.status || t.status === f.status) && (!f.waiter || t.waiterId === f.waiter))
          const table = all.find((t) => t.id === chosen)
          const count = (s: string) => all.filter((t) => t.status === s).length
          return (
            <>
              <div className='erp-filters'>
                {floors.length > 1 && <Pick label='Floor' value={f.floor} onChange={(floor) => setF({ ...f, floor })} options={floors} />}
                <Pick label='Status' value={f.status} onChange={(status) => setF({ ...f, status })} options={['available', 'occupied', 'reserved', 'cleaning', 'maintenance'].map((s) => [s, `${words(s)} (${count(s)})`])} />
                {me && <label className='erp-field check'><input type='checkbox' checked={f.waiter === me} onChange={(e) => setF({ ...f, waiter: e.target.checked ? me : '' })} />Only my tables</label>}
                {view === 'map' && can('tables.manage') && (moving ? (
                  <><span>Drag the tables, then save.</span><button type='button' className='btn btn-primary' disabled={busy} onClick={async () => { if (await change('/floor/layout', { tables: all.map((t, i) => ({ id: t.id, ...place(t, i) })) }, 'Floor plan saved')) { setMoving(false); setPlaces({}) } }}>Save</button>
                    <button type='button' className='btn btn-secondary' onClick={() => { setMoving(false); setPlaces({}) }}>Cancel</button></>
                ) : <button type='button' className='btn btn-secondary' onClick={() => setMoving(true)}>Move tables</button>)}
              </div>
              {!all.length ? <Empty>No tables yet. Add them under Manage tables.</Empty> : !shown.length ? <Empty>No table fits these filters.</Empty> : view === 'list' ? (
                floors.filter((x) => shown.some((t) => t.floor === x)).map((x) => (
                  <section key={x}><h2 style={{ marginBottom: 10 }}>{x}</h2><div className='floor-tables'>{shown.filter((t) => t.floor === x).map((t) => <TableCard key={t.id} t={t} onClick={() => setChosen(t.id)} />)}</div></section>
                ))
              ) : (
                <div className='floor-scroll'><div ref={map} className={`floor-map ${moving ? 'moving' : ''}`}>
                  {shown.map((t) => { const p = place(t, all.indexOf(t)); return <TableCard key={t.id} t={t} style={{ left: `${p.x}%`, top: `${p.y}%` }} onPointerDown={drag(t)} onClick={() => !moving && setChosen(t.id)} /> })}
                </div></div>
              )}
              {table && (
                <Dialog title={`Table ${table.tableNumber}`} onClose={() => setChosen('')}>
                  <Facts rows={[['Status', <Badge key='s' value={table.status} />], ['Name', table.tableName], ['Seats', table.capacity], ['Floor', [table.floor, table.section].filter(Boolean).join(', ')], ['Bill', table.billId && `${table.orderNumber}: ${money(table.total)}`], ['Guests', table.guests],
                    ['Here for', table.billId && ago(table.occupiedSince)], ['Next booking', table.nextBooking && `${table.nextBooking.time}, ${table.nextBooking.name}`]]} />
                  {can('tables.service') && (
                    <label className='erp-field' style={{ marginTop: 14 }}>Waiter<select value={table.waiterId ?? ''} disabled={busy} onChange={(e) => change('/floor/waiter', { tableId: table.id, waiterId: e.target.value })}><option value=''>Nobody</option>{waiters.map((w: Row) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
                  )}
                  <div className='od-buttons' style={{ marginTop: 16 }}>
                    {!table.mergedInto && table.status !== 'maintenance' && can('orders.create') && <button type='button' className='btn btn-primary' onClick={() => router.push(`/admin/pos?table=${table.id}`)}>{table.billId ? 'Add dishes' : 'Take an order'}</button>}
                    {table.billId && can('orders.view') && <button type='button' className='btn btn-secondary' onClick={() => setBill(table.billId)}>Open the bill</button>}
                    {can('tables.service') && !table.billId && !table.mergedInto && ['available', 'reserved', 'cleaning', 'maintenance'].filter((s) => s !== table.status).map((s) => (
                      <button type='button' key={s} className='btn btn-secondary' disabled={busy} onClick={() => change('/floor/status', { tableId: table.id, status: s })}>{s === 'available' ? 'Free and clean' : words(s)}</button>
                    ))}
                    {can('orders.edit') && !table.mergedInto && <button type='button' className='btn btn-secondary' onClick={() => setForm('join')}>Join to another table</button>}
                    {can('orders.edit') && table.mergedInto && <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'Separate this table?', text: 'Its dishes stay on the shared bill.', yes: 'Separate' })) change('/floor/separate', { tableId: table.id }) }}>Separate</button>}
                    {can('tables.manage') && <button type='button' className='btn btn-secondary' onClick={() => setForm('details')}>Floor and section</button>}
                  </div>
                </Dialog>
              )}
              {table && form === 'join' && <FormDialog title={`Join table ${table.tableNumber}`} save='Join' onClose={() => setForm('')} onSave={async (v) => { await post('/floor/join', { tableId: table.id, intoId: v.intoId }); await loaded.refresh() }}
                fields={[{ name: 'intoId', label: 'To table', type: 'select', required: true, hint: 'Both share one bill, under the number of this table.', options: all.filter((t) => t.id !== table.id && !t.mergedInto && t.status !== 'maintenance').map((t) => [t.id, `${t.tableNumber}${t.billId ? ` · ${money(t.total)}` : ''}`]) }]} />}
              {table && form === 'details' && <FormDialog title={`Table ${table.tableNumber}`} value={table} onClose={() => setForm('')} onSave={async (v) => { await post('/floor/details', { id: table.id, floor: v.floor, section: v.section, tableType: v.tableType }); await loaded.refresh() }}
                fields={[{ name: 'floor', label: 'Floor', required: true }, { name: 'section', label: 'Section' }, { name: 'tableType', label: 'Kind of table', placeholder: 'Booth, high table …' }]} />}
            </>
          )
        }}
      </Loaded>
      {bill && <OrderDialog billId={bill} onClose={() => { setBill(''); loaded.refresh() }} />}
    </Page>
  )
}
