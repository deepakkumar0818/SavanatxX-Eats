import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { useCart } from '@/lib/cart'
import { tap } from '@/lib/feel'
import { ago, money, words } from '@/lib/format'
import { changed, useAct, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Empty, Facts, IconButton, Loaded, Small, Tabs, Title } from '@/ui/base'
import { FormSheet, Label, Select, type Field } from '@/ui/form'
import { usePull } from '@/ui/list'
import { ask, Sheet } from '@/ui/sheet'
import { shadow } from '@/ui/theme'

const LOOK: Record<string, [back: string, line: string, ink: string]> = { available: ['#EDF7EE', '#4CAF50', '#1F6B25'], occupied: ['#F8E9E6', '#8F1D1D', '#8F1D1D'], reserved: ['#E7EEF8', '#3F6FB0', '#234E86'], cleaning: ['#FEF3DC', '#F5A623', '#8A5300'], maintenance: ['#ECE8E2', '#A2978B', '#5B524B'] }
const stateOf = (t: Row) => (t.billId || t.mergedInto ? 'occupied' : t.status)
const PLACES: [string, string][] = [['indoor', 'Indoor'], ['outdoor', 'Outdoor'], ['balcony', 'Balcony'], ['private', 'Private room'], ['rooftop', 'Rooftop']]
const TABLE: Field[] = [{ name: 'tableNumber', label: 'Table number', required: true }, { name: 'tableName', label: 'Name' }, { name: 'capacity', label: 'Seats', type: 'number', min: 1, max: 20, whole: true, required: true }, { name: 'location', label: 'Place', type: 'select', required: true, options: PLACES, start: 'indoor' }, { name: 'description', label: 'Description', type: 'area' }]

