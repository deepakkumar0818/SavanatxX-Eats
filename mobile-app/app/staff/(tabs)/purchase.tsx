import { useState } from 'react'
import { Text, View } from 'react-native'
import { Module } from '@/features/guard'
import { checkLines, Lines } from '@/features/lines'
import { get, post, type Row } from '@/lib/api'
import { day, money, num, round2, today, words } from '@/lib/format'
import { changed, useAct, useAll, useLoad } from '@/lib/queries'
import { useCan } from '@/lib/session'
import { Badge, Button, Call, Card, Empty, Facts, IconButton, Loaded, Small, Tabs, Title } from '@/ui/base'
import { DateInput, FormSheet, Input, Label, Select, type Field } from '@/ui/form'
import { List } from '@/ui/list'
import { ask, Sheet } from '@/ui/sheet'

type Form = { kind: 'request' | 'order' | 'supplier' | 'receive' | 'invoice' | 'pay'; row?: Row }
const BLANK = [{ itemId: '', quantity: '' }]
const SUPPLIER: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'company', label: 'Company' }, { name: 'contactPerson', label: 'Contact person' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'gstin', label: 'GSTIN' }, { name: 'category', label: 'Supplies' }, { name: 'paymentDays', label: 'Pay within (days)', type: 'number', min: 0, whole: true, start: 0 }, { name: 'openingBalance', label: 'Owed from before', type: 'number', start: 0 }, { name: 'address', label: 'Address', type: 'area' }]
const open3 = (i: Row) => Math.round((i.quantity - i.accepted) * 1000) / 1000

