import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Module } from '@/features/guard'
import { post, type Row } from '@/lib/api'
import { amountOf, day, money, num, round2, when } from '@/lib/format'
import { changed, useAct, useAll, useLoad, usePages } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Card, Empty, Facts, IconButton, Loaded, Small, Stat, Tabs, Title } from '@/ui/base'
import { FormSheet, Input, Select, type Field } from '@/ui/form'
import { List, usePull } from '@/ui/list'
import { ask, Sheet } from '@/ui/sheet'
import { toast } from '@/ui/toast'

const CATEGORIES = ['Vegetables', 'Fruits', 'Dairy', 'Meat', 'Seafood', 'Grains', 'Spices', 'Beverages', 'Packaging', 'Cleaning Supplies', 'Other']
const MOVES: [string, string][] = [['opening', 'Opening stock'], ['stock_in', 'Stock in'], ['return', 'Came back'], ['stock_out', 'Stock out'], ['wastage', 'Wastage'], ['damaged', 'Damaged'], ['expired', 'Expired'], ['adjustment', 'Correction (+ or −)']]
const TYPES: [string, string][] = [...MOVES, ['purchase', 'Purchase'], ['sale', 'Used by a dish'], ['sale_reversal', 'Returned from a cancelled dish'], ['transfer', 'Moved'], ['count', 'Stock count']]
const low = (r: Row) => r.reorderLevel > 0 && r.currentStock <= r.reorderLevel

function Alerts() {
  const can = useCan()
  const manage = can('inventory.manage')
  const alerts = useLoad('/stock/alerts', 60000)
  const lost = useLoad('/stock/cancelled')
  const { busy, act } = useAct()
  const pull = usePull(changed)
  const save = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await changed() }, done)
  return (
    <ScrollView refreshControl={pull} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <Loaded from={alerts}>{(d: Row) => <>
        <View className='flex-row gap-3'><Stat icon='trending-down-outline' label='Running low' value={d.low.length} /><Stat icon='hourglass-outline' label='Expiring soon' value={d.expiring.length} /></View>
        <Title>Running low</Title>
        {d.low.length ? <Card><Facts rows={d.low.map((r: Row): [string, string] => [r.name, `${amountOf(r.currentStock, r.unit)} left, limit ${amountOf(r.reorderLevel, r.unit)}`])} /></Card> : <Empty icon='checkmark-circle-outline'>Nothing is running low.</Empty>}
        <Title>Expiring soon</Title>
        {!d.expiring.length && <Empty icon='checkmark-circle-outline'>Nothing expires soon.</Empty>}
        {d.expiring.map((r: Row) => <Card key={r.id} className='mb-2'><View className='flex-row items-center gap-3'><View className='flex-1'><Text className='text-[16px] font-bold text-ink'>{r.name}</Text><Small>{amountOf(r.quantity, r.unit)} · {day(r.expiryDate)}</Small></View><Badge value={r.daysLeft < 0 ? 'Expired' : r.daysLeft === 0 ? 'Today' : `${r.daysLeft} days`} tone={r.daysLeft <= 1 ? 'bad' : 'wait'} /></View>
          {manage && <View className='mt-2 flex-row'><Button small kind='danger' label='Throw away' disabled={busy} onPress={async () => { const reason = await ask({ title: `Throw away ${amountOf(r.quantity, r.unit)} of ${r.name}?`, reason: 'Note', yes: 'Throw away', danger: true }); if (reason) save('/stock/move', { itemId: r.itemId, batchId: r.id, type: 'expired', quantity: r.quantity, reason }, 'Saved') }} /></View>}</Card>)}
      </>}</Loaded>
      <Title>Cancelled after cooking began</Title><Small className='mb-2'>Their ingredients count as used. Give them back only if they can really still be used.</Small>
      <Loaded from={lost} rows={1}>{(d: Row) => (d.items.length ? d.items.map((r: Row) => <Card key={r.id} className='mb-2'><Text className='text-[16px] font-bold text-ink'>{r.quantity} × {r.name}</Text><Small>{r.orderNumber}: {r.cancelReason} · {when(r.createdAt)}</Small>{manage && <View className='mt-2 flex-row'><Button small kind='plain' label='Give back to stock' disabled={busy} onPress={() => { save('/stock/return-cancelled', { orderItemId: r.id }, 'Given back to stock') }} /></View>}</Card>) : <Empty>None in the last 3 days.</Empty>)}</Loaded>
    </ScrollView>
  )
}