function Table({ t, all, waiters, onClose }: { t: Row; all: Row[]; waiters: Row[]; onClose: () => void }) {
  const can = useCan()
  const { busy, act } = useAct()
  const [form, setForm] = useState<'join' | 'details' | 'edit' | ''>('')
  // Description and place are only in the list for managers
  const full = useLoad(can('tables.manage') ? '/api/table/list' : '')
  const own = full.data?.data.find((x: Row) => x._id === t.id)
  const change = (path: string, body: Row, done = 'Saved') => act(async () => { await post(path, body); await changed() }, done)
  const go = (path: string) => { onClose(); router.navigate(`/staff${path}` as any) }
  return (
    <Sheet title={`Table ${t.tableNumber}`} onClose={onClose}>
      <Facts rows={[['Status', <Badge key='s' value={stateOf(t)} />], ['Name', t.tableName], ['Seats', t.capacity], ['Kind', t.tableType], ['Floor', [t.floor, t.section].filter(Boolean).join(', ')], ['Joined to', t.mergedInto && `Table ${t.mergedNumber}`], ['Bill', t.billId && `${t.orderNumber}: ${money(t.total)}`], ['Guests', t.guests], ['Here for', t.billId && ago(t.occupiedSince)], ['Next booking', t.nextBooking && `${t.nextBooking.time}, ${t.nextBooking.name}`]]} />
      {can('tables.service') && <View className='mt-3'><Label>Waiter</Label><Select label='Waiter' value={t.waiterId ?? ''} onChange={(waiterId) => { change('/floor/waiter', { tableId: t.id, waiterId }) }} options={[['', 'Nobody'], ...waiters.map((w): [string, string] => [w.id, w.name])]} /></View>}
      <View className='mt-4 gap-2.5'>
        {!t.mergedInto && t.status !== 'maintenance' && t.isActive && can('orders.create') && <Button icon='add' label={t.billId ? 'Add dishes' : 'Take an order'} onPress={() => { useCart.getState().begin({ tableId: t.id }); go('/pos') }} />}
        {t.billId && can('orders.view') && <Button kind='plain' icon='receipt-outline' label='Open the bill' onPress={() => go(`/order/${t.billId}`)} />}
        <View className='flex-row flex-wrap gap-2'>
          {can('tables.service') && !t.billId && !t.mergedInto && ['available', 'reserved', 'cleaning', 'maintenance'].filter((s) => s !== t.status).map((s) => <Button key={s} small kind='plain' disabled={busy} label={s === 'available' ? 'Free and clean' : words(s)} onPress={() => { change('/floor/status', { tableId: t.id, status: s }) }} />)}
          {can('orders.edit') && !t.mergedInto && <Button small kind='plain' label='Join to another table' onPress={() => setForm('join')} />}
          {can('orders.edit') && t.mergedInto && <Button small kind='plain' disabled={busy} label='Separate' onPress={async () => { if (await ask({ title: 'Separate this table?', text: 'Its dishes stay on the shared bill.', yes: 'Separate' })) change('/floor/separate', { tableId: t.id }) }} />}
          {can('tables.manage') && <><Button small kind='plain' icon='qr-code-outline' label='QR code' onPress={() => go(`/qr?table=${t.id}`)} /><Button small kind='plain' label='Floor and kind' onPress={() => setForm('details')} />{own && <Button small kind='plain' icon='create-outline' label='Edit' onPress={() => setForm('edit')} />}
            <Button small kind='plain' disabled={busy} label={t.isActive ? 'Switch off' : 'Switch on'} onPress={() => { change('/api/table/toggle', { tableId: t.id }) }} />
            <Button small kind='danger' disabled={busy} label='Delete' onPress={async () => { if (await ask({ title: `Delete Table ${t.tableNumber}?`, text: 'Its QR code stops working. To close it for a while, use Switch off.', yes: 'Delete', danger: true }) && await change('/api/table/delete', { tableId: t.id }, 'Table deleted')) onClose() }} /></>}
        </View>
      </View>
      {form === 'join' && <FormSheet title={`Join table ${t.tableNumber}`} save='Join' onClose={() => setForm('')} onSave={async (v) => { await post('/floor/join', { tableId: t.id, intoId: v.intoId }); await changed() }}
        fields={[{ name: 'intoId', label: 'To table', type: 'select', required: true, hint: 'Both share one bill, under the number of that table.', options: all.filter((x) => x.id !== t.id && !x.mergedInto && x.isActive && x.status !== 'maintenance').map((x) => [x.id, `${x.tableNumber}${x.billId ? ` · ${money(x.total)}` : ''}`]) }]} />}
      {form === 'details' && <FormSheet title={`Table ${t.tableNumber}`} value={t} onClose={() => setForm('')} onSave={async (v) => { await post('/floor/details', { id: t.id, floor: v.floor, section: v.section ?? '', tableType: v.tableType ?? '' }); await changed() }}
        fields={[{ name: 'floor', label: 'Floor', required: true }, { name: 'section', label: 'Section' }, { name: 'tableType', label: 'Kind of table', placeholder: 'Booth, high table …' }]} />}
      {form === 'edit' && <FormSheet title={`Edit Table ${t.tableNumber}`} value={own} fields={TABLE} onClose={() => setForm('')} onSave={async (v) => { await post('/api/table/update', { tableId: t.id, tableNumber: v.tableNumber, tableName: v.tableName, capacity: Number(v.capacity), location: v.location, description: v.description, features: own.features ?? [] }); await changed() }} />}
    </Sheet>
  )
}