function Order({ id, onClose, onForm }: { id: string; onClose: () => void; onForm: (f: Form) => void }) {
  const can = useCan()
  const { busy, act } = useAct()
  const loaded = useLoad(`/purchase/orders/details?id=${id}`)
  const change = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await changed() }, done)
  return (
    <Sheet title={loaded.data?.order.number ?? 'Purchase order'} onClose={onClose}><Loaded from={loaded}>{(d: Row) => {
      const o = d.order
      return <>
        <Facts rows={[['Status', <Badge key='s' value={o.status} />], ['Supplier', o.supplier], ['Phone', o.supplierPhone && <Call phone={o.supplierPhone} />], ['Expected', o.expectedOn && day(o.expectedOn)], ['Terms', o.paymentTerms], ['Note', o.note]]} />
        <Title>Ingredients</Title>
        {d.items.map((i: Row) => <View key={i.id} className='flex-row border-b border-line py-2.5'><View className='flex-1'><Text className='text-[15px] font-bold text-ink'>{i.name}</Text><Small>{num(i.quantity)} {i.purchaseUnit} × {money(i.rate)}{i.taxRate ? `, GST ${num(i.taxRate)}%` : ''} · {num(i.accepted)} received</Small></View><Text className='text-[15px] font-bold text-ink'>{money(round2(i.quantity * i.rate))}</Text></View>)}
        <Facts rows={[['Discount', o.discount > 0 && money(-o.discount)], ['GST', o.tax > 0 && money(o.tax)], ['Total', <Text key='t' className='text-[19px] font-extrabold text-burgundy'>{money(o.total)}</Text>]]} />
        {d.receipts.length > 0 && <><Title>Deliveries</Title>{d.receipts.map((r: Row) => <Card key={r.id} className='mb-2'><Text className='text-[15px] font-bold text-ink'>{r.number}, {day(r.createdAt)}{r.by ? `, ${r.by}` : ''}</Text><Small>{r.items.map((i: Row) => `${i.name} ${num(i.accepted)} accepted${i.rejected + i.damaged > 0 ? `, ${num(i.rejected + i.damaged)} refused` : ''}`).join('; ')}</Small></Card>)}</>}
        <View className='mt-4 gap-2'>
          {can('purchase.receive') && ['approved', 'partly_received'].includes(o.status) && <Button icon='download-outline' label='Receive goods' onPress={() => onForm({ kind: 'receive', row: d })} />}
          {can('purchase.approve') && o.status === 'draft' && <Button label='Approve' busy={busy} onPress={() => { change('/purchase/orders/decide', { id, action: 'approve' }, 'Approved') }} />}
          {can('purchase.order') && o.status === 'draft' && <Button kind='plain' label='Change' onPress={() => onForm({ kind: 'order', row: { ...o, items: d.items.map((r: Row) => ({ itemId: r.itemId, quantity: r.quantity, rate: r.rate, taxRate: r.taxRate })) } })} />}
          {can('suppliers.pay') && d.receipts.length > 0 && <Button kind='plain' label='Add their invoice' onPress={() => onForm({ kind: 'invoice', row: { supplierId: o.supplierId, orderId: id, amount: o.total, tax: o.tax } })} />}
          {can('purchase.approve') && o.status === 'partly_received' && <Button kind='plain' label='Close order' disabled={busy} onPress={async () => { if (await ask({ title: 'The rest will not come?', yes: 'Close the order' })) change('/purchase/orders/close', { id }, 'Closed') }} />}
          {can('purchase.approve') && ['draft', 'approved'].includes(o.status) && <Button kind='danger' label='Cancel order' disabled={busy} onPress={async () => { if (await ask({ title: 'Cancel this purchase order?', yes: 'Cancel it', danger: true })) change('/purchase/orders/decide', { id, action: 'cancel' }, 'Cancelled') }} />}
        </View>
      </>
    }}</Loaded></Sheet>
  )
}
function Supplier({ id, onClose, onForm }: { id: string; onClose: () => void; onForm: (f: Form) => void }) {
  const can = useCan()
  const loaded = useLoad(`/suppliers/details?id=${id}`)
  return (
    <Sheet title={loaded.data?.supplier.name ?? 'Supplier'} onClose={onClose}><Loaded from={loaded}>{(d: Row) => {
      const s = d.supplier, p = d.performance
      return <>
        <Facts rows={[['To pay', <Text key='t' className='text-[18px] font-extrabold text-burgundy'>{money(s.outstanding)}</Text>], ['Phone', s.phone && <Call phone={s.phone} />], ['Contact', s.contactPerson], ['Email', s.email], ['GSTIN', s.gstin], ['Pay within', `${s.paymentDays} days`], ['Address', s.address], ['Orders', p.orders], ['On time', p.judged > 0 && `${p.onTime} of ${p.judged}`], ['Refused goods', p.rejectedPercent !== null && `${num(p.rejectedPercent)}%`]]} />
        <Title>Invoices</Title>
        {!d.invoices.length && <Empty>No invoices.</Empty>}
        {d.invoices.map((i: Row) => <Card key={i.id} className='mb-2'><View className='flex-row items-center'><View className='flex-1'><Text className='text-[15px] font-bold text-ink'>{i.invoiceNumber}: {money(i.amount)}</Text><Small>{day(i.invoiceDate)} · pay by {day(i.dueDate)}</Small>{i.paid < i.amount && <Text className='text-[14px] font-bold' style={{ color: i.dueDate < today() ? '#B3261E' : '#8A5300' }}>{money(round2(i.amount - i.paid))} open{i.dueDate < today() ? ', overdue' : ''}</Text>}</View>{can('suppliers.pay') && i.paid < i.amount && <Button small label='Pay' onPress={() => onForm({ kind: 'pay', row: { supplierId: s.id, invoiceId: i.id, amount: round2(i.amount - i.paid) } })} />}</View></Card>)}
        {d.payments.length > 0 && <><Title>Payments</Title><Facts rows={d.payments.map((x: Row): [string, string] => [`${day(x.paidOn)}, ${words(x.method)}`, money(x.amount)])} /></>}
        <View className='mt-4 gap-2'>{can('suppliers.pay') && <View className='flex-row gap-2'><Button grow small kind='plain' label='Add an invoice' onPress={() => onForm({ kind: 'invoice', row: { supplierId: s.id } })} /><Button grow small label='Record a payment' onPress={() => onForm({ kind: 'pay', row: { supplierId: s.id } })} /></View>}{can('suppliers.manage') && <Button small kind='plain' label='Edit' onPress={() => onForm({ kind: 'supplier', row: s })} />}</View>
      </>
    }}</Loaded></Sheet>
  )
}

