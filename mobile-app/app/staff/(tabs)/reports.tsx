import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Module } from '@/features/guard'
import { RangePick, useRange } from '@/features/range'
import { query, type Row } from '@/lib/api'
import { money, num } from '@/lib/format'
import { shareFromServer } from '@/lib/print'
import { useAct, useLoad } from '@/lib/queries'
import { Button, Card, Empty, Loaded, Small } from '@/ui/base'
import { Bars, Columns, shortLabel } from '@/ui/charts'
import { Select } from '@/ui/form'
import { usePull } from '@/ui/list'

const TITLES: Record<string, string> = { daily: 'Sales by day', weekly: 'Sales by week', monthly: 'Sales by month', yearly: 'Sales by year', hourly: 'Sales by hour', type: 'Sales by order type', channel: 'Sales by channel', category: 'Sales by category', items: 'Best selling dishes and margin', leastSelling: 'Least selling dishes', categoryProfit: 'Profit by category', profit: 'Profit and loss', gst: 'Tax (GST) summary', payments: 'Payments by method', reconciliation: 'Payment check', invoices: 'Invoices for Tally', expenses: 'Expenses', stock: 'Stock value', consumption: 'Ingredients used', wastage: 'Wastage', purchases: 'Purchases', kitchen: 'Kitchen speed', tables: 'Tables', reservations: 'Reservations', delivery: 'Deliveries', staff: 'Sales by waiter', cancellations: 'Cancelled dishes', satisfaction: 'Ratings' }
/** Which number is drawn above the table: over time as columns, parts as bars. */
const TIME: Record<string, string> = { daily: 'total', weekly: 'total', monthly: 'total', yearly: 'total', hourly: 'total' }
const PARTS: Record<string, string> = { type: 'total', channel: 'total', category: 'net', items: 'quantity', categoryProfit: 'profit', payments: 'net', expenses: 'amount', consumption: 'cost', purchases: 'total', tables: 'sales', staff: 'total', delivery: 'orders', reservations: 'count', satisfaction: 'count' }
const cell = (v: any, isMoney?: boolean) => (v === null || v === undefined || v === '' ? '–' : isMoney ? money(v) : typeof v === 'number' ? num(v) : shortLabel(v))

function ReportTable({ report }: { report: Row }) {
  const columns = report.columns as Row[]
  const isNumber = (c: Row) => Boolean(c.money) || typeof report.rows[0][c.key] === 'number'
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator><View>
      <View className='flex-row border-b border-line pb-2'>{columns.map((c, i) => <Text key={c.key} style={{ width: i ? 104 : 140 }} className={`px-1 text-[13px] font-bold text-muted ${isNumber(c) && i ? 'text-right' : ''}`}>{c.label}</Text>)}</View>
      {report.rows.slice(0, 200).map((r: Row, n: number) => <View key={n} className='flex-row border-b border-line py-2.5'>{columns.map((c, i) => <Text key={c.key} style={{ width: i ? 104 : 140 }} className={`px-1 text-[14px] text-ink ${i ? '' : 'font-bold'} ${isNumber(c) && i ? 'text-right' : ''}`}>{cell(r[c.key], c.money)}</Text>)}</View>)}
      {report.rows.length > 200 && <Small className='py-3'>The first 200 of {report.rows.length} rows. The Excel file has all of them.</Small>}
    </View></ScrollView>
  )
}
export default function Reports() {
  const range = useRange('month')
  const [name, setName] = useState('daily')
  const list = useLoad('/reports')
  const path = `/reports/run${query({ name, from: range.from, to: range.to })}`
  const loaded = useLoad(range.ready ? path : '')
  const pull = usePull(loaded.refresh)
  const { busy, act } = useAct()
  const file = (format: 'xlsx' | 'pdf') => act(() => shareFromServer(`${path}&format=${format}`, `${name}-${range.from}-${range.to}.${format}`, format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
  return (
    <Module name='reports'>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100, gap: 12 }}>
        <Loaded from={list} rows={1}>{(d: Row) => <Select label='Report' value={name} onChange={setName} options={(d.reports as Row[]).map((r) => [r.key, `${r.group}: ${TITLES[r.key] ?? r.key}`])} />}</Loaded>
        <RangePick range={range} />
        <View className='flex-row gap-2'><Button small grow kind='plain' icon='share-outline' label='Excel' disabled={busy || !range.ready} onPress={() => { file('xlsx') }} /><Button small grow kind='plain' icon='share-outline' label='PDF' disabled={busy || !range.ready} onPress={() => { file('pdf') }} /></View>
        <Loaded from={loaded}>{({ report }: any) => (
          <><Text className='mt-2 text-[19px] font-extrabold text-brown'>{report.title}</Text>
            {!report.rows.length ? <Empty icon='bar-chart-outline'>Nothing in this period.</Empty> : <>
              {TIME[name] && <Card><Columns name={report.title} rows={report.rows.slice(-60)} value={TIME[name]} show={money} /></Card>}
              {PARTS[name] && report.rows[0][PARTS[name]] !== undefined && <Card><Bars rows={report.rows.slice(0, 10)} value={PARTS[name]} show={report.columns.find((c: Row) => c.key === PARTS[name])?.money ? money : num} />{report.rows.length > 10 && <Small className='mt-3'>The first 10. All of them are in the table.</Small>}</Card>}
              <Card><ReportTable report={report} /></Card></>}
            {report.note ? <Small>{report.note}</Small> : null}</>
        )}</Loaded>
      </ScrollView>
    </Module>
  )
}
