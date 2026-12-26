import { ScrollView, Text, View } from 'react-native'
import { router } from 'expo-router'
import { useBell } from '@/features/bell'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { ago, words } from '@/lib/format'
import { choices } from '@/lib/print'
import { changed, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Button, Card, Empty, Loaded, Small, Title } from '@/ui/base'
import { usePull } from '@/ui/list'

/** What guests wait for: a waiter, the bill, or dishes that are ready. */
export default function Requests() {
  const can = useCan()
  const kitchen = useLoad(can('kitchen.view') ? '/kitchen' : '', 5000)
  // People without the kitchen screen still see which tables call
  const floor = useLoad(can('kitchen.view') ? '' : '/floor', 8000)
  const { busy, act } = useAct()
  const pull = usePull(kitchen.data ? kitchen.refresh : floor.refresh)
  const calls: Row[] | undefined = kitchen.data?.calls ?? floor.data?.tables.filter((t: Row) => t.calling).map((t: Row) => ({ id: t.id, tableNumber: t.tableNumber, tableOnly: true }))
  const ready: Row[] = (kitchen.data?.tickets ?? []).map((t: Row) => ({ ...t, items: t.items.filter((i: Row) => i.status === 'Ready') })).filter((t: Row) => t.items.length)
  useBell(calls && [...calls.map((c) => `c${c.id}`), ...ready.flatMap((t) => t.items.map((i: Row) => i.id))])
  const send = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await changed() }, done)
  return (
    <Module name='requests'>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <Loaded from={kitchen.data || can('kitchen.view') ? kitchen : floor}>{() => (
          <>
            <Title>Customer requests ({calls?.length ?? 0})</Title>
            {!calls?.length && <Empty icon='hand-left-outline'>No table is calling.</Empty>}
            {calls?.map((c) => <Card key={c.id} className='mb-3 border border-warn'><Text className='text-[18px] font-extrabold text-ink'>Table {c.tableNumber} {c.reason === 'bill' ? 'wants the bill' : 'needs help'}</Text>{c.createdAt && <Small>{ago(c.createdAt)} ago</Small>}
              <View className='mt-3 flex-row gap-2'>{!c.tableOnly && <Button small label='Done' busy={busy} onPress={() => { send('/calls/done', { id: c.id }, 'Done') }} />}<Button small kind='plain' label='Open the table' onPress={() => router.navigate('/staff/floor')} /></View></Card>)}
            {can('kitchen.view') && <><Title>Ready to serve ({ready.length})</Title>
              {!ready.length && <Empty icon='restaurant-outline'>Nothing is waiting in the kitchen.</Empty>}
              {ready.map((t) => <Card key={t.id} className='mb-3'><Text className='text-[18px] font-extrabold text-ink'>{t.tableNumber ? `Table ${t.tableNumber}` : t.orderNumber}</Text><Small>KOT {t.kotNumber} · {words(t.orderType)}</Small>
                {t.items.map((i: Row) => <Text key={i.id} className='mt-1.5 text-[16px] font-semibold text-ink'>{i.quantity} × {i.name}{choices(i) ? <Text className='text-[14px] font-normal text-muted'> ({choices(i)})</Text> : null}</Text>)}
                <View className='mt-3'><Button kind='good' label='Served' busy={busy} onPress={() => { send('/orders/items/status', { itemIds: t.items.map((i: Row) => i.id), status: 'Served' }, 'Served') }} /></View></Card>)}</>}
          </>
        )}</Loaded>
      </ScrollView>
    </Module>
  )
}