/** Writes what is really on the shelf. Left empty means: not counted. */
function Count() {
  const items = useAll('/ingredients')
  const [counted, setCounted] = useState<Record<string, string>>({})
  const [result, setResult] = useState<Row | null>(null)
  const { busy, act } = useAct()
  const rows = items.rows.filter((i) => i.isActive)
  const filled = Object.entries(counted).filter(([, v]) => v.trim() !== '')
  const wrong = filled.some(([, v]) => !(Number(v) >= 0))
  const save = async () => {
    if (!(await ask({ title: `Save the count of ${filled.length} ingredient${filled.length === 1 ? '' : 's'}?`, text: 'The stock is set to what you counted. Every difference is written down.', yes: 'Save the count' }))) return
    act(async () => { setResult(await post('/stock/count', { counts: filled.map(([itemId, v]) => ({ itemId, counted: Number(v) })) })); setCounted({}); await changed() }, 'The count is saved')
  }
  return (
    <View className='flex-1'>
      <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={{ padding: 16 }}><Small className='mb-3'>Write what is really on the shelf. Items you leave empty are not changed.</Small>
        <Loaded from={items}>{() => (rows.length ? rows.map((i) => <View key={i.id} className='mb-2 flex-row items-center gap-3 rounded-2xl bg-white p-3'><View className='flex-1'><Text className='text-[15px] font-bold text-ink'>{i.name}</Text><Small>Should be {amountOf(i.currentStock, i.unit)}</Small></View><View className='w-32'><Input label={`Counted ${i.name} in ${i.unit}`} keyboard='decimal-pad' placeholder={i.unit} value={counted[i.id] ?? ''} onChange={(v) => setCounted({ ...counted, [i.id]: v })} /></View></View>) : <Empty>No ingredients yet.</Empty>)}</Loaded>
      </ScrollView>
      <View className='border-t border-line bg-white p-4'><Button label={filled.length ? `Save ${filled.length} counted` : 'Nothing counted yet'} disabled={!filled.length || wrong} busy={busy} onPress={save} /></View>
      {result && <Sheet title={`Count ${result.number} saved`} onClose={() => setResult(null)}>{result.differences.length ? <Facts rows={result.differences.map((d: Row): [string, string] => [d.name, `${amountOf(d.before, d.unit)} → ${amountOf(d.counted, d.unit)} (${d.difference > 0 ? '+' : ''}${amountOf(d.difference, d.unit)})`])} /> : <Empty icon='checkmark-circle-outline'>Everything matched.</Empty>}</Sheet>}
    </View>
  )
}

function Item({ item, onClose, onForm }: { item: Row; onClose: () => void; onForm: (kind: 'item' | 'move' | 'transfer', row: Row) => void }) {
  const can = useCan()
  const manage = can('inventory.manage')
  const batches = useLoad(`/stock/batches?itemId=${item.id}`)
  const moves = usePages('/stock/movements', { itemId: item.id })
  const { busy, act } = useAct()
  return (
    <Sheet title={item.name} onClose={onClose} footer={manage && <View className='flex-row gap-3'><Button grow kind='plain' label='Edit' onPress={() => onForm('item', item)} /><Button grow label='Change stock' onPress={() => onForm('move', item)} /></View>}>
      <Facts rows={[['In stock', <View key='s' className='items-end gap-1'><Text className='text-[17px] font-extrabold text-ink'>{amountOf(item.currentStock, item.unit)}</Text>{low(item) && <Badge value='Low' tone='bad' />}</View>], ['Average cost', `${money(round2(item.unitCost * item.unitsPerPurchase))} per ${item.purchaseUnit}`], ['Value', money(item.value)], ['Warn at', amountOf(item.reorderLevel, item.unit)], ['Code', item.sku], ['Category', item.category], ['Supplier', item.supplier], ['Stored in', item.location], ['Description', item.description]]} />
      <Title>Batches</Title>
      <Loaded from={batches} rows={1}>{(d: Row) => (d.batches.length ? d.batches.map((b: Row) => <View key={b.id} className='flex-row items-center border-b border-line py-2.5'><View className='flex-1'><Text className='text-[15px] font-bold text-ink'>{b.batchNo || 'No number'}: {amountOf(b.quantity, item.unit)}</Text><Small>Expiry {day(b.expiryDate)} · {b.location ?? 'no place'} · {num(b.unitCost)} / {item.unit}</Small></View>{manage && <Button small kind='plain' label='Move' onPress={() => onForm('transfer', { ...b, unit: item.unit, itemName: item.name })} />}</View>) : <Empty>No stock.</Empty>)}</Loaded>
      <Title>Last movements</Title>
      {moves.rows.slice(0, 10).map((m) => <View key={m.id} className='flex-row border-b border-line py-2.5'><View className='flex-1'><Text className='text-[14px] font-semibold text-ink'>{TYPES.find(([k]) => k === m.type)?.[1]}</Text><Small>{[m.reason, when(m.createdAt), m.staffName || 'Automatic'].filter(Boolean).join(' · ')}</Small></View><Text className='text-[15px] font-bold' style={{ color: m.quantity < 0 ? '#B3261E' : '#1F6B25' }}>{m.quantity > 0 ? '+' : ''}{amountOf(m.quantity, item.unit)}</Text></View>)}
      {moves.ready && !moves.rows.length && <Empty>No movements yet.</Empty>}
      {manage && <View className='mt-4'><Button small kind='danger' label='Stop using this ingredient' disabled={busy} onPress={async () => { if (await ask({ title: `Stop using ${item.name}?`, text: 'Its history stays.', yes: 'Stop using', danger: true }) && await act(async () => { await post('/ingredients/remove', { id: item.id }); await changed() }, 'Saved')) onClose() }} /></View>}
    </Sheet>
  )
}

