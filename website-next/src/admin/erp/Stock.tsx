'use client'

import { useState } from 'react'
import { get, post, useLoad, type Row } from './api'
import { amountOf, day, money, num, when } from './format'
import { ask, Badge, Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Pick, Table, Tabs, useAct, useAll, useMe, useTab, useVersion, type Field } from './ui'

const CATEGORIES = ['Vegetables', 'Fruits', 'Dairy', 'Meat', 'Seafood', 'Grains', 'Spices', 'Beverages', 'Packaging', 'Cleaning Supplies', 'Other']
const MOVES: [string, string][] = [['opening', 'Opening stock'], ['stock_in', 'Stock in'], ['return', 'Came back'], ['stock_out', 'Stock out'], ['wastage', 'Wastage'], ['damaged', 'Damaged'], ['expired', 'Expired'], ['adjustment', 'Correction (+ or −)']]
const TYPES = [...MOVES, ['purchase', 'Purchase'], ['sale', 'Used by a dish'], ['sale_reversal', 'Returned from a cancelled dish'], ['transfer', 'Moved'], ['count', 'Stock count']] as [string, string][]

function Count({ onDone }: { onDone: () => void }) {
  const items = useAll('/ingredients')
  const [counted, setCounted] = useState<Record<string, string>>({})
  const [result, setResult] = useState<Row | null>(null)
  const { busy, act } = useAct()
  const rows = items.rows.filter((i) => i.isActive)
  const filled = Object.entries(counted).filter(([, v]) => v !== '')
  return (
    <section className='erp-card'>
      <h2>Stock count</h2>
      <p style={{ marginBottom: 12 }}>Write what is really on the shelf. Items you leave empty are not changed.</p>
      {rows.length === 0 ? <Empty>No ingredients yet.</Empty> : (
        <Table rows={rows} columns={[{ label: 'Ingredient', show: (r) => r.name }, { label: 'Expected', right: true, show: (r) => amountOf(r.currentStock, r.unit) }, { label: 'Counted', right: true, show: (r) => <span><input type='number' min='0' step='any' aria-label={`${r.name} counted, in ${r.unit}`} style={{ width: 120 }} value={counted[r.id] ?? ''} onChange={(e) => setCounted({ ...counted, [r.id]: e.target.value })} /> {r.unit}</span> }]} />
      )}
      <div className='erp-row' style={{ marginTop: 14 }}><button type='button' className='btn btn-primary' disabled={busy || !filled.length} onClick={() => act(async () => { setResult(await post('/stock/count', { counts: filled.map(([itemId, v]) => ({ itemId, counted: v })) })); setCounted({}); items.refresh(); onDone() })}>Save count of {filled.length}</button></div>
      {result && <Dialog title={`Count ${result.number} saved`} onClose={() => setResult(null)}>{result.differences.length ? <Table keyOf={(d) => d.name} rows={result.differences} columns={[{ label: 'Ingredient', show: (d) => d.name }, { label: 'Expected', right: true, show: (d) => amountOf(d.before, d.unit) }, { label: 'Counted', right: true, show: (d) => amountOf(d.counted, d.unit) }, { label: 'Difference', right: true, show: (d) => amountOf(d.difference, d.unit) }]} /> : <p>Everything matched.</p>}</Dialog>}
    </section>
  )
}

