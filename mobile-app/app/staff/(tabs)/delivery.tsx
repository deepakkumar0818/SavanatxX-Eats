import { useState } from 'react'
import { FlatList, Linking, Text, View } from 'react-native'
import { router } from 'expo-router'
import { useBell } from '@/features/bell'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { ago, money, time, words } from '@/lib/format'
import { changed, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Call, Card, Empty, Facts, Loaded, Small, Tabs, useWide } from '@/ui/base'
import { Select } from '@/ui/form'
import { usePull } from '@/ui/list'
import { ask } from '@/ui/sheet'

const ready = (o: Row) => ['Ready to Serve', 'Served'].includes(o.stage)
const stateOf = (o: Row) => (o.stage === 'Cancelled' ? 'cancelled' : o.deliveredAt ? 'done' : o.pickedUpAt ? 'way' : ready(o) ? 'ready' : 'kitchen')
const STATES: [string, string][] = [['kitchen', 'In the kitchen'], ['ready', 'Ready to go'], ['way', 'On the way'], ['done', 'Delivered'], ['cancelled', 'Cancelled']]
const TONE: Record<string, string> = { kitchen: 'busy', ready: 'wait', way: 'info', done: 'good', cancelled: 'bad' }

function Delivery({ o, riders }: { o: Row; riders: Row[] }) {
  const can = useCan()
  const { busy, act } = useAct()
  const state = stateOf(o)
  const a = o.deliveryAddress ?? {}
  const address = [a.street, a.city, a.state, a.zipcode].filter(Boolean).join(', ')
  const change = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await changed() }, done)
  const deliver = async (method: string) => {
    const yes = await ask(o.due <= 0 ? { title: `${o.orderNumber} delivered?`, yes: 'Delivered' } : { title: `${money(o.due)} received ${method === 'cash' ? 'in cash' : 'by UPI'}?`, text: method === 'cash' ? undefined : 'Check on the UPI app that the money has arrived.', yes: 'Yes, received' })
    if (yes) change('/orders/delivery', { billId: o.id, step: 'Delivered', ...(o.due > 0 && { method }) }, o.due > 0 ? 'Delivered and paid' : 'Delivered')
  }
  return (
    <Card>
      <View className='flex-row items-center justify-between'><Text className='text-[17px] font-extrabold text-ink'>{o.orderNumber}</Text><Badge value={STATES.find(([k]) => k === state)![1]} tone={TONE[state]} /></View>
      <Text className='mt-1 text-[15px] font-semibold text-ink'>{o.customerName || 'Guest'}</Text>
      {address ? <Text className='mt-1 text-[15px] leading-[21px] text-ink'>{address}</Text> : null}
      <View className='my-3 flex-row gap-2'>
        {address ? <Button grow small kind='plain' icon='navigate-outline' label='Map' onPress={() => { Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`) }} /> : null}
        {o.phone ? <Button grow small kind='plain' icon='call-outline' label='Call' onPress={() => { Linking.openURL(`tel:${o.phone}`) }} /> : null}
      </View>
      <Facts rows={[['Dishes', o.dishes], ['Note', o.note], ['Phone', o.phone && <Call phone={o.phone} />], ['Total', money(o.total)], ['To collect', state !== 'cancelled' && (o.due > 0 ? <Text key='d' className='text-[17px] font-extrabold text-burgundy'>{money(o.due)}</Text> : 'Already paid')], ['Ordered through', words(o.channel)], [o.deliveredAt ? 'Delivered at' : 'Ordered', o.deliveredAt ? time(o.deliveredAt) : `${ago(o.createdAt)} ago`], ['Rider', !can('delivery.manage') || o.deliveredAt ? o.rider : null]]} />
      {can('delivery.manage') && !['done', 'cancelled'].includes(state) && <View className='mb-3 mt-1'><Select label='Rider' placeholder='Choose a rider' value={o.deliveryStaffId ?? ''} onChange={(employeeId) => { change('/orders/rider', { billId: o.id, employeeId }, 'Saved') }} options={[['', 'Nobody yet'], ...riders.map((r): [string, string] => [r.id, r.name])]} />{!riders.length && <Small>Add employees of the Delivery department on the staff website.</Small>}</View>}
      {state === 'way' ? <View className='flex-row gap-2'>{o.due > 0 ? <><Button grow kind='good' label='Got cash' busy={busy} onPress={() => deliver('cash')} /><Button grow label='Got UPI' busy={busy} onPress={() => deliver('upi')} /></> : <Button grow kind='good' label='Delivered' busy={busy} onPress={() => deliver('')} />}</View>
        : ['ready', 'kitchen'].includes(state) ? <Button icon='bicycle-outline' kind={state === 'ready' ? 'primary' : 'plain'} label='Out for delivery' busy={busy} onPress={() => { change('/orders/delivery', { billId: o.id, step: 'Out for delivery' }, 'On the way') }} /> : null}
    </Card>
  )
}
export default function Deliveries() {
  const loaded = useLoad('/deliveries', 10000)
  const pull = usePull(loaded.refresh)
  const wide = useWide()
  const [tab, setTab] = useState('open')
  const orders = (loaded.data?.orders ?? []) as Row[]
  useBell(loaded.data && orders.filter((o) => stateOf(o) !== 'cancelled' && !o.deliveredAt).map((o) => o.id))
  const shown = orders.filter((o) => (tab === 'open' ? !['done', 'cancelled'].includes(stateOf(o)) : stateOf(o) === tab))
  return (
    <Module name='delivery'>
      <View className='px-4 pt-3'><Tabs value={tab} onChange={setTab} tabs={[['open', 'All open', orders.filter((o) => !['done', 'cancelled'].includes(stateOf(o))).length], ...STATES.map(([k, l]): [string, string, number] => [k, l, orders.filter((o) => stateOf(o) === k).length])]} /></View>
      {loaded.data ? <FlatList key={String(wide)} data={shown} numColumns={wide ? 2 : 1} columnWrapperStyle={wide ? { gap: 12 } : undefined} keyExtractor={(o) => o.id} refreshControl={pull} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }} ListHeaderComponent={loaded.error ? <Small>Not up to date: {loaded.error}</Small> : undefined} ListEmptyComponent={<Empty icon='bicycle-outline'>No deliveries here right now.</Empty>}
        ListFooterComponent={<Button kind='ghost' label='Older deliveries' onPress={() => router.navigate('/staff/deliveries')} />} renderItem={({ item }) => <View style={{ flex: wide ? 0.5 : 1 }}><Delivery o={item} riders={loaded.data!.riders} /></View>} /> : <View className='p-4'><Loaded from={loaded}>{() => null}</Loaded></View>}
    </Module>
  )
}
