'use client'

import { useState, type ReactNode } from 'react'
import { post, useLoad, type Row } from './api'
import { ago, money, time, words } from './format'
import { ask, Badge, Counters, Empty, Facts, Loaded, Page, useAct, useMe } from './ui'

const ready = (o: Row) => ['Ready to Serve', 'Served'].includes(o.stage)
const COLUMNS: [key: string, title: string, tone: string, fits: (o: Row) => boolean][] = [
  ['kitchen', 'In the kitchen', 'busy', (o) => o.stage !== 'Cancelled' && !o.pickedUpAt && !o.deliveredAt && !ready(o)],
  ['ready', 'Ready to go', 'warn', (o) => o.stage !== 'Cancelled' && !o.pickedUpAt && !o.deliveredAt && ready(o)],
  ['way', 'On the way', 'info', (o) => o.stage !== 'Cancelled' && o.pickedUpAt && !o.deliveredAt],
  ['done', 'Delivered', 'good', (o) => o.stage !== 'Cancelled' && o.deliveredAt], ['cancelled', 'Cancelled', 'bad', (o) => o.stage === 'Cancelled'],
]
/** One order of the deliveries page. On a phone the phone number and the rest open with a tap. */
function Card({ o, children }: { o: Row; children?: ReactNode }) {
  const [wide] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const a = o.deliveryAddress ?? {}
  const address = [a.street, a.city, a.state, a.zipcode].filter(Boolean).join(', ')
  const cancelled = o.stage === 'Cancelled'
  return (
    <article className='dl'>
      <div className='dl-top'><b>{o.orderNumber}</b><Badge value={cancelled ? 'Cancelled' : o.due > 0 ? 'unpaid' : 'paid'} /></div>
      <div className='dl-top'><span>{o.customerName || 'Guest'}</span><b>{money(o.total)}</b></div>
      <span>{o.dishes}</span>
      {address && <a className='erp-link' target='_blank' rel='noreferrer' href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>{address}</a>}
      <details open={wide}><summary>Phone and details</summary>
        <Facts rows={[['Phone', o.phone && <a href={`tel:${o.phone}`}>{o.phone}</a>], ['Note', o.note], ['Ordered through', words(o.channel)],
          ['To collect', !cancelled && (o.due > 0 ? <b>{money(o.due)}</b> : 'Already paid')], [o.deliveredAt ? 'Delivered at' : 'Ordered', o.deliveredAt ? time(o.deliveredAt) : `${ago(o.createdAt)} ago`]]} />
      </details>
      {children}
    </article>
  )
}
export default function Delivery() {
  const loaded = useLoad('/deliveries', 10000)
  const { can } = useMe()
  const { busy, act } = useAct()
  const [tab, setTab] = useState('') // phones show one state at a time, a big screen shows all next to each other
  const change = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await loaded.refresh() }, done)
  const deliver = async (o: Row) => {
    if (o.due <= 0) { if (await ask({ title: `${o.orderNumber} delivered?`, yes: 'Delivered' })) change('/orders/delivery', { billId: o.id, step: 'Delivered' }, 'Delivered'); return }
    const cash = await ask({ title: `Collect ${money(o.due)}`, text: 'Did the customer pay in cash? Press Go back if they paid by UPI and use the other button.', yes: `Got ${money(o.due)} in cash` })
    if (cash) change('/orders/delivery', { billId: o.id, step: 'Delivered', method: 'cash' }, 'Delivered and paid')
  }
  return (
    <Page title='Deliveries'>
      <Loaded from={loaded}>
        {({ orders, riders }) => (orders.length === 0 ? <Empty>No deliveries right now.</Empty> : (
          <>
            <div className='only-mobile'><Counters value={tab} onChange={setTab} items={[['', 'All', orders.length], ...COLUMNS.map(([key, title, tone, fits]) => [key, title, (orders as Row[]).filter(fits).length, tone] as [string, string, number, string])]} /></div>
            <div className='erp-grid'>
              {COLUMNS.map(([key, title, , fits]) => {
                const here = (orders as Row[]).filter(fits)
                if (key === 'cancelled' && !here.length && tab !== key) return null
                return (
                  <section key={key} className='erp-card dl-column' data-off={(tab ? tab !== key : !here.length) || undefined}><h2>{title} ({here.length})</h2>
                    {here.length === 0 && <Empty>None</Empty>}
                    {here.map((o) => (
                      <Card key={o.id} o={o}>
                        {key === 'cancelled' ? null : can('delivery.manage') && !o.deliveredAt ? (
                          <label className='erp-field'>Rider<select value={o.deliveryStaffId ?? ''} disabled={busy} onChange={(e) => change('/orders/rider', { billId: o.id, employeeId: e.target.value }, 'Saved')}><option value=''>Nobody yet</option>{riders.map((r: Row) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                            {riders.length === 0 && <small>Add employees of the Delivery department under Staff.</small>}</label>
                        ) : o.rider && <span>Rider: {o.rider}</span>}
                        {['kitchen', 'ready', 'way'].includes(key) && <div className='erp-row'>
                          {!o.pickedUpAt && <button type='button' className='btn btn-primary small' disabled={busy} onClick={() => change('/orders/delivery', { billId: o.id, step: 'Out for delivery' }, 'On the way')}>Out for delivery</button>}
                          {o.pickedUpAt && <><button type='button' className='btn btn-primary small' disabled={busy} onClick={() => deliver(o)}>Delivered{o.due > 0 && ', cash'}</button>
                            {o.due > 0 && <button type='button' className='btn btn-secondary small' disabled={busy} onClick={async () => { if (await ask({ title: `${money(o.due)} received by UPI?`, yes: 'Yes, received' })) change('/orders/delivery', { billId: o.id, step: 'Delivered', method: 'upi' }, 'Delivered and paid') }}>Delivered, UPI</button>}</>}
                        </div>}
                        {!o.deliveredAt && key !== 'cancelled' && <small>{words(o.stage)}</small>}
                      </Card>
                    ))}
                  </section>
                )
              })}
            </div>
            <small>Delivered orders stay here for 12 hours and cancelled ones for a day. Older ones are under Orders.</small>
          </>
        ))}
      </Loaded>
    </Page>
  )
}
