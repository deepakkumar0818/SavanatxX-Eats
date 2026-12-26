import { useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { WaitingOrders } from '@/features/outbox'
import { money, today, when, words } from '@/lib/format'
import { useCan } from '@/lib/session'
import { Badge, IconButton, Tabs } from '@/ui/base'
import { DateInput, Select } from '@/ui/form'
import { List } from '@/ui/list'

const STAGES = ['Confirmed', 'Preparing', 'Ready to Serve', 'Served', 'Completed', 'Cancelled', 'Refunded']
export default function Orders() {
  const can = useCan()
  const [tab, setTab] = useState('open')
  const [f, setF] = useState({ type: '', channel: '', stage: '', from: today(), to: today() })
  const history = tab === 'all'
  return (
    <Module name='orders' actions={can('orders.create') && <IconButton icon='add-circle' label='New order' onPress={() => router.navigate('/staff/pos')} />}>
      <List path='/orders' everyMs={10000} search='Order, invoice, name, phone or table' empty={history ? 'No orders on these days.' : 'No open orders right now.'} onOpen={(r) => router.push(`/staff/order/${r.id}`)}
        params={{ type: f.type, channel: f.channel, ...(history ? { stage: f.stage, from: f.from, to: f.to } : { open: 'yes' }) }}
        top={<View className='gap-2'><WaitingOrders /><Tabs tabs={[['open', 'Active orders'], ['all', 'Order history']]} value={tab} onChange={setTab} /></View>}
        filters={<View className='flex-row flex-wrap gap-2'>
          <Select compact label='Type' value={f.type} onChange={(type) => setF({ ...f, type })} options={[['', 'All types'], 'dine_in', 'takeaway', 'delivery']} />
          <Select compact label='Came by' value={f.channel} onChange={(channel) => setF({ ...f, channel })} options={[['', 'All channels'], 'qr', 'pos', 'waiter', 'website', 'phone', 'swiggy', 'zomato']} />
          {history && <><Select compact label='Status' value={f.stage} onChange={(stage) => setF({ ...f, stage })} options={[['', 'All states'], ...STAGES]} /><DateInput compact label='From' value={f.from} max={today()} onChange={(from) => setF({ ...f, from })} /><DateInput compact label='To' value={f.to} max={today()} onChange={(to) => setF({ ...f, to })} /></>}
        </View>}
        line={(r) => ({ title: r.orderNumber, sub: `${r.tableNumber ? `Table ${r.tableNumber}` : words(r.orderType)} · ${words(r.channel)} · ${when(r.createdAt)}`, more: [r.dishes, r.customerName].filter(Boolean).join(' · '), right: money(r.total), rightSub: r.status === 'open' ? (r.paid > 0 ? `${money(r.paid)} paid` : 'not paid') : r.refunded > 0 ? `${money(r.refunded)} refunded` : r.status === 'paid' ? 'paid' : '', badge: <Badge value={r.stage} /> })} />
    </Module>
  )
}
