import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { RangePick, useRange } from '@/features/range'
import type { Row } from '@/lib/api'
import { query } from '@/lib/api'
import { ago, amountOf, money, num, when, words } from '@/lib/format'
import { useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Card, Empty, Loaded, Stat, Tabs, Title, useWide } from '@/ui/base'
import { Bars, Columns } from '@/ui/charts'
import { LineCard, usePull } from '@/ui/list'

const amount = (n: number) => money(Math.round(n))
/** Sales per day, week or month, whatever the filter above shows. */
function SalesChart() {
  const range = useRange('week')
  const [kind, setKind] = useState('daily')
  const sales = useLoad(`/reports/run${query({ name: kind, from: range.from, to: range.to })}`, 60000)
  return (
    <Card>
      <Text className='mb-1 text-[17px] font-extrabold text-brown'>Sales over time</Text>
      <Tabs tabs={[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']]} value={kind} onChange={(k) => { setKind(k); range.choose(k === 'daily' ? 'week' : k === 'weekly' ? 'quarter' : 'year') }} />
      <View className='mt-3'><Loaded from={sales} rows={2}>{(d: any) => <Columns name='Sales' rows={d.report.rows} value='total' show={amount} />}</Loaded></View>
    </Card>
  )
}
export default function Dashboard() {
  const range = useRange('today')
  const can = useCan()
  const wide = useWide()
  const loaded = useLoad(range.ready ? `/dashboard${query({ from: range.from, to: range.to })}` : '', 30000)
  const pull = usePull(loaded.refresh)
  const box = (title: string, content: React.ReactNode) => <View key={title} style={{ width: wide ? '48.5%' : '100%' }}><Card><Text className='mb-3 text-[17px] font-extrabold text-brown'>{title}</Text>{content}</Card></View>
  return (
    <Module name='dashboard'>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <RangePick range={range} />
        <Loaded from={loaded} rows={6}>{(d: Row) => {
          const t = d.totals, n = d.now
          const delivery = d.types.find((x: Row) => x.label === 'Delivery')
          return (
            <>
              <Card back='bg-burgundy' className='mt-3'>
                <Text className='text-[14px] font-semibold text-[#F3D9D4]'>Sales, {range.label.toLowerCase()}</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} className='text-[36px] font-extrabold text-white'>{money(t.total)}</Text>
                <Text className='text-[14px] text-[#F3D9D4]'>{t.orders} completed order{t.orders === 1 ? '' : 's'} · average {money(t.average)}</Text>
              </Card>
              {can('orders.create') && <View className='mt-3 flex-row gap-3'><Button grow icon='add' label='New order' onPress={() => router.navigate('/staff/pos')} /></View>}
              <Title>Right now</Title>
              <View className='flex-row flex-wrap gap-3'>
                <Stat icon='receipt-outline' label='Active orders' value={n.openOrders ?? '–'} onPress={can('orders.view') ? () => router.navigate('/staff/orders') : undefined} />
                <Stat icon='flame-outline' label='In the kitchen' value={n.kitchen} note={n.late ? `${n.late} late` : 'None late'} onPress={can('kitchen.view') ? () => router.navigate('/staff/kitchen') : undefined} />
                <Stat icon='restaurant-outline' label='Tables occupied' value={n.activeTables} note={`${n.reservedTables} reserved, ${n.cleaningTables} to clean`} onPress={can('tables.view') ? () => router.navigate('/staff/floor') : undefined} />
                <Stat icon='checkmark-circle-outline' label='Tables available' value={n.freeTables} />
                <Stat icon='bicycle-outline' label='Delivery orders' value={delivery?.orders ?? 0} note={money(delivery?.total ?? 0)} />
                <Stat icon='cube-outline' label='Low stock' value={n.lowStock} note='ingredients' onPress={can('inventory.view') ? () => router.navigate('/staff/stock?tab=alerts') : undefined} />
              </View>
              {d.seesMoney && <><Title>Money, {range.label.toLowerCase()}</Title><View className='flex-row flex-wrap gap-3'><Stat label='Net revenue' value={money(t.net)} note='without GST' /><Stat label='Discounts' value={money(t.discount)} /><Stat label='Refunds' value={money(t.refunds)} /><Stat label='Food cost' value={money(t.cogs)} note={t.costKnown < 100 ? `known for ${t.costKnown}% of dishes` : undefined} /><Stat label='Expenses' value={money(t.expenses)} /><Stat label='Net profit' value={money(t.netProfit)} /></View></>}
              {/* Only this chart asks the reports, which not everybody may see */}
              {can('reports.view') && <View className='mt-4'><SalesChart /></View>}
              <View className='mt-4 flex-row flex-wrap justify-between gap-y-4'>
                {!can('reports.view') && box('Sales', <Columns name='Sales' rows={d.sales} value='total' show={amount} />)}
                {box('By order type', <Bars share rows={d.types} value='total' show={money} />)}
                {box('How guests paid', <Bars share rows={d.methods} value='received' show={money} />)}
                {box('Best selling dishes', <Bars rows={d.best} value='quantity' show={num} />)}
                {box('Low stock', d.low.length ? <Bars rows={d.low.map((x: Row) => ({ label: `${x.name} (${amountOf(x.currentStock, x.unit)} left)`, part: Math.round(x.currentStock / x.reorderLevel * 100) }))} value='part' show={(p) => `${p}% of the limit`} /> : <Empty icon='checkmark-circle-outline'>Nothing is running low.</Empty>)}
              </View>
              <Title>Latest payments</Title>
              <View className='gap-2'>{d.payments.map((p: Row) => <LineCard key={p.id} line={{ title: p.orderNumber, sub: `${words(p.method)} · ${when(p.paidAt)}`, right: money(p.amount) }} onPress={can('orders.view') ? () => router.push(`/staff/order/${p.billId}`) : undefined} />)}{!d.payments.length && <Empty>No payments yet.</Empty>}</View>
              <Title>Open orders</Title>
              <View className='gap-2'>{d.live.map((o: Row) => <LineCard key={o.id} line={{ title: o.orderNumber, sub: `${o.tableNumber ? `Table ${o.tableNumber}` : words(o.orderType)} · ${ago(o.createdAt)}`, right: money(o.total), badge: <Badge value={o.stage} /> }} onPress={can('orders.view') ? () => router.push(`/staff/order/${o.id}`) : undefined} />)}{!d.live.length && <Empty>No open orders.</Empty>}</View>
              <Title>Next bookings</Title>
              <View className='gap-2'>{d.bookings.map((b: Row) => <LineCard key={b.id} line={{ title: b.name, sub: `${when(b.startsAt)} · ${b.guests} guests`, badge: <Badge value={b.status} /> }} />)}{!d.bookings.length && <Empty>No bookings ahead.</Empty>}</View>
            </>
          )
        }}</Loaded>
      </ScrollView>
    </Module>
  )
}
