import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import type { Row } from '../lib/api'
import { Empty, Small } from './base'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "2027-01-31" is 31 Jan, "2027-01" is Jan 27, "18:00" stays */
export const shortLabel = (label: unknown) => {
  const text = String(label)
  const [, y, m, d] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(text) ?? []
  return m ? (d ? `${Number(d)} ${MONTHS[Number(m) - 1]}` : `${MONTHS[Number(m) - 1]} ${y.slice(2)}`) : text
}
/** Amounts over time. Tap a column to read it. */
export function Columns({ rows, value, show, name }: { rows: Row[]; value: string; show: (n: number) => string; name: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  if (!rows.length) return <Empty icon='bar-chart-outline'>Nothing in this period.</Empty>
  const top = Math.max(...rows.map((r) => Number(r[value]) || 0), 1)
  const at = picked !== null && picked < rows.length ? picked : rows.reduce((best, r, i) => (Number(r[value]) > Number(rows[best][value]) ? i : best), 0)
  return (
    <View>
      <View className='mb-3 flex-row items-baseline justify-between'><Text className='text-[20px] font-extrabold text-ink'>{show(Number(rows[at][value]) || 0)}</Text><Small>{shortLabel(rows[at].label)}{picked === null && rows.length > 1 ? ', the highest' : ''}</Small></View>
      <View className='h-36 flex-row items-end border-b border-line'>
        {rows.map((r, i) => (
          <Pressable key={String(r.label)} accessibilityRole='button' accessibilityLabel={`${name} ${shortLabel(r.label)}: ${show(Number(r[value]) || 0)}`} onPress={() => setPicked(i)} className='h-full flex-1 items-center justify-end px-[1px]'>
            <View className={`w-full max-w-[26px] rounded-t ${i === at ? 'bg-burgundy' : 'bg-[#D9A9A4]'}`} style={{ height: `${Math.max((Number(r[value]) || 0) / top * 100, 1.5)}%` }} />
          </Pressable>
        ))}
      </View>
      <View className='mt-1 flex-row justify-between'><Small>{shortLabel(rows[0].label)}</Small>{rows.length > 1 && <Small>{shortLabel(rows[rows.length - 1].label)}</Small>}</View>
    </View>
  )
}
/** Compares parts, the largest first. The number stands next to every bar. */
export function Bars({ rows, value, show, share, empty = 'Nothing in this period.' }: { rows: Row[]; value: string; show: (n: number) => string; share?: boolean; empty?: string }) {
  if (!rows.length) return <Empty icon='bar-chart-outline'>{empty}</Empty>
  const amounts = rows.map((r) => Math.max(Number(r[value]) || 0, 0))
  const top = Math.max(...amounts, 1), all = amounts.reduce((a, b) => a + b, 0) || 1
  return (
    <View className='gap-3'>{rows.map((r, i) => (
      <View key={`${r.label}${i}`} accessible accessibilityLabel={`${shortLabel(r.label)}: ${show(Number(r[value]) || 0)}`}>
        <View className='mb-1 flex-row justify-between gap-3'><Text numberOfLines={1} className='flex-1 text-[14px] font-semibold text-ink'>{shortLabel(r.label)}</Text><Text className='text-[14px] font-bold text-ink'>{show(Number(r[value]) || 0)}{share ? <Text className='font-normal text-muted'>  {Math.round(amounts[i] / all * 100)}%</Text> : null}</Text></View>
        <View className='h-2 rounded-full bg-[#F0E8DB]'><View className='h-2 rounded-full bg-burgundy' style={{ width: `${Math.max(amounts[i] / top * 100, 1)}%` }} /></View>
      </View>
    ))}</View>
  )
}