export default function Stock() {
  const can = useCan()
  const manage = can('inventory.manage')
  const params = useLocalSearchParams<{ tab?: string }>()
  const [tab, setTab] = useState(params.tab ?? 'items')
  const [category, setCategory] = useState('')
  const [type, setType] = useState('')
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<{ kind: 'item' | 'move' | 'transfer' | 'place'; row?: Row } | null>(null)
  const places = useAll('/locations')
  const suppliers = useAll(can('purchase.view') ? '/suppliers' : '')
  const placeOptions = places.rows.filter((p) => p.isActive).map((p): [string, string] => [p.id, p.name])
  const saved = async () => { await changed(); setOpen(null) }
  const itemFields: Field[] = [
    { name: 'name', label: 'Name', required: true }, { name: 'sku', label: 'Code (SKU)', required: true }, { name: 'category', label: 'Category', type: 'select', required: true, options: CATEGORIES }, { name: 'unit', label: 'Counted in', type: 'select', required: true, options: [['g', 'Grams (g)'], ['ml', 'Millilitres (ml)'], ['piece', 'Pieces']], hint: 'Recipes use this unit.' },
    { name: 'purchaseUnit', label: 'Bought in', required: true, placeholder: 'kg, litre, box' }, { name: 'unitsPerPurchase', label: 'One of these holds', type: 'number', min: 0.001, required: true, hint: 'For example 1000 (g in a kg)' }, { name: 'reorderLevel', label: 'Warn at', type: 'number', min: 0, start: 0 }, { name: 'minStock', label: 'Minimum', type: 'number', min: 0, start: 0 }, { name: 'maxStock', label: 'Maximum', type: 'number', min: 0 },
    { name: 'locationId', label: 'Stored in', type: 'select', options: [['', 'Not set'], ...placeOptions] }, { name: 'supplierId', label: 'Usual supplier', type: 'select', options: [['', 'Not set'], ...suppliers.rows.map((s): [string, string] => [s.id, s.name])] }, { name: 'description', label: 'Description', type: 'area' },
  ]
  const comesIn = (v: Row) => ['opening', 'stock_in', 'return'].includes(v.type)
  const row = form?.row
  return (
    <Module name='stock' actions={manage && <IconButton icon='add-circle' label={tab === 'places' ? 'Add a storage place' : 'Add an ingredient'} onPress={() => setForm({ kind: tab === 'places' ? 'place' : 'item' })} />}>
      <View className='px-4 pt-3'><Tabs value={tab} onChange={setTab} tabs={[['items', 'Raw materials'], ['alerts', 'Alerts'], ['moves', 'History'], ...(manage ? [['count', 'Stock count'] as [string, string]] : []), ['places', 'Storage places']]} /></View>
      {tab === 'items' && <List path='/ingredients' params={{ category, is_active: 'true' }} search='Name or code' empty='No ingredients yet. Add the first one, then its opening stock.' onOpen={setOpen} filters={<View className='flex-row'><Select compact label='Category' value={category} onChange={setCategory} options={[['', 'All categories'], ...CATEGORIES]} /></View>}
        line={(r) => ({ title: r.name, sub: `${r.sku} · ${r.category}${r.location ? ` · ${r.location}` : ''}`, right: amountOf(r.currentStock, r.unit), rightSub: money(r.value), badge: low(r) || r.nextExpiry ? <>{low(r) && <Badge value='Low' tone='bad' />}{r.nextExpiry && <Badge value={`Expiry ${day(r.nextExpiry)}`} tone='off' />}</> : undefined })} />}
      {tab === 'moves' && <List path='/stock/movements' params={{ type }} search='Ingredient or reason' empty='No movements yet.' filters={<View className='flex-row'><Select compact label='Kind' value={type} onChange={setType} options={[['', 'All kinds'], ...TYPES]} /></View>}
        line={(r) => ({ title: r.name, sub: `${TYPES.find(([k]) => k === r.type)?.[1]} · ${when(r.createdAt)} · ${r.staffName || 'Automatic'}`, more: r.reason, right: `${r.quantity > 0 ? '+' : ''}${amountOf(r.quantity, r.unit)}`, rightSub: `then ${amountOf(r.balanceAfter, r.unit)}` })} />}
      {tab === 'alerts' && <Alerts />}
      {tab === 'count' && manage && <Count />}
      {tab === 'places' && <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>{places.rows.map((p) => <Card key={p.id} onPress={manage ? () => setForm({ kind: 'place', row: p }) : undefined} label={p.name}><View className='flex-row items-center justify-between'><Text className='text-[16px] font-bold text-ink'>{p.name}</Text><Badge value={p.isActive ? 'active' : 'Not used'} /></View></Card>)}{!places.rows.length && <Empty>No storage places yet, for example fridge, freezer or dry store.</Empty>}</ScrollView>}
      {open && !form && <Item item={open} onClose={() => setOpen(null)} onForm={(kind, r) => setForm({ kind, row: r })} />}
      {form?.kind === 'item' && <FormSheet title={row ? 'Edit ingredient' : 'Add an ingredient'} value={row} fields={itemFields} onClose={() => setForm(null)} onSave={async (v) => { await post('/ingredients', { ...v, isActive: true }); await saved() }} />}
      {form?.kind === 'move' && <FormSheet title={`Change stock: ${row!.name}`} onClose={() => setForm(null)} onSave={async (v) => { await post('/stock/move', { ...v, unitCost: comesIn(v) && v.cost ? Number(v.cost) / row!.unitsPerPurchase : null, itemId: row!.id }); await saved() }}
        fields={[{ name: 'type', label: 'What happened', type: 'select', required: true, options: MOVES, start: row!.currentStock ? '' : 'opening' }, { name: 'quantity', label: `Amount in ${row!.unit === 'piece' ? 'pieces' : row!.unit}`, type: 'number', required: true }, { name: 'reason', label: 'Reason', required: true }, { name: 'cost', label: `Cost per ${row!.purchaseUnit}`, type: 'number', min: 0, hint: 'Empty: the average cost', show: comesIn }, { name: 'batchNo', label: 'Batch number', show: comesIn }, { name: 'expiry', label: 'Expiry date', type: 'date', show: comesIn }, { name: 'locationId', label: 'Stored in', type: 'select', options: [['', 'Usual place'], ...placeOptions], show: comesIn }]} />}
      {form?.kind === 'transfer' && <FormSheet title={`Move ${row!.itemName}`} save='Move' value={{ quantity: row!.quantity }} onClose={() => setForm(null)} onSave={async (v) => { await post('/stock/transfer', { locationId: v.locationId, quantity: v.quantity, reason: v.reason, batchId: row!.id }); await saved(); toast('Moved') }}
        fields={[{ name: 'locationId', label: 'To', type: 'select', required: true, options: placeOptions.filter(([k]) => k !== row!.locationId) }, { name: 'quantity', label: `Amount in ${row!.unit}`, type: 'number', min: 0.001, max: row!.quantity, required: true }, { name: 'reason', label: 'Reason', required: true }]} />}
      {form?.kind === 'place' && <FormSheet title={row ? 'Storage place' : 'Add a storage place'} value={row ?? { isActive: true }} onClose={() => setForm(null)} onSave={async (v) => { await post('/locations', { id: v.id, name: v.name, isActive: v.isActive }); await changed() }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'isActive', label: 'In use', type: 'check' }]} />}
    </Module>
  )
}