export default function Stock() {
  const { can } = useMe()
  const manage = can('inventory.manage')
  const [tab, setTab] = useTab('items')
  const [category, setCategory] = useState('')
  const [type, setType] = useState('')
  const [open, setOpen] = useState<Row | null>(null)
  const [form, setForm] = useState<{ kind: 'item' | 'move' | 'transfer' | 'place'; row?: Row } | null>(null)
  const { version, changed } = useVersion()
  const places = useAll('/locations')
  const suppliers = useAll(can('purchase.view') ? '/suppliers' : '')
  const alerts = useLoad(tab === 'alerts' ? '/stock/alerts' : '')
  const lost = useLoad(tab === 'alerts' ? '/stock/cancelled' : '')
  const batches = useLoad(open ? `/stock/batches?itemId=${open.id}` : '')
  const { busy, act } = useAct()
  const placeOptions = places.rows.filter((p) => p.isActive).map((p): [string, string] => [p.id, p.name])
  const reload = async () => { changed(); batches.refresh(); alerts.refresh(); lost.refresh(); if (open) { const { rows } = await get(`/ingredients?q=${encodeURIComponent(open.sku)}`); setOpen(rows.find((r: Row) => r.id === open.id) ?? null) } }
  const itemFields: Field[] = [
    { name: 'name', label: 'Name', required: true }, { name: 'sku', label: 'Code (SKU)', required: true }, { name: 'category', label: 'Category', type: 'select', required: true, options: CATEGORIES },
    { name: 'unit', label: 'Counted in', type: 'select', required: true, options: [['g', 'Grams (g)'], ['ml', 'Millilitres (ml)'], ['piece', 'Pieces']], hint: 'Recipes use this unit.' }, { name: 'purchaseUnit', label: 'Bought in', required: true, placeholder: 'kg, litre, box' },
    { name: 'unitsPerPurchase', label: 'One of these holds', type: 'number', min: 0.001, required: true, hint: 'For example 1000 (g in a kg)' }, { name: 'reorderLevel', label: 'Warn at', type: 'number', min: 0, start: 0 }, { name: 'minStock', label: 'Minimum', type: 'number', min: 0, start: 0 }, { name: 'maxStock', label: 'Maximum', type: 'number', min: 0 },
    { name: 'locationId', label: 'Stored in', type: 'select', options: [['', 'Not set'], ...placeOptions] }, { name: 'supplierId', label: 'Usual supplier', type: 'select', options: [['', 'Not set'], ...suppliers.rows.map((s): [string, string] => [s.id, s.name])] }, { name: 'description', label: 'Description', wide: true },
  ]
  return (
    <Page title='Stock' actions={manage && (tab === 'places' ? <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'place' })}>Add a storage place</button> : <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'item' })}>Add an ingredient</button>)}>
      <Tabs tabs={[['items', 'Ingredients'], ['alerts', 'Alerts'], ['moves', 'Movements'], ...(manage ? [['count', 'Stock count']] as [string, string][] : []), ['places', 'Storage places']]} value={tab} onChange={setTab} />
      {tab === 'items' && <List path='/ingredients' version={version} params={{ category, is_active: 'true' }} search='Name or code' empty='No ingredients yet. Add the first one, then its opening stock.' onOpen={setOpen} filters={<Pick label='Category' value={category} onChange={setCategory} options={CATEGORIES} />}
        columns={[{ label: 'Ingredient', show: (r) => <>{r.name}<small>{r.sku} · {r.category}</small></> }, { label: 'In stock', right: true, show: (r) => <span>{amountOf(r.currentStock, r.unit)} {r.reorderLevel > 0 && r.currentStock <= r.reorderLevel && <Badge value='Low' tone='bad' />}</span> }, { label: 'Next expiry', show: (r) => day(r.nextExpiry) }, { label: 'Stored in', show: (r) => r.location ?? '–' }, { label: 'Value', right: true, show: (r) => money(r.value) }]} />}
      {tab === 'moves' && <List path='/stock/movements' params={{ type }} search='Ingredient or reason' empty='No movements yet.' filters={<Pick label='Kind' value={type} onChange={setType} options={TYPES} />}
        columns={[{ label: 'Ingredient', show: (r) => <b>{r.name}</b> }, { label: 'What', show: (r) => <span>{TYPES.find(([k]) => k === r.type)?.[1]}<small>{r.reason}</small></span> }, { label: 'Amount', right: true, show: (r) => amountOf(r.quantity, r.unit) }, { label: 'After', right: true, show: (r) => amountOf(r.balanceAfter, r.unit) }, { label: 'When', show: (r) => <span>{when(r.createdAt)}<small>{r.staffName || 'Automatic'}</small></span> }]} />}
      {tab === 'count' && manage && <Count onDone={changed} />}
      {tab === 'places' && <section className='erp-card'>{places.rows.length === 0 ? <Empty>No storage places yet, for example fridge, freezer or dry store.</Empty> : <Table rows={places.rows} onOpen={manage ? (row) => setForm({ kind: 'place', row }) : undefined} columns={[{ label: 'Name', show: (r) => r.name }, { label: 'Used', show: (r) => (r.isActive ? 'Yes' : 'No longer') }]} />}</section>}
      {tab === 'alerts' && <div className='erp-grid'>
        <section className='erp-card'><h2>Running low</h2><Loaded from={alerts}>{({ low }) => (low.length ? <Table rows={low} columns={[{ label: 'Ingredient', show: (r) => <b>{r.name}</b> }, { label: 'Left', right: true, show: (r) => amountOf(r.currentStock, r.unit) }, { label: 'Warn at', right: true, show: (r) => amountOf(r.reorderLevel, r.unit) }]} /> : <Empty>Nothing is running low.</Empty>)}</Loaded></section>
        <section className='erp-card'><h2>Expiring soon</h2><Loaded from={alerts}>{({ expiring }) => (expiring.length ? <Table rows={expiring} columns={[{ label: 'Ingredient', show: (r) => <b>{r.name}</b> }, { label: 'Left', right: true, show: (r) => amountOf(r.quantity, r.unit) }, { label: 'Expiry', show: (r) => <span>{day(r.expiryDate)} <Badge value={r.daysLeft < 0 ? 'Expired' : r.daysLeft === 0 ? 'Today' : `${r.daysLeft} days`} tone={r.daysLeft <= 1 ? 'bad' : 'wait'} /></span> },
          ...(manage ? [{ label: '', show: (r: Row) => <button type='button' className='btn btn-secondary small' disabled={busy} onClick={async () => { const reason = await ask({ title: `Throw away ${amountOf(r.quantity, r.unit)} of ${r.name}?`, reason: 'Note', yes: 'Throw away', danger: true }); if (reason) { await act(() => post('/stock/move', { itemId: r.itemId, batchId: r.id, type: 'expired', quantity: r.quantity, reason }), 'Saved'); reload() } }}>Throw away</button> }] : [])]} /> : <Empty>Nothing expires soon.</Empty>)}</Loaded></section>
        <section className='erp-card'><h2>Cancelled after cooking began</h2><p style={{ marginBottom: 8 }}>Their ingredients count as used. Give them back only if they can really still be used.</p><Loaded from={lost}>{({ items }) => (items.length ? <Table rows={items} columns={[{ label: 'Dish', show: (r) => <span><b>{r.quantity} × {r.name}</b><small>{r.orderNumber}: {r.cancelReason}</small></span> }, { label: 'When', show: (r) => when(r.createdAt) },
          ...(manage ? [{ label: '', show: (r: Row) => <button type='button' className='btn btn-secondary small' disabled={busy} onClick={async () => { await act(() => post('/stock/return-cancelled', { orderItemId: r.id }), 'Given back to stock'); reload() }}>Give back</button> }] : [])]} /> : <Empty>None in the last 3 days.</Empty>)}</Loaded></section>
      </div>}

      {open && (
        <Dialog wide title={open.name} onClose={() => setOpen(null)}>
          <Facts rows={[['In stock', amountOf(open.currentStock, open.unit)], ['Average cost', `${money(Math.round(open.unitCost * open.unitsPerPurchase * 100) / 100)} per ${open.purchaseUnit}`], ['Value', money(open.value)], ['Warn at', amountOf(open.reorderLevel, open.unit)], ['Code', open.sku], ['Category', open.category], ['Supplier', open.supplier], ['Stored in', open.location], ['Description', open.description]]} />
          <h3>Batches</h3>
          <Loaded from={batches}>{({ batches: rows }) => (rows.length ? <Table rows={rows} columns={[{ label: 'Batch', show: (b) => <b>{b.batchNo || 'No number'}</b> }, { label: 'Left', right: true, show: (b) => amountOf(b.quantity, open.unit) }, { label: 'Expiry', show: (b) => day(b.expiryDate) }, { label: 'Stored in', show: (b) => b.location ?? '–' }, { label: 'Cost', right: true, show: (b) => `${num(b.unitCost)} / ${open.unit}` },
            ...(manage && placeOptions.length ? [{ label: '', show: (b: Row) => <button type='button' className='btn btn-secondary small' onClick={() => setForm({ kind: 'transfer', row: b })}>Move</button> }] : [])]} /> : <Empty>No stock.</Empty>)}</Loaded>
          {manage && <footer>
            <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: `Stop using ${open.name}?`, text: 'Its history stays.', yes: 'Stop using', danger: true }) && await act(() => post('/ingredients/remove', { id: open.id }), 'Saved')) { setOpen(null); changed() } }}>Stop using</button>
            <button type='button' className='btn btn-secondary' onClick={() => setForm({ kind: 'item', row: open })}>Edit</button><button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'move', row: open })}>Change stock</button></footer>}
        </Dialog>
      )}
      {form?.kind === 'item' && <FormDialog wide title={form.row ? 'Edit ingredient' : 'Add an ingredient'} value={form.row} fields={itemFields} onClose={() => setForm(null)} onSave={async (v) => { await post('/ingredients', { ...v, isActive: true }); await reload() }} />}
      {form?.kind === 'move' && <FormDialog title={`Change stock: ${form.row!.name}`} onClose={() => setForm(null)} onSave={async (v) => { await post('/stock/move', { ...v, unitCost: v.cost === '' ? null : Number(v.cost) / form.row!.unitsPerPurchase, itemId: form.row!.id }); await reload() }}
        fields={[{ name: 'type', label: 'What happened', type: 'select', required: true, options: MOVES, start: form.row!.currentStock ? '' : 'opening' }, { name: 'quantity', label: `Amount in ${form.row!.unit === 'piece' ? 'pieces' : form.row!.unit}`, type: 'number', required: true }, { name: 'reason', label: 'Reason', required: true, wide: true },
          ...(['cost', 'batchNo', 'expiry', 'locationId'].map((name) => ({ name, show: (v: Row) => ['opening', 'stock_in', 'return'].includes(v.type), ...(name === 'cost' ? { label: `Cost per ${form.row!.purchaseUnit}`, type: 'number' as const, min: 0, hint: 'Empty: the average cost' } : name === 'batchNo' ? { label: 'Batch number' } : name === 'expiry' ? { label: 'Expiry date', type: 'date' as const } : { label: 'Stored in', type: 'select' as const, options: [['', 'Usual place'], ...placeOptions] as [string, string][] }) })))]} />}
      {form?.kind === 'transfer' && <FormDialog title={`Move ${open?.name}`} save='Move' value={{ quantity: form.row!.quantity }} onClose={() => setForm(null)} onSave={async (v) => { await post('/stock/transfer', { ...v, batchId: form.row!.id }); await reload() }}
        fields={[{ name: 'locationId', label: 'To', type: 'select', required: true, options: placeOptions.filter(([k]) => k !== form.row!.locationId) }, { name: 'quantity', label: `Amount in ${open?.unit}`, type: 'number', min: 0.001, max: form.row!.quantity, required: true }, { name: 'reason', label: 'Reason', required: true, wide: true }]} />}
      {form?.kind === 'place' && <FormDialog title={form.row ? 'Storage place' : 'Add a storage place'} value={form.row ?? { isActive: true }} onClose={() => setForm(null)} onSave={async (v) => { await post('/locations', { id: v.id, name: v.name, isActive: v.isActive }); places.refresh() }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'isActive', label: 'In use', type: 'check' }]} />}
    </Page>
  )
}
