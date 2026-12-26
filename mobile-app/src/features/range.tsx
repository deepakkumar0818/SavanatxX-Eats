import { useState } from 'react'
import { View } from 'react-native'
import { addDays, today } from '@/lib/format'
import { Tabs } from '@/ui/base'
import { DateInput } from '@/ui/form'

const RANGES: [string, string, () => [string, string]][] = [
  ['today', 'Today', () => [today(), today()]], ['yesterday', 'Yesterday', () => [addDays(today(), -1), addDays(today(), -1)]], ['week', 'Last 7 days', () => [addDays(today(), -6), today()]], ['month', 'This month', () => [`${today().slice(0, 8)}01`, today()]],
  ['last30', 'Last 30 days', () => [addDays(today(), -29), today()]], ['quarter', 'Last 13 weeks', () => [addDays(today(), -90), today()]], ['year', 'This year', () => [`${today().slice(0, 4)}-01-01`, today()]], ['own', 'Other days', () => [today(), today()]],
]
export function useRange(first: string) {
  const [kind, setKind] = useState(first)
  const [own, setOwn] = useState<[string, string]>([today(), today()])
  const [, label, days] = RANGES.find(([k]) => k === kind)!
  // Worked out every time, so that "today" is still today after midnight
  const [from, to] = kind === 'own' ? own : days()
  return { kind, from, to, label, ready: Boolean(from && to && from <= to), choose: setKind, setOwn }
}
export const RangePick = ({ range }: { range: ReturnType<typeof useRange> }) => (
  <View className='gap-2'>
    <Tabs tabs={RANGES.map(([k, l]) => [k, l])} value={range.kind} onChange={range.choose} />
    {range.kind === 'own' && <View className='flex-row gap-2'><DateInput compact label='From' value={range.from} max={today()} onChange={(d) => range.setOwn([d, d > range.to ? d : range.to])} /><DateInput compact label='To' value={range.to} min={range.from} max={today()} onChange={(d) => range.setOwn([range.from, d])} /></View>}
  </View>
)