export default function Floor() {
  const can = useCan()
  const { open } = useLocalSearchParams<{ open?: string }>()
  const floor = useLoad('/floor', 8000)
  const pull = usePull(floor.refresh)
  const { width } = useWindowDimensions()
  const [show, setShow] = useState('')
  const [chosen, setChosen] = useState('')
  const [adding, setAdding] = useState(false)
  // A scanned QR code opens its table
  useEffect(() => { if (open) { setChosen(open); router.setParams({ open: undefined }) } }, [open])
  const tile = (width - 32 - (Math.floor((width - 20) / 160) - 1) * 12) / Math.floor((width - 20) / 160)
  return (
    <Module name='floor' actions={<><IconButton icon='scan-outline' label='Scan the QR code of a table' onPress={() => router.push('/staff/scan')} />{can('tables.manage') && <IconButton icon='add-circle' label='Add a table' onPress={() => setAdding(true)} />}</>}>
      <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <Loaded from={floor}>{(data: any) => {
          const all = (data.tables as Row[]).filter((t) => t.isActive || can('tables.manage'))
          const live = all.filter((t) => t.isActive)
          const n = (s: string) => live.filter((t) => stateOf(t) === s).length
          const shown = all.filter((t) => (show === 'mine' ? t.waiterId === data.me : show === 'off' ? !t.isActive : !show || (t.isActive && stateOf(t) === show)))
          const table = all.find((t) => t.id === chosen)
          return (
            <>
              <Tabs value={show} onChange={setShow} tabs={[['', 'All', live.length], ...(data.me && live.some((t) => t.waiterId === data.me) ? [['mine', 'My tables', live.filter((t) => t.waiterId === data.me).length] as [string, string, number]] : []), ['available', 'Available', n('available')], ['occupied', 'Occupied', n('occupied')], ['reserved', 'Reserved', n('reserved')], ['cleaning', 'Cleaning', n('cleaning')], ['maintenance', 'Maintenance', n('maintenance')], ...(all.length > live.length ? [['off', 'Switched off', all.length - live.length] as [string, string, number]] : [])]} />
              {!shown.length && <Empty icon='restaurant-outline'>{all.length ? 'No table fits this filter.' : 'There are no tables yet.'}</Empty>}
              {[...new Set(shown.map((t) => t.floor || 'Tables'))].map((level) => (
                <View key={level}><Title>{level}</Title><View className='flex-row flex-wrap gap-3'>
                  {shown.filter((t) => (t.floor || 'Tables') === level).map((t) => {
                    const state = stateOf(t)
                    const [back, line, ink] = LOOK[state] ?? LOOK.maintenance
                    return (
                      <Pressable key={t.id} accessibilityRole='button' accessibilityLabel={`Table ${t.tableNumber}, ${t.isActive ? words(state) : 'switched off'}${t.calling ? ', is calling' : ''}`} onPress={() => { tap(); setChosen(t.id) }} style={[shadow, { width: tile, backgroundColor: back, borderColor: t.calling ? '#E53935' : line, opacity: t.isActive ? 1 : 0.5 }]} className={`min-h-[116px] rounded-3xl p-3.5 active:opacity-80 ${t.calling ? 'border-[3px]' : 'border'}`}>
                        <View className='flex-row items-center justify-between'><Text className='text-[22px] font-extrabold' style={{ color: ink }}>{t.tableNumber}</Text><Small>{t.capacity} seats</Small></View>
                        <Text className='text-[13px] font-bold' style={{ color: ink }}>{t.isActive ? (t.mergedInto ? `With ${t.mergedNumber}` : words(state)) : 'Switched off'}</Text>
                        {t.calling ? <Text className='mt-1 text-[13px] font-extrabold text-[#B3261E]'>Calling</Text> : null}
                        {t.billId ? <Text className='mt-auto text-[15px] font-extrabold text-ink'>{money(t.total)}<Text className='text-[12px] font-normal text-muted'> · {ago(t.occupiedSince)}</Text></Text> : t.nextBooking ? <Small className='mt-auto'>{t.nextBooking.time} {t.nextBooking.name}</Small> : null}
                        {t.waiter ? <Small>{t.waiter}</Small> : null}
                      </Pressable>
                    )
                  })}
                </View></View>
              ))}
              {table && <Table t={table} all={all} waiters={data.waiters} onClose={() => setChosen('')} />}
            </>
          )
        }}</Loaded>
      </ScrollView>
      {adding && <FormSheet title='Add a table' fields={TABLE} onClose={() => setAdding(false)} onSave={async (v) => { await post('/api/table/add', { ...v, capacity: Number(v.capacity), features: [] }); await changed() }} />}
    </Module>
  )
}
