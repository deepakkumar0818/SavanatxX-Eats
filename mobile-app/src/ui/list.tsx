import { useDeferredValue, useState, type ReactNode } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native'
import type { Row } from '../lib/api'
import { usePages } from '../lib/queries'
import { Card, Empty, Problem, Skeleton, useWide } from './base'
import { Input } from './form'
import { C } from './theme'

export const usePull = (refresh: () => Promise<unknown>) => {
  const [busy, setBusy] = useState(false)
  return <RefreshControl refreshing={busy} colors={[C.burgundy]} tintColor={C.burgundy} onRefresh={async () => { setBusy(true); try { await refresh() } finally { setBusy(false) } }} />
}
export type Line = { title: string; sub?: string; more?: string; right?: string; rightSub?: string; badge?: ReactNode; label?: string }
export const LineCard = ({ line, onPress }: { line: Line; onPress?: () => void }) => (
  <Card onPress={onPress} label={line.label ?? [line.title, line.sub, line.right].filter(Boolean).join(', ')}>
    <View className='flex-row items-start gap-3'>
      <View className='flex-1'><Text className='text-[16px] font-bold text-ink'>{line.title}</Text>{line.sub ? <Text className='mt-0.5 text-[13px] text-muted'>{line.sub}</Text> : null}</View>
      <View className='items-end gap-1'>{line.right ? <Text className='text-[16px] font-extrabold text-ink'>{line.right}</Text> : null}{line.rightSub ? <Text className='text-[12px] text-muted'>{line.rightSub}</Text> : null}</View>
    </View>
    {line.more ? <Text numberOfLines={2} className='mt-1.5 text-[14px] leading-[19px] text-[#5B4A44]'>{line.more}</Text> : null}
    {line.badge ? <View className='mt-2 flex-row flex-wrap gap-2'>{line.badge}</View> : null}
  </Card>
)
/** A list of the server, page by page, with search, filters and pull to refresh. */
export function List({ path, params = {}, search, filters, empty, line, onOpen, everyMs, top, keep }: { path: string; params?: Row; search?: string; filters?: ReactNode; empty: string; line: (r: Row) => Line; onOpen?: (r: Row) => void; everyMs?: number; top?: ReactNode; keep?: (r: Row) => boolean }) {
  const [text, setText] = useState('')
  const q = useDeferredValue(text.trim())
  const list = usePages(path, { ...params, q }, everyMs)
  const pull = usePull(list.refresh)
  const wide = useWide()
  const rows = keep ? list.rows.filter(keep) : list.rows
  return (
    <FlatList key={wide ? 'wide' : 'phone'} data={rows} keyExtractor={(r) => String(r.id)} numColumns={wide ? 2 : 1} columnWrapperStyle={wide ? { gap: 12 } : undefined} refreshControl={pull} keyboardShouldPersistTaps='handled'
      contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 12 }} onEndReached={list.more} onEndReachedThreshold={0.6}
      ListHeaderComponent={<View className='gap-3'>{top}{search ? <Input label={search} placeholder={search} value={text} onChange={setText} /> : null}{filters}{list.error && list.ready ? <Problem text={list.error} /> : null}</View>}
      ListEmptyComponent={list.ready ? <Empty>{q ? `Nothing found for “${q}”.` : empty}</Empty> : list.error ? <Problem text={list.error} retry={() => list.refresh()} /> : <Skeleton />}
      ListFooterComponent={list.loadingMore ? <ActivityIndicator color={C.burgundy} /> : undefined}
      renderItem={({ item }) => <View style={{ flex: wide ? 0.5 : 1 }}><LineCard line={line(item)} onPress={onOpen ? () => onOpen(item) : undefined} /></View>} />
  )
}
