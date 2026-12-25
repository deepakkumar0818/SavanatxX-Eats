'use client'

import { post, useLoad, type Row } from './api'
import { ago, money, time, words } from './format'
import { ask, Badge, Empty, Facts, Loaded, Page, useAct, useMe } from './ui'

const COLUMNS: [string, (o: Row) => boolean][] = [
  ['In the kitchen', (o) => !o.pickedUpAt && !o.deliveredAt && !['Ready to Serve', 'Served'].includes(o.stage)],
  ['Ready to go', (o) => !o.pickedUpAt && !o.deliveredAt && ['Ready to Serve', 'Served'].includes(o.stage)],
  ['On the way', (o) => o.pickedUpAt && !o.deliveredAt], ['Delivered', (o) => o.deliveredAt],
]
export default function Delivery() {
  const loaded = useLoad('/deliveries', 10000)
  const { can } = useMe()
  const { busy, act } = useAct()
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
          <div className='erp-grid'>
            {COLUMNS.map(([title, fits]) => {
              const here = (orders as Row[]).filter(fits)
              return (
                <section key={title} className='erp-card'><h2>{title} ({here.length})</h2>
                  {here.length === 0 && <Empty>None</Empty>}
                  {here.map((o) => {
                    const a = o.deliveryAddress ?? {}
                    const address = [a.street, a.city, a.state, a.zipcode].filter(Boolean).join(', ')
                    return (
                      <article key={o.id} style={{ borderTop: '1px solid #eee4d8', padding: '12px 0', display: 'grid', gap: 8 }}>
                        <div className='erp-row' style={{ justifyContent: 'space-between' }}><b>{o.orderNumber}</b><Badge value={o.channel} /></div>
                        <span>{o.dishes}</span>
                        <Facts rows={[['Customer', o.customerName], ['Phone', o.phone && <a href={`tel:${o.phone}`}>{o.phone}</a>], ['Address', address && <a target='_blank' rel='noreferrer' href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>{address}</a>], ['Note', o.note],
                          ['To collect', o.due > 0 ? <b>{money(o.due)}</b> : 'Already paid'], [o.deliveredAt ? 'Delivered at' : 'Ordered', o.deliveredAt ? time(o.deliveredAt) : `${ago(o.createdAt)} ago`]]} />
                        {can('delivery.manage') && !o.deliveredAt ? (
                          <label className='erp-field'>Rider<select value={o.deliveryStaffId ?? ''} disabled={busy} onChange={(e) => change('/orders/rider', { billId: o.id, employeeId: e.target.value }, 'Saved')}><option value=''>Nobody yet</option>{riders.map((r: Row) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                            {riders.length === 0 && <small>Add employees of the Delivery department under Staff.</small>}</label>
                        ) : o.rider && <span>Rider: {o.rider}</span>}
                        <div className='erp-row'>
                          {!o.deliveredAt && !o.pickedUpAt && <button type='button' className='btn btn-primary small' disabled={busy} onClick={() => change('/orders/delivery', { billId: o.id, step: 'Out for delivery' }, 'On the way')}>Out for delivery</button>}
                          {!o.deliveredAt && o.pickedUpAt && <><button type='button' className='btn btn-primary small' disabled={busy} onClick={() => deliver(o)}>Delivered{o.due > 0 && ', cash'}</button>
                            {o.due > 0 && <button type='button' className='btn btn-secondary small' disabled={busy} onClick={async () => { if (await ask({ title: `${money(o.due)} received by UPI?`, yes: 'Yes, received' })) change('/orders/delivery', { billId: o.id, step: 'Delivered', method: 'upi' }, 'Delivered and paid') }}>Delivered, UPI</button>}</>}
                        </div>
                        {!o.deliveredAt && <small>{words(o.stage)}</small>}
                      </article>
                    )
                  })}
                </section>
              )
            })}
          </div>
        ))}
      </Loaded>
    </Page>
  )
}