export default function Purchase() {
  const can = useCan()
  const [tab, setTab] = useState('orders')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('')
  const [supplier, setSupplier] = useState('')
  const [request, setRequest] = useState<Row | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const { busy, act } = useAct()
  const items = useAll(can('inventory.view') ? '/ingredients' : '').rows.filter((i) => i.isActive)
  const suppliers = useAll('/suppliers')
  const start = (f: Form) => { setOrder(''); setSupplier(''); setRequest(null); setForm(f) }
  const done = () => setForm(null)
  const row = form?.row
  const suggest = (kind: 'request' | 'order') => act(async () => {
    const { items: low } = await get('/purchase/suggest')
    if (!low.length) throw new Error('Nothing is at its reorder level.')
    setForm({ kind, row: { items: low.map((l: Row) => ({ itemId: l.itemId, quantity: l.quantity })), supplierId: low[0].supplierId ?? '' } })
  })
  const decide = (body: Row, text: string) => act(async () => { await post('/purchase/requests/decide', body); await changed(); setRequest(null) }, text)
  const kind = tab === 'orders' && can('purchase.order') ? 'order' : tab === 'requests' && can('purchase.request') ? 'request' : tab === 'suppliers' && can('suppliers.manage') ? 'supplier' : null
  const top = kind && kind !== 'supplier' ? <View className='flex-row'><Button small kind='plain' icon='flash-outline' label='Fill from low stock' busy={busy} onPress={() => { suggest(kind) }} /></View> : undefined
  const states = (options: string[]) => <View className='flex-row'><Select compact label='Status' value={status} onChange={setStatus} options={[['', 'All states'], ...options]} /></View>
  return (
    <Module name='purchase' actions={kind && <IconButton icon='add-circle' label={{ order: 'New purchase order', request: 'New request', supplier: 'Add a supplier' }[kind]} onPress={() => setForm({ kind })} />}>
      <View className='px-4 pt-3'><Tabs value={tab} onChange={(t) => { setStatus(''); setTab(t) }} tabs={[['orders', 'Purchase orders'], ['requests', 'Requests'], ['suppliers', 'Suppliers']]} /></View>
      {tab === 'orders' && <List path='/purchase/orders' params={{ status }} search='Number or supplier' empty='No purchase orders yet.' top={top} onOpen={(r) => setOrder(r.id)} filters={states(['draft', 'approved', 'partly_received', 'received', 'cancelled'])} line={(r) => ({ title: r.number, sub: `${r.supplier} · ${day(r.createdAt)}`, more: r.expectedOn ? `Expected ${day(r.expectedOn)}` : '', right: money(r.total), badge: <Badge value={r.status} /> })} />}
      {tab === 'requests' && <List path='/purchase/requests' params={{ status }} search='Number or person' empty='No requests yet.' top={top} onOpen={setRequest} filters={states(['pending', 'approved', 'rejected', 'ordered'])} line={(r) => ({ title: r.number, sub: `${r.requestedName}${r.neededBy ? ` · needed by ${day(r.neededBy)}` : ''}`, more: r.items?.map((i: Row) => i.name).join(', '), badge: <Badge value={r.status} /> })} />}
      {tab === 'suppliers' && <List path='/suppliers' search='Name, phone or GSTIN' empty='No suppliers yet.' onOpen={(r) => setSupplier(r.id)} line={(r) => ({ title: r.name, sub: [r.company, r.category].filter(Boolean).join(' · '), more: r.phone, right: money(r.outstanding), rightSub: 'to pay' })} />}
      {order ? <Order id={order} onClose={() => setOrder('')} onForm={start} /> : null}
      {supplier ? <Supplier id={supplier} onClose={() => setSupplier('')} onForm={start} /> : null}
      {request && <Sheet title={request.number} onClose={() => setRequest(null)}>
        <Facts rows={[['Status', <Badge key='s' value={request.status} />], ['By', request.requestedName], ['Needed by', request.neededBy && day(request.neededBy)], ['Reason', request.reason], ['Decided by', request.decidedName], ['Note', request.decisionNote], ...((request.items ?? []) as Row[]).map((i): [string, string] => [i.name, `${num(i.quantity)} ${i.purchaseUnit}`])]} />
        <View className='mt-4 flex-row gap-2'>
          {request.status === 'pending' && can('purchase.approve') && <><Button grow kind='danger' label='Reject' disabled={busy} onPress={async () => { const note = await ask({ title: 'Reject this request?', reason: 'Why?', yes: 'Reject', danger: true }); if (note) decide({ id: request.id, approve: false, note }, 'Rejected') }} /><Button grow label='Approve' busy={busy} onPress={() => { decide({ id: request.id, approve: true }, 'Approved') }} /></>}
          {request.status === 'approved' && can('purchase.order') && <Button grow label='Make a purchase order' onPress={() => start({ kind: 'order', row: { requestId: request.id, items: request.items.map((i: Row) => ({ itemId: i.itemId, quantity: i.quantity })) } })} />}
        </View></Sheet>}
      {form?.kind === 'request' && <FormSheet title='Ask for a purchase' save='Send request' value={{ items: row?.items ?? BLANK }} onClose={done} onSave={async (v) => { checkLines(v.items); await post('/purchase/requests', v); await changed() }} fields={[{ name: 'neededBy', label: 'Needed by', type: 'date', min: today() }, { name: 'reason', label: 'Reason' }]}>{(v, set) => <Lines items={items} lines={v.items} onChange={(l) => set({ items: l })} />}</FormSheet>}
      {form?.kind === 'order' && <FormSheet title={row?.id ? 'Change purchase order' : 'New purchase order'} value={{ ...row, items: row?.items ?? BLANK }} onClose={done} onSave={async (v) => { checkLines(v.items, true); await post('/purchase/orders', { ...v, items: v.items.map((i: Row) => ({ ...i, taxRate: i.taxRate || 0 })) }); await changed() }}
        fields={[{ name: 'supplierId', label: 'Supplier', type: 'select', required: true, options: suppliers.rows.filter((s) => s.isActive).map((s) => [s.id, s.name]) }, { name: 'expectedOn', label: 'Expected on', type: 'date' }, { name: 'discount', label: 'Discount', type: 'number', min: 0, start: 0 }, { name: 'paymentTerms', label: 'Payment terms' }, { name: 'note', label: 'Note' }]}>{(v, set) => <Lines priced items={items} lines={v.items} onChange={(l) => set({ items: l })} />}</FormSheet>}
      {form?.kind === 'supplier' && <FormSheet title={row ? 'Edit supplier' : 'Add a supplier'} value={row} fields={[...SUPPLIER, ...(row ? [{ name: 'isActive', label: 'Still used', type: 'check' } as Field] : [])]} onClose={done} onSave={async (v) => { await post('/suppliers', { ...v, isActive: row ? v.isActive : true }); await changed() }} />}
      {form?.kind === 'receive' && <FormSheet title={`Receive ${row!.order.number}`} save='Put into stock' fields={[{ name: 'note', label: 'Note' }]} onClose={done} value={{ got: Object.fromEntries(row!.items.map((i: Row) => [i.id, { received: String(open3(i)) }])) }}
        onSave={async (v) => { await post('/purchase/receive', { orderId: row!.order.id, note: v.note, items: row!.items.map((i: Row) => { const g = v.got[i.id] ?? {}; return { orderItemId: i.id, received: g.received || 0, rejected: g.rejected || 0, damaged: g.damaged || 0, batchNo: g.batchNo ?? '', expiryDate: g.expiryDate ?? '' } }) }); await changed() }}>
        {(v, set) => row!.items.filter((i: Row) => i.accepted < i.quantity).map((i: Row) => { const g = v.got[i.id] ?? {}; const put = (more: Row) => set({ got: { ...v.got, [i.id]: { ...g, ...more } } }); return <Card key={i.id} className='mb-3'><Text className='mb-2 text-[16px] font-bold text-ink'>{i.name} <Text className='text-[13px] font-normal text-muted'>{num(open3(i))} {i.purchaseUnit} open</Text></Text>
          <View className='flex-row gap-2'>{[['received', 'Arrived'], ['rejected', 'Sent back'], ['damaged', 'Damaged']].map(([k, label]) => <View key={k} className='flex-1'><Label>{label}</Label><Input label={`${label}, ${i.name}`} keyboard='decimal-pad' value={g[k] ?? ''} onChange={(x) => put({ [k]: x })} /></View>)}</View>
          <View className='mt-3 flex-row gap-2'><View className='flex-1'><Label>Batch number</Label><Input label={`Batch number, ${i.name}`} value={g.batchNo ?? ''} onChange={(batchNo) => put({ batchNo })} /></View><View className='flex-1'><Label>Expiry date</Label><DateInput label={`Expiry date, ${i.name}`} min={today()} value={g.expiryDate ?? ''} onChange={(expiryDate) => put({ expiryDate })} /></View></View></Card> })}</FormSheet>}
      {form?.kind === 'invoice' && <FormSheet title='Supplier invoice' value={row} onClose={done} onSave={async (v) => { await post('/suppliers/invoice', v); await changed() }} fields={[{ name: 'invoiceNumber', label: 'Their invoice number', required: true }, { name: 'invoiceDate', label: 'Invoice date', type: 'date', required: true, start: today() }, { name: 'amount', label: 'Amount with GST', type: 'number', min: 0.01, required: true }, { name: 'tax', label: 'GST in it', type: 'number', min: 0, start: 0 }, { name: 'dueDate', label: 'Pay by', type: 'date', hint: 'Empty: from the supplier’s payment days' }]} />}
      {form?.kind === 'pay' && <FormSheet title='Payment to supplier' value={row} onClose={done} onSave={async (v) => { await post('/suppliers/pay', v); await changed() }} fields={[{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, required: true }, { name: 'method', label: 'Paid by', type: 'select', required: true, options: [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']] }, { name: 'paidOn', label: 'Paid on', type: 'date', required: true, start: today(), max: today() }, { name: 'reference', label: 'Reference' }]} />}
    </Module>
  )
}
