import { useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import { useBell } from '@/features/bell'
import { Module } from '@/features/guard'
import { ApiError, post, type Row } from '@/lib/api'
import { success, warn } from '@/lib/feel'
import { minutesSince, time, words } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { choices } from '@/lib/print'
import { useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Button, Card, Empty, IconButton, Loaded, Problem, Small, Tabs, useWide } from '@/ui/base'
import { Select } from '@/ui/form'
import { usePull } from '@/ui/list'
import { ask } from '@/ui/sheet'
import { toast } from '@/ui/toast'

const COLUMNS = [
  { key: 'new', title: 'New', has: ['New', 'Accepted'], next: 'Cooking', action: 'Start cooking', one: 'Start', ink: '#8A5300' },
  { key: 'cooking', title: 'Cooking', has: ['Cooking'], next: 'Ready', action: 'Order ready', one: 'Ready', ink: '#8F1D1D' },
  { key: 'ready', title: 'Ready', has: ['Ready'], next: 'Served', action: 'Handed over', one: 'Served', ink: '#1F6B25' },
]
const columnOf = (t: Row) => COLUMNS.findIndex((c) => t.items.some((i: Row) => c.has.includes(i.status)))

/** Changes wait only for themselves, so a cook can tap one ticket after the other, but none twice. */
function useTicketActions(refresh: () => Promise<unknown>) {
  const [sending, setSending] = useState<string[]>([])
  const change = async (id: string, path: string, body: Row) => {
    if (sending.includes(id)) return
    setSending((all) => [...all, id])
    try { await post(path, body); success() } catch (e) { warn(); toast((e as ApiError).message, 'bad') }
    await refresh()
    setSending((all) => all.filter((x) => x !== id))
  }
  return { sending, change }
}

function Ticket({ t, column, now, busy, stations, change }: { t: Row; column: (typeof COLUMNS)[number]; now: number; busy: boolean; stations: Row[]; change: (id: string, path: string, body: Row) => void }) {
  const can = useCan()
  const [more, setMore] = useState(false)
  const cook = can('kitchen.update')
  const age = minutesSince(t.createdAt, now)
  const late = column.key !== 'ready' && age > t.readyInMinutes
  const move = (items: Row[], status: string) => change(t.id, '/orders/items/status', { itemIds: items.map((i) => i.id), status })
  const place = t.tableNumber ? `Table ${t.tableNumber}` : t.orderNumber
  return (
    <Card className={`mb-3 border-2 ${late ? 'border-bad' : t.priority ? 'border-warn' : 'border-transparent'}`}>
      <View className='flex-row items-center justify-between'><Text className='text-[21px] font-extrabold text-ink'>{place}</Text>
        <View className='rounded-full px-3 py-1' style={{ backgroundColor: late ? '#E53935' : '#F0E8DB' }}><Text accessibilityLabel={late ? `Late, ${age} minutes` : `${age} of ${t.readyInMinutes} minutes`} className='text-[14px] font-extrabold' style={{ color: late ? '#fff' : '#351714' }}>{late ? `Late · ${age} min` : `${age} / ${t.readyInMinutes} min`}</Text></View></View>
      <Small>KOT {t.kotNumber} · {words(t.orderType)} · {time(t.createdAt)}{t.waiterName ? ` · ${t.waiterName}` : ''}{t.priority ? <Text className='font-extrabold text-[#B3261E]'>  URGENT</Text> : null}</Small>
      {t.items.map((i: Row) => {
        const step = COLUMNS.find((c) => c.has.includes(i.status))
        return (
          <View key={i.id} className='mt-2 flex-row items-center gap-3 border-t border-line pt-2'>
            <View className='flex-1'><Text className={`text-[18px] font-bold ${i.status === 'Ready' ? 'text-[#1F6B25]' : 'text-ink'}`}>{i.quantity} × {i.name}</Text>{choices(i) ? <Text className='text-[15px] font-semibold text-burgundy'>{choices(i)}</Text> : null}</View>
            {t.items.length > 1 && step && (cook || step.key === 'ready') ? <Button small kind='plain' disabled={busy} label={step.one} onPress={() => move([i], step.next)} /> : null}
          </View>
        )
      })}
      {t.note ? <View className='mt-3 rounded-2xl bg-[#FEF3DC] p-3'><Text className='text-[15px] font-semibold text-[#6B4100]'>{t.note}</Text></View> : null}
      <View className='mt-3 flex-row gap-2'>
        {(cook || column.key === 'ready') && <Button grow kind={column.key === 'cooking' ? 'good' : 'primary'} label={column.action} busy={busy} onPress={() => move(t.items.filter((i: Row) => column.has.includes(i.status)), column.next)} />}
        {column.key !== 'ready' && (cook || can('orders.cancel')) && <IconButton icon={more ? 'chevron-up' : 'ellipsis-horizontal'} label='More for this ticket' onPress={() => setMore(!more)} />}
      </View>
      {more && <View className='mt-3 gap-3'>
        {cook && column.key === 'new' && <Button small kind='plain' label={t.priority ? 'Not urgent' : 'Mark as urgent'} disabled={busy} onPress={() => change(t.id, '/kitchen/priority', { ticketId: t.id, priority: !t.priority })} />}
        {can('orders.cancel') && <Button small kind='danger' label='Cancel ticket' disabled={busy} onPress={async () => { const reason = await ask({ title: `Cancel this ticket for ${place}?`, reason: 'Why?', yes: 'Cancel it', danger: true }); if (reason) change(t.id, '/orders/items/cancel', { billId: t.billId, itemIds: t.items.map((i: Row) => i.id), reason }) }} />}
        {cook && stations.length > 1 && t.items.map((i: Row) => <View key={i.id} className='flex-row items-center gap-3'><Text className='flex-1 text-[14px] text-ink'>{i.name}</Text><Select compact label='Station' value={i.stationId ?? ''} onChange={(stationId) => change(t.id, '/kitchen/station', { itemId: i.id, stationId })} options={[['', 'No station'], ...stations.map((s): [string, string] => [s.id, s.name])]} /></View>)}
      </View>}
    </Card>
  )
}

function Board({ data, refresh, error }: { data: Row; refresh: () => Promise<unknown>; error: string }) {
  const wide = useWide()
  const can = useCan()
  const { station, sound } = usePrefs()
  const [tab, setTab] = useState('new')
  const { sending, change } = useTicketActions(refresh)
  const done = useLoad(tab === 'done' ? '/kitchen/completed' : '', 15000)
  const pull = usePull(tab === 'done' ? done.refresh : refresh)
  const now = Date.parse(data.now)
  const tickets = (data.tickets as Row[]).map((t): Row => ({ ...t, items: t.items.filter((i: Row) => !station || i.stationId === station) })).filter((t) => t.items.length)
  const column = (n: number) => tickets.filter((t) => columnOf(t) === n)
  const list = (n: number) => (
    <FlatList data={column(n)} keyExtractor={(t) => t.id} refreshControl={pull} contentContainerStyle={{ padding: 14, paddingBottom: 100 }} ListEmptyComponent={<Empty icon='checkmark-done-outline'>{n === 0 ? 'No new tickets.' : n === 1 ? 'Nothing is being cooked.' : 'Nothing is waiting to be served.'}</Empty>}
      renderItem={({ item }) => <Ticket t={item} column={COLUMNS[n]} now={now} busy={sending.includes(item.id)} stations={data.stations} change={change} />} />
  )
  return (
    <View className='flex-1'>
      {error ? <View accessibilityRole='alert' className='bg-bad px-4 py-2.5'><Text className='text-center text-[14px] font-extrabold text-white'>Not connected. New orders are not showing. Trying again…</Text></View> : null}
      <View className='gap-2 px-3.5 pt-3'>
        {data.calls.map((c: Row) => <Pressable key={c.id} accessibilityRole='button' disabled={sending.includes(c.id) || !can('tables.service', 'kitchen.update')} onPress={() => change(c.id, '/calls/done', { id: c.id })} className='min-h-[48px] flex-row items-center justify-between rounded-2xl bg-warn px-4 py-2'><Text className='flex-1 text-[15px] font-extrabold text-ink'>Table {c.tableNumber} {c.reason === 'bill' ? 'wants the bill' : 'needs help'}</Text><Text className='text-[13px] font-semibold text-ink'>{minutesSince(c.createdAt, now)} min · tap when done</Text></Pressable>)}
        <View className='flex-row items-center gap-2'>
          <View className='flex-1'><Tabs value={tab} onChange={setTab} tabs={[...(wide ? [['new', 'Board', tickets.length] as [string, string, number]] : COLUMNS.map((c, n): [string, string, number] => [c.key, c.title, column(n).length])), ['done', 'Completed']]} /></View>
          <IconButton icon={sound ? 'volume-high-outline' : 'volume-mute-outline'} label={sound ? 'Sound is on' : 'Sound is off'} onPress={() => usePrefs.setState({ sound: !sound })} />
        </View>
        {data.stations.length > 1 && <View className='flex-row'><Select compact label='Station' value={station} onChange={(s) => usePrefs.setState({ station: s })} options={[['', 'All stations'], ...data.stations.map((s: Row): [string, string] => [s.id, s.name])]} /></View>}
      </View>
      {tab === 'done' ? (
        done.data ? <FlatList data={done.data.tickets as Row[]} keyExtractor={(t) => t.id} refreshControl={pull} contentContainerStyle={{ padding: 14, paddingBottom: 100, gap: 10 }} ListEmptyComponent={<Empty>Nothing was served today yet.</Empty>}
          renderItem={({ item: t }) => <Card><View className='flex-row justify-between'><Text className='text-[16px] font-bold text-ink'>{t.tableNumber ? `Table ${t.tableNumber}` : t.orderNumber}</Text><Text className='text-[14px] font-semibold text-muted'>{time(t.servedAt)}</Text></View><Small>KOT {t.kotNumber} · {words(t.orderType)}</Small><Text className='mt-1 text-[15px] text-ink'>{t.items.map((i: Row) => `${i.quantity} × ${i.name}`).join(', ')}</Text></Card>} />
          : <View className='p-4'>{done.error ? <Problem text={done.error} retry={() => done.refresh()} /> : <Loaded from={done}>{() => null}</Loaded>}</View>
      ) : wide ? <View className='flex-1 flex-row'>{COLUMNS.map((c, n) => <View key={c.key} className='flex-1'><Text className='px-4 pt-3 text-[18px] font-extrabold' style={{ color: c.ink }}>{c.title} ({column(n).length})</Text>{list(n)}</View>)}</View>
        : list(COLUMNS.findIndex((c) => c.key === tab))}
    </View>
  )
}
export default function Kitchen() {
  useKeepAwake()
  const kitchen = useLoad('/kitchen', 5000)
  useBell(kitchen.data && [...kitchen.data.tickets, ...kitchen.data.calls].map((x: Row) => x.id))
  return <Module name='kitchen'>{kitchen.data ? <Board data={kitchen.data as Row} refresh={kitchen.refresh} error={kitchen.error} /> : <View className='p-4'><Loaded from={kitchen}>{() => null}</Loaded></View>}</Module>
}
