import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { tap } from '@/lib/feel'
import { day, money, today, words } from '@/lib/format'
import { changed, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Call, Card, Facts, IconButton, Small, Tabs, Title } from '@/ui/base'
import { FormSheet, Label, Select, type Field } from '@/ui/form'
import { List } from '@/ui/list'
import { ask, Sheet } from '@/ui/sheet'

/** The sittings of the website: website-next/src/config/restaurant.js. The server checks opening times and free tables. */
const SITTINGS = [[11 * 60, 14 * 60 + 30], [17 * 60, 21 * 60 + 30]]
const SLOTS = SITTINGS.flatMap(([a, b]) => Array.from({ length: (b - a) / 30 + 1 }, (_, i) => a + i * 30)).map((m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function Month({ chosen, onChoose }: { chosen: string; onChoose: (d: string) => void }) {
  const [month, setMonth] = useState(chosen.slice(0, 7))
  const { data } = useLoad(`/reservations/month?month=${month}`, 60000)
  const [y, m] = month.split('-').map(Number)
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const go = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7))
  return (
    <Card>
      <View className='mb-1 flex-row items-center justify-between'><IconButton icon='chevron-back' label='Previous month' onPress={() => go(-1)} /><Text className='text-[17px] font-extrabold text-brown'>{MONTHS[m - 1]} {y}</Text><IconButton icon='chevron-forward' label='Next month' onPress={() => go(1)} /></View>
      <View className='flex-row flex-wrap'>
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <Text key={d} style={{ width: `${100 / 7}%` }} className='pb-1 text-center text-[12px] font-bold text-muted'>{d}</Text>)}
        {Array.from({ length: blanks }, (_, i) => <View key={`b${i}`} style={{ width: `${100 / 7}%` }} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`
          const booked = data?.days.find((x: Row) => String(x.day).slice(0, 10) === d)
          const on = d === chosen
          return <Pressable key={d} accessibilityRole='button' accessibilityState={{ selected: on }} accessibilityLabel={`${day(d)}, ${booked?.bookings ?? 0} bookings`} onPress={() => { tap(); onChoose(d) }} style={{ width: `${100 / 7}%` }} className={`h-12 items-center justify-center rounded-2xl ${on ? 'bg-burgundy' : ''}`}><Text className={`text-[15px] ${on ? 'font-extrabold text-white' : d === today() ? 'font-extrabold text-burgundy' : 'text-ink'}`}>{i + 1}</Text>{booked ? <Text className={`text-[11px] font-bold ${on ? 'text-white' : 'text-burgundy'}`}>{booked.bookings}</Text> : null}</Pressable>
        })}
      </View>
    </Card>
  )
}
/** Free tables for the chosen day, time and number of guests. */
function TablePick({ v, set }: { v: Row; set: (more: Row) => void }) {
  const ready = /^\d{4}-\d{2}-\d{2}$/.test(v.date) && v.time && Number(v.guests) > 0
  const { data, error } = useLoad(ready ? `/reservations/tables?date=${v.date}&time=${encodeURIComponent(v.time)}&guests=${v.guests}&except=${v.id ?? ''}&durationMins=${v.durationMins ?? ''}` : '')
  const free = (data?.tables ?? []) as Row[]
  return <View className='mb-4'><Label>Table</Label><Select label='Table' value={v.tableId ?? ''} onChange={(tableId) => set({ tableId })} options={[['', 'Choose later'], ...(v.tableId && !free.some((t) => t.id === v.tableId) ? [[v.tableId, `Table ${v.tableNumber}`] as [string, string]] : []), ...free.map((t): [string, string] => [t.id, `${t.tableNumber} · ${t.capacity} seats${t.tableName ? ` · ${t.tableName}` : ''}`])]} /><Small className='mt-1'>{error || (!ready ? 'Choose the day, time and guests first.' : data && !free.length ? 'No table is free then.' : 'Only tables that are free at that time.')}</Small></View>
}

export default function Bookings() {
  const can = useCan()
  const manage = can('reservations.manage')
  const [tab, setTab] = useState('day')
  const [date, setDate] = useState(today())
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<Row | null>(null)
  const { busy, act } = useAct()
  const n = useLoad('/reservations/counts', 60000).data
  const change = async (path: string, body: Row, done: string) => { let bill = ''; if (await act(async () => { bill = (await post(path, body)).billId ?? ''; await changed() }, done)) { setOpen(null); if (bill && can('orders.view')) router.push(`/staff/order/${bill}`) } }
  const fields: Field[] = form ? [{ name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone', type: 'tel', required: true }, { name: 'date', label: 'Day', type: 'date', required: true, min: form.id ? undefined : today() }, { name: 'time', label: 'Time', type: 'select', required: true, options: [...new Set([...SLOTS, ...(form.time ? [form.time as string] : [])])].map((t) => [t, t]) }, { name: 'guests', label: 'Guests', type: 'number', required: true, min: 1, max: 100, whole: true },
    ...(form.id ? [] : [{ name: 'source', label: 'Booked by', type: 'select', options: [['phone', 'Phone'], ['walk_in', 'Walk-in']] } as Field]), { name: 'occasion', label: 'Occasion' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'specialRequests', label: 'Special instructions', type: 'area' }, { name: 'advancePaid', label: 'Advance payment', type: 'number', min: 0, start: 0 }, { name: 'advanceMethod', label: 'Advance paid by', type: 'select', options: [['', 'No advance'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']] }] : []
  const paid = open ? open.advancePaid + (open.preOrderPayment ? open.preOrderTotal : 0) : 0
  return (
    <Module name='bookings' actions={manage && <IconButton icon='add-circle' label='New booking' onPress={() => setForm({ date: tab === 'day' && date >= today() ? date : today(), guests: 2, source: 'phone' })} />}>
      <List path='/reservations' everyMs={30000} search='Name, phone or email' empty={tab === 'day' ? 'No bookings on this day.' : 'No bookings here.'} onOpen={setOpen} params={tab === 'day' ? { from: date, to: date } : tab === 'all' ? {} : { status: tab }}
        top={<View className='gap-3'><Tabs value={tab} onChange={setTab} tabs={[['day', 'Calendar'], ['Pending', 'Pending', n?.pending], ['Confirmed', 'Confirmed', n?.confirmed], ['Seated', 'Seated'], ['Completed', 'Completed', n?.completed], ['Cancelled', 'Cancelled', n?.cancelled], ['No Show', 'No show'], ['all', 'All', n?.total]]} />{tab === 'day' && <><Month chosen={date} onChoose={setDate} /><Title>{day(date)}</Title></>}</View>}
        line={(r) => ({ title: r.name, sub: `${r.time} · ${day(r.startsAt ?? r.date)} · ${r.guests} guests`, more: [r.tableNumber ? `Table ${r.tableNumber}` : 'Table not chosen', r.occasion].filter(Boolean).join(' · '), right: r.advancePaid > 0 ? money(r.advancePaid) : undefined, rightSub: r.advancePaid > 0 ? 'advance' : undefined, badge: <Badge value={r.status} /> })} />
      {open && <Sheet title={`${open.name}, ${open.time}`} onClose={() => setOpen(null)}>
        <Facts rows={[['Status', <Badge key='s' value={open.status} />], ['Day', day(open.startsAt ?? open.date)], ['Guests', open.guests], ['Table', open.tableNumber || 'Not chosen'], ['Phone', open.phone && <Call phone={open.phone} />], ['Email', open.email], ['Occasion', open.occasion], ['Special instructions', open.specialRequests], ['Booked by', words(open.source)], ['Advance', open.advancePaid > 0 && `${money(open.advancePaid)} ${words(open.advanceMethod)}`],
          ['Ordered in advance', open.preOrderedItems?.length > 0 && `${open.preOrderedItems.map((i: Row) => `${i.quantity} × ${i.name}`).join(', ')}: ${money(open.preOrderTotal)}, ${open.preOrderPayment ? 'paid online' : 'not paid'}`]]} />
        <View className='mt-4 gap-2'>
          {manage && open.status === 'Pending' && <Button label='Confirm' busy={busy} onPress={() => change('/reservations/status', { id: open.id, status: 'Confirmed' }, 'Booking confirmed')} />}
          {manage && open.status === 'Confirmed' && <Button label={open.tableId ? 'Guests are here' : 'Choose a table first'} disabled={!open.tableId} busy={busy} onPress={() => change('/reservations/seat', { id: open.id }, 'Guests are seated')} />}
          {manage && open.status === 'Seated' && <Button label='Visit is over' busy={busy} onPress={() => change('/reservations/status', { id: open.id, status: 'Completed' }, 'Saved')} />}
          {open.billId && can('orders.view') && <Button kind='plain' label='Open the bill' onPress={() => { setOpen(null); router.push(`/staff/order/${open.billId}`) }} />}
          {manage && ['Pending', 'Confirmed'].includes(open.status) && <>
            <View className='flex-row gap-2'><Button grow kind='plain' label='Change' onPress={() => { setForm({ ...open, date: (open.startsAt ? new Date(Date.parse(open.startsAt) + 330 * 60000).toISOString() : open.date).slice(0, 10), guests: parseInt(open.guests, 10) }); setOpen(null) }} /><Button grow kind='plain' label='No show' disabled={busy} onPress={async () => { if (await ask({ title: 'Did the guests not come?', yes: 'No show' })) change('/reservations/status', { id: open.id, status: 'No Show' }, 'Saved') }} /></View>
            <Button kind='danger' label='Cancel booking' disabled={busy} onPress={async () => { if (await ask({ title: 'Cancel this booking?', text: paid > 0 ? 'Something is already paid. Remember to give it back.' : undefined, yes: 'Cancel the booking', danger: true })) change('/reservations/status', { id: open.id, status: 'Cancelled' }, 'Booking cancelled') }} /></>}
        </View></Sheet>}
      {form && <FormSheet title={form.id ? 'Change booking' : 'New booking'} value={form} fields={fields} onClose={() => setForm(null)} onSave={async (v) => { await post('/reservations', { ...v, source: ['phone', 'walk_in', 'website'].includes(v.source) ? v.source : 'phone', email: v.email ?? '', advancePaid: v.advancePaid || 0 }); setDate(v.date); await changed() }}>{(v, set) => <TablePick v={v} set={set} />}</FormSheet>}
    </Module>
  )
}
