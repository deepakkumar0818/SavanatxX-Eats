'use client'

import { useState } from 'react'
import { get, post, useLoad, type Row } from './api'
import { day, money, num, today, words } from './format'
import { ask, Badge, Dialog, Empty, Facts, FormDialog, List, Loaded, Page, Pick, Table, Tabs, useAct, useAll, useMe, useTab, useVersion, type Field } from './ui'

/** Rows of ingredients with an amount, and a price for orders. Amounts are in the unit the ingredient is bought in. */
function Lines({ items, lines, onChange, priced }: { items: Row[]; lines: Row[]; onChange: (l: Row[]) => void; priced?: boolean }) {
  const set = (n: number, more: Row) => onChange(lines.map((l, i) => (i === n ? { ...l, ...more } : l)))
  return (
    <><h3>Ingredients</h3>
      <div className='erp-lines'>{lines.map((l, i) => {
        const item = items.find((x) => x.id === l.itemId)
        return (
          <div className='erp-line' key={i}>
            <select aria-label={`Ingredient ${i + 1}`} required value={l.itemId} onChange={(e) => set(i, { itemId: e.target.value })}><option value=''>Choose…</option>{items.map((x) => <option key={x.id} value={x.id} disabled={lines.some((o) => o !== l && o.itemId === x.id)}>{x.name}</option>)}</select>
            <input type='number' min='0.001' step='any' required aria-label={`Amount ${i + 1}`} placeholder='Amount' value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} /><span style={{ minWidth: 40 }}>{item?.purchaseUnit}</span>
            {priced && <><input type='number' min='0' step='any' required aria-label={`Price ${i + 1}`} placeholder='Price each' value={l.rate ?? ''} onChange={(e) => set(i, { rate: e.target.value })} /><input type='number' min='0' max='100' step='any' aria-label={`GST percent ${i + 1}`} placeholder='GST %' style={{ width: 80 }} value={l.taxRate ?? ''} onChange={(e) => set(i, { taxRate: e.target.value })} /></>}
            <button type='button' className='btn btn-secondary small' aria-label={`Remove row ${i + 1}`} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, n) => n !== i))}>✕</button>
          </div>
        )
      })}</div>
      <button type='button' className='btn btn-secondary small' style={{ marginTop: 10 }} onClick={() => onChange([...lines, { itemId: '', quantity: '' }])}>Add another</button></>
  )
}
const blank = [{ itemId: '', quantity: '' }]

