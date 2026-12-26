import { useState } from 'react'
import { View } from 'react-native'
import { Module } from '@/features/guard'
import { money, today, when } from '@/lib/format'
import { Badge } from '@/ui/base'
import { DateInput } from '@/ui/form'
import { List } from '@/ui/list'

export default function DeliveryHistory() {
  const [f, setF] = useState({ from: '', to: '' })
  return (
    <Module name='deliveries'>
      <List path='/deliveries/history' params={f} search='Order or customer' empty='No finished deliveries on these days.'
        filters={<View className='flex-row gap-2'><DateInput compact label='From' value={f.from} max={today()} onChange={(from) => setF({ ...f, from })} /><DateInput compact label='To' value={f.to} max={today()} onChange={(to) => setF({ ...f, to })} /></View>}
        line={(r) => ({ title: r.orderNumber, sub: `${r.customerName || 'Guest'} · ${when(r.deliveredAt ?? r.createdAt)}${r.rider ? ` · ${r.rider}` : ''}`, more: [r.deliveryAddress?.street, r.dishes].filter(Boolean).join(' · '), right: money(r.total), badge: r.deliveredAt && !['Cancelled', 'Refunded'].includes(r.stage) ? <Badge value='Delivered' tone='good' /> : <Badge value={r.stage} /> })} />
    </Module>
  )
}
