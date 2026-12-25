'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { money, today, when, words } from './format'
import { Badge, DateRange, List, Page, Pick, Tabs, useMe, useVersion } from './ui'
import { OrderDialog } from './OrderDialog'
import { markOrdersSeen } from '../seenOrders'

export default function Orders({ find = '' }: { find?: string }) {
  const { can } = useMe()
  const [open, setOpen] = useState(find)
  const [tab, setTab] = useState('open')
  const [f, setF] = useState({ type: '', channel: '', stage: '', from: today(), to: today() })
  const { version, changed } = useVersion()
  useEffect(() => { markOrdersSeen(new Date().toISOString()) }, [])
  return (
    <Page title='Orders and bills' actions={can('orders.create') && <Link className='btn btn-primary' href='/admin/pos'>New order</Link>}>
      <Tabs tabs={[['open', 'Open now'], ['all', 'All orders']]} value={tab} onChange={setTab} />
      <List path='/orders' version={version} everyMs={10000} search='Order, invoice, name, phone or table' empty={tab === 'open' ? 'No open orders right now.' : 'No orders on these days.'} onOpen={(r) => setOpen(r.id)}
        params={{ type: f.type, channel: f.channel, ...(tab === 'open' ? { open: 'yes' } : { stage: f.stage, from: f.from, to: f.to }) }}
        filters={<>
          <Pick label='Type' value={f.type} onChange={(type) => setF({ ...f, type })} options={['dine_in', 'takeaway', 'delivery']} />
          <Pick label='Came by' value={f.channel} onChange={(channel) => setF({ ...f, channel })} options={['qr', 'pos', 'waiter', 'website', 'phone', 'swiggy', 'zomato']} />
          {tab === 'all' && <><Pick label='Status' value={f.stage} onChange={(stage) => setF({ ...f, stage })} options={['Confirmed', 'Preparing', 'Ready to Serve', 'Served', 'Completed', 'Cancelled', 'Refunded']} /><DateRange from={f.from} to={f.to} onChange={(from, to) => setF({ ...f, from, to })} /></>}
        </>}
        columns={[
          { label: 'Order', show: (r) => <>{r.orderNumber}<small>{r.tableNumber ? `Table ${r.tableNumber}` : words(r.orderType)} · {words(r.channel)}</small></> },
          { label: 'Dishes', show: (r) => <span>{r.dishes ?? '–'}</span> },
          { label: 'Guest', show: (r) => <span>{r.customerName || '–'}{r.phone && <small>{r.phone}</small>}</span> },
          { label: 'Time', show: (r) => when(r.createdAt) },
          { label: 'Status', show: (r) => <Badge value={r.stage} /> },
          { label: 'Total', right: true, show: (r) => <span>{money(r.total)}<small>{r.status === 'open' ? (r.paid > 0 ? `${money(r.paid)} paid` : 'not paid') : r.refunded > 0 ? `${money(r.refunded)} refunded` : ''}</small></span> },
        ]} />
      {open && <OrderDialog billId={open} onClose={() => { setOpen(''); changed() }} />}
    </Page>
  )
}