export default function Purchase() {
  const { can } = useMe()
  const [tab, setTab] = useTab('orders')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('')
  const [supplier, setSupplier] = useState('')
  const [request, setRequest] = useState<Row | null>(null)
  const [form, setForm] = useState<{ kind: 'request' | 'order' | 'supplier' | 'receive' | 'invoice' | 'pay'; row?: Row } | null>(null)
  const { version, changed } = useVersion()
  const { busy, act } = useAct()
  const items = useAll(can('inventory.view') ? '/ingredients' : '').rows.filter((i) => i.isActive)
  const suppliers = useAll('/suppliers')
  const details = useLoad(order ? `/purchase/orders/details?id=${order}` : '')
  const account = useLoad(supplier ? `/suppliers/details?id=${supplier}` : '')
  const [compare, setCompare] = useState('')
  const prices = useLoad(compare ? `/suppliers/compare?itemId=${compare}` : '')
  const reload = async () => { changed(); suppliers.refresh(); await Promise.all([details.refresh(), account.refresh()]) }
  const change = (path: string, body: Row, done: string) => act(async () => { await post(path, body); await reload() }, done)
  const suggest = (kind: 'request' | 'order') => act(async () => {
    const { items: low } = await get('/purchase/suggest')
    if (!low.length) throw new Error('Nothing is at its reorder level.')
    setForm({ kind, row: { items: low.map((l: Row) => ({ itemId: l.itemId, quantity: l.quantity })), supplierId: low[0].supplierId ?? '' } })
  })
  const openAsForm = ({ order: o, items: rows }: Row) => setForm({ kind: 'order', row: { ...o, items: rows.map((r: Row) => ({ itemId: r.itemId, quantity: r.quantity, rate: r.rate, taxRate: r.taxRate })) } })
  const supplierFields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'company', label: 'Company' }, { name: 'contactPerson', label: 'Contact person' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'gstin', label: 'GSTIN' }, { name: 'category', label: 'Supplies' }, { name: 'paymentDays', label: 'Pay within (days)', type: 'number', min: 0, step: '1', start: 0 }, { name: 'openingBalance', label: 'Owed from before', type: 'number', start: 0 }, { name: 'address', label: 'Address', wide: true }]

  return (
    <Page title='Purchase' actions={<>
      {tab === 'orders' && can('purchase.order') && <><button type='button' className='btn btn-secondary' disabled={busy} onClick={() => suggest('order')}>Fill from low stock</button><button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'order' })}>New purchase order</button></>}
      {tab === 'requests' && can('purchase.request') && <><button type='button' className='btn btn-secondary' disabled={busy} onClick={() => suggest('request')}>Fill from low stock</button><button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'request' })}>New request</button></>}
      {tab === 'suppliers' && can('suppliers.manage') && <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'supplier' })}>Add a supplier</button>}</>}>
      <Tabs tabs={[['orders', 'Purchase orders'], ['requests', 'Requests'], ['suppliers', 'Suppliers'], ['prices', 'Compare prices']]} value={tab} onChange={(t) => { setStatus(''); setTab(t) }} />
      {tab === 'orders' && <List path='/purchase/orders' version={version} params={{ status }} search='Number or supplier' empty='No purchase orders yet.' onOpen={(r) => setOrder(r.id)} filters={<Pick label='Status' value={status} onChange={setStatus} options={['draft', 'approved', 'partly_received', 'received', 'cancelled']} />}
        columns={[{ label: 'Order', show: (r) => r.number }, { label: 'Supplier', show: (r) => r.supplier }, { label: 'Made', show: (r) => day(r.createdAt) }, { label: 'Expected', show: (r) => day(r.expectedOn) }, { label: 'Status', show: (r) => <Badge value={r.status} /> }, { label: 'Total', right: true, show: (r) => money(r.total) }]} />}
      {tab === 'requests' && <List path='/purchase/requests' version={version} params={{ status }} search='Number or person' empty='No requests yet.' onOpen={setRequest} filters={<Pick label='Status' value={status} onChange={setStatus} options={['pending', 'approved', 'rejected', 'ordered']} />}
        columns={[{ label: 'Request', show: (r) => r.number }, { label: 'By', show: (r) => r.requestedName }, { label: 'Ingredients', show: (r) => <span>{r.items?.map((i: Row) => i.name).join(', ')}</span> }, { label: 'Needed by', show: (r) => day(r.neededBy) }, { label: 'Status', show: (r) => <Badge value={r.status} /> }]} />}
      {tab === 'suppliers' && <List path='/suppliers' version={version} search='Name, phone or GSTIN' empty='No suppliers yet.' onOpen={(r) => setSupplier(r.id)}
        columns={[{ label: 'Supplier', show: (r) => <>{r.name}<small>{r.company}</small></> }, { label: 'Phone', show: (r) => r.phone || '–' }, { label: 'Supplies', show: (r) => r.category || '–' }, { label: 'To pay', right: true, show: (r) => money(r.outstanding) }]} />}
      {tab === 'prices' && <section className='erp-card'><label className='erp-field' style={{ maxWidth: 320, marginBottom: 14 }}>Ingredient<select value={compare} onChange={(e) => setCompare(e.target.value)}><option value=''>Choose…</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        {compare ? <Loaded from={prices}>{({ prices: rows }) => (rows.length ? <Table keyOf={(r) => r.supplier} rows={rows} columns={[{ label: 'Supplier', show: (r) => <b>{r.supplier}</b> }, { label: 'Last price', right: true, show: (r) => money(r.latest) }, { label: 'Lowest', right: true, show: (r) => money(r.lowest) }, { label: 'Average', right: true, show: (r) => money(r.average) }, { label: 'Orders', right: true, show: (r) => r.orders }, { label: 'Last order', show: (r) => day(r.lastOrder) }]} /> : <Empty>This was never ordered.</Empty>)}</Loaded> : <Empty>Choose an ingredient to see what each supplier charged.</Empty>}</section>}

      {order && (
        <Dialog wide title={details.data?.order.number ?? 'Purchase order'} onClose={() => setOrder('')}>
          <Loaded from={details}>
            {(d) => (
              <>
                <Facts rows={[['Status', <Badge key='s' value={d.order.status} />], ['Supplier', d.order.supplier], ['Phone', d.order.supplierPhone], ['Expected', day(d.order.expectedOn)], ['Terms', d.order.paymentTerms], ['Note', d.order.note]]} />
                <Table rows={d.items} columns={[{ label: 'Ingredient', show: (i) => <b>{i.name}</b> }, { label: 'Ordered', right: true, show: (i) => `${num(i.quantity)} ${i.purchaseUnit}` }, { label: 'Received', right: true, show: (i) => num(i.accepted) }, { label: 'Price', right: true, show: (i) => money(i.rate) }, { label: 'GST', right: true, show: (i) => `${num(i.taxRate)}%` }, { label: 'Amount', right: true, show: (i) => money(Math.round(i.quantity * i.rate * 100) / 100) }]} />
                <div className='erp-sum' style={{ maxWidth: 300, marginLeft: 'auto', marginTop: 12 }}>{d.order.discount > 0 && <div><span>Discount</span><span>{money(-d.order.discount)}</span></div>}{d.order.tax > 0 && <div><span>GST</span><span>{money(d.order.tax)}</span></div>}<div className='total'><span>Total</span><span>{money(d.order.total)}</span></div></div>
                {d.receipts.length > 0 && <><h3>Deliveries</h3>{d.receipts.map((r: Row) => <p key={r.id}><b>{r.number}</b>, {day(r.createdAt)}{r.by && `, ${r.by}`}: {r.items.map((i: Row) => `${i.name} ${num(i.accepted)} accepted${i.rejected + i.damaged > 0 ? `, ${num(i.rejected + i.damaged)} refused` : ''}`).join('; ')}</p>)}</>}
                <footer>
                  <button type='button' className='btn btn-secondary' onClick={() => window.print()}>Print</button>
                  {can('purchase.approve') && ['draft', 'approved'].includes(d.order.status) && <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'Cancel this purchase order?', yes: 'Cancel it', danger: true })) change('/purchase/orders/decide', { id: order, action: 'cancel' }, 'Cancelled') }}>Cancel order</button>}
                  {can('purchase.order') && d.order.status === 'draft' && <button type='button' className='btn btn-secondary' onClick={() => openAsForm(d)}>Change</button>}
                  {can('purchase.approve') && d.order.status === 'draft' && <button type='button' className='btn btn-primary' disabled={busy} onClick={() => change('/purchase/orders/decide', { id: order, action: 'approve' }, 'Approved')}>Approve</button>}
                  {can('purchase.approve') && d.order.status === 'partly_received' && <button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { if (await ask({ title: 'The rest will not come?', yes: 'Close the order' })) change('/purchase/orders/close', { id: order }, 'Closed') }}>Close order</button>}
                  {can('suppliers.pay') && d.receipts.length > 0 && <button type='button' className='btn btn-secondary' onClick={() => setForm({ kind: 'invoice', row: { supplierId: d.order.supplierId, orderId: order, amount: d.order.total, tax: d.order.tax } })}>Add their invoice</button>}
                  {can('purchase.receive') && ['approved', 'partly_received'].includes(d.order.status) && <button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'receive', row: d })}>Receive goods</button>}
                </footer>
              </>
            )}
          </Loaded>
        </Dialog>
      )}
      {request && (
        <Dialog title={request.number} onClose={() => setRequest(null)}>
          <Facts rows={[['Status', <Badge key='s' value={request.status} />], ['By', request.requestedName], ['Needed by', day(request.neededBy)], ['Reason', request.reason], ['Decided by', request.decidedName], ['Note', request.decisionNote]]} />
          <Table keyOf={(i) => i.itemId} rows={request.items ?? []} columns={[{ label: 'Ingredient', show: (i) => <b>{i.name}</b> }, { label: 'Amount', right: true, show: (i) => `${num(i.quantity)} ${i.purchaseUnit}` }]} />
          <footer>
            {request.status === 'pending' && can('purchase.approve') && <><button type='button' className='btn btn-secondary' disabled={busy} onClick={async () => { const note = await ask({ title: 'Reject this request?', reason: 'Why?', yes: 'Reject', danger: true }); if (note && await change('/purchase/requests/decide', { id: request.id, approve: false, note }, 'Rejected')) setRequest(null) }}>Reject</button>
              <button type='button' className='btn btn-primary' disabled={busy} onClick={async () => { if (await change('/purchase/requests/decide', { id: request.id, approve: true }, 'Approved')) setRequest(null) }}>Approve</button></>}
            {request.status === 'approved' && can('purchase.order') && <button type='button' className='btn btn-primary' onClick={() => { setForm({ kind: 'order', row: { requestId: request.id, items: request.items.map((i: Row) => ({ itemId: i.itemId, quantity: i.quantity })) } }); setRequest(null) }}>Make a purchase order</button>}
          </footer>
        </Dialog>
      )}
      {supplier && (
        <Dialog wide title={account.data?.supplier.name ?? 'Supplier'} onClose={() => setSupplier('')}>
          <Loaded from={account}>
            {({ supplier: s, invoices, payments, performance: p }) => (
              <>
                <Facts rows={[['To pay', <b key='b'>{money(s.outstanding)}</b>], ['Phone', s.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>], ['Contact', s.contactPerson], ['Email', s.email], ['GSTIN', s.gstin], ['Pay within', `${s.paymentDays} days`], ['Address', s.address], ['Orders', p.orders], ['On time', p.judged > 0 && `${p.onTime} of ${p.judged}`], ['Refused goods', p.rejectedPercent !== null && `${num(p.rejectedPercent)}%`]]} />
                <h3>Invoices</h3>
                {invoices.length ? <Table rows={invoices} columns={[{ label: 'Invoice', show: (i) => <b>{i.invoiceNumber}</b> }, { label: 'Date', show: (i) => day(i.invoiceDate) }, { label: 'Pay by', show: (i) => <span>{day(i.dueDate)} {i.paid < i.amount && i.dueDate < today() && <Badge value='Overdue' tone='bad' />}</span> }, { label: 'Amount', right: true, show: (i) => money(i.amount) }, { label: 'Left', right: true, show: (i) => money(Math.round((i.amount - i.paid) * 100) / 100) }, ...(can('suppliers.pay') ? [{ label: '', show: (i: Row) => i.paid < i.amount && <button type='button' className='btn btn-secondary small' onClick={() => setForm({ kind: 'pay', row: { supplierId: s.id, invoiceId: i.id, amount: Math.round((i.amount - i.paid) * 100) / 100 } })}>Pay</button> }] : [])]} /> : <Empty>No invoices.</Empty>}
                {payments.length > 0 && <><h3>Payments</h3><Table rows={payments} columns={[{ label: 'Day', show: (x) => <b>{day(x.paidOn)}</b> }, { label: 'For', show: (x) => x.invoiceNumber ?? 'Account' }, { label: 'By', show: (x) => <span>{words(x.method)}<small>{x.reference}</small></span> }, { label: 'Amount', right: true, show: (x) => money(x.amount) }]} /></>}
                <footer>{can('suppliers.manage') && <button type='button' className='btn btn-secondary' onClick={() => setForm({ kind: 'supplier', row: s })}>Edit</button>}
                  {can('suppliers.pay') && <><button type='button' className='btn btn-secondary' onClick={() => setForm({ kind: 'invoice', row: { supplierId: s.id } })}>Add an invoice</button><button type='button' className='btn btn-primary' onClick={() => setForm({ kind: 'pay', row: { supplierId: s.id } })}>Record a payment</button></>}</footer>
              </>
            )}
          </Loaded>
        </Dialog>
      )}

      {form?.kind === 'request' && <FormDialog wide title='Ask for a purchase' save='Send request' value={{ items: form.row?.items ?? blank }} onClose={() => setForm(null)} onSave={async (v) => { await post('/purchase/requests', v); await reload() }} fields={[{ name: 'neededBy', label: 'Needed by', type: 'date', min: today() }, { name: 'reason', label: 'Reason' }]}>{(v, set) => <Lines items={items} lines={v.items} onChange={(rows) => set({ ...v, items: rows })} />}</FormDialog>}
      {form?.kind === 'order' && <FormDialog wide title={form.row?.id ? 'Change purchase order' : 'New purchase order'} value={{ ...form.row, items: form.row?.items ?? blank }} onClose={() => setForm(null)} onSave={async (v) => { const { id } = await post('/purchase/orders', { ...v, items: v.items.map((i: Row) => ({ ...i, taxRate: i.taxRate || 0 })) }); await reload(); setOrder(id) }}
        fields={[{ name: 'supplierId', label: 'Supplier', type: 'select', required: true, options: suppliers.rows.filter((s) => s.isActive).map((s) => [s.id, s.name]) }, { name: 'expectedOn', label: 'Expected on', type: 'date' }, { name: 'discount', label: 'Discount', type: 'number', min: 0, start: 0 }, { name: 'paymentTerms', label: 'Payment terms' }, { name: 'note', label: 'Note', wide: true }]}>
        {(v, set) => <Lines priced items={items} lines={v.items} onChange={(rows) => set({ ...v, items: rows })} />}</FormDialog>}
      {form?.kind === 'supplier' && <FormDialog wide title={form.row ? 'Edit supplier' : 'Add a supplier'} value={form.row ?? {}} fields={[...supplierFields, ...(form.row ? [{ name: 'isActive', label: 'Still used', type: 'check' as const }] : [])]} onClose={() => setForm(null)} onSave={async (v) => { await post('/suppliers', { ...v, isActive: form.row ? v.isActive : true }); await reload() }} />}
      {form?.kind === 'receive' && <FormDialog wide title={`Receive ${form.row!.order.number}`} save='Put into stock' fields={[{ name: 'note', label: 'Note', wide: true }]} onClose={() => setForm(null)} value={Object.fromEntries(form.row!.items.map((i: Row) => [`${i.id}.received`, Math.round((i.quantity - i.accepted) * 1000) / 1000]))}
        onSave={async (v) => { await post('/purchase/receive', { orderId: order, note: v.note, items: form.row!.items.map((i: Row) => ({ orderItemId: i.id, received: v[`${i.id}.received`] || 0, rejected: v[`${i.id}.rejected`] || 0, damaged: v[`${i.id}.damaged`] || 0, batchNo: v[`${i.id}.batchNo`] ?? '', expiryDate: v[`${i.id}.expiryDate`] ?? '' })) }); await reload() }}>
        {(v, set) => <>{form.row!.items.filter((i: Row) => i.accepted < i.quantity).map((i: Row) => (
          <fieldset key={i.id} style={{ border: 0, marginTop: 14 }}><legend><b>{i.name}</b>, {num(Math.round((i.quantity - i.accepted) * 1000) / 1000)} {i.purchaseUnit} open</legend>
            <div className='erp-fields'>{[['received', 'Arrived'], ['rejected', 'Of these, sent back'], ['damaged', 'Of these, damaged'], ['batchNo', 'Batch number'], ['expiryDate', 'Expiry date']].map(([k, label]) => <label key={k} className='erp-field'>{label}<input type={k === 'batchNo' ? 'text' : k === 'expiryDate' ? 'date' : 'number'} min={k === 'expiryDate' ? today() : k === 'batchNo' ? undefined : 0} step={k === 'expiryDate' || k === 'batchNo' ? undefined : 'any'} value={v[`${i.id}.${k}`] ?? ''} onChange={(e) => set({ ...v, [`${i.id}.${k}`]: e.target.value })} /></label>)}</div></fieldset>
        ))}</>}</FormDialog>}
      {form?.kind === 'invoice' && <FormDialog title='Supplier invoice' value={form.row} onClose={() => setForm(null)} onSave={async (v) => { await post('/suppliers/invoice', v); await reload() }} fields={[{ name: 'invoiceNumber', label: 'Their invoice number', required: true }, { name: 'invoiceDate', label: 'Invoice date', type: 'date', required: true, start: today() }, { name: 'amount', label: 'Amount with GST', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'tax', label: 'GST in it', type: 'number', min: 0, step: '0.01', start: 0 }, { name: 'dueDate', label: 'Pay by', type: 'date', hint: 'Empty: from the supplier’s payment days' }]} />}
      {form?.kind === 'pay' && <FormDialog title='Payment to supplier' value={form.row} onClose={() => setForm(null)} onSave={async (v) => { await post('/suppliers/pay', v); await reload() }} fields={[{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'method', label: 'Paid by', type: 'select', required: true, options: [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']] }, { name: 'paidOn', label: 'Paid on', type: 'date', required: true, start: today(), max: today() }, { name: 'reference', label: 'Reference' }]} />}
    </Page>
  )
}
