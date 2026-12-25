'use client'

import { useState } from 'react'
import Link from 'next/link'
import { download, post, useLoad, type Row } from './api'
import { money, time, when, words } from './format'
import { printBill, printTicket } from './print'
import { ask, Badge, Dialog, Facts, FormDialog, Loaded, useAct, useMe, type Field } from './ui'
import './pos.css'

const METHODS: [string, string][] = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['aggregator', 'Swiggy / Zomato pays']]
const STEPS: Record<string, [string, string]> = { New: ['Cooking', 'Start cooking'], Accepted: ['Cooking', 'Start cooking'], Cooking: ['Ready', 'Mark ready'], Ready: ['Served', 'Mark served'] }

/** One payment, or several for a split bill. */
function PayDialog({ due, onPay, onClose }: { due: number; onPay: (payments: Row[]) => Promise<unknown>; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([{ method: 'cash', amount: due, tip: '', reference: '' }])
  const [given, setGiven] = useState('')
  const [error, setError] = useState('')
  const { busy, act } = useAct()
  const sum = Math.round(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) * 100) / 100
  const set = (i: number, name: string, value: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [name]: value } : r)))
  const share = (n: number) => {
    const each = Math.floor(due / n * 100) / 100
    setRows(Array.from({ length: n }, (_, i) => ({ method: 'upi', amount: i ? each : Math.round((due - each * (n - 1)) * 100) / 100, tip: '', reference: '' })))
  }
  return (
    <Dialog title={`Take payment: ${money(due)}`} onClose={onClose}>
      <form className='od-pay' onSubmit={(e) => {
        e.preventDefault(); setError('')
        act(async () => { try { await onPay(rows.map((r) => ({ ...r, tip: Number(r.tip) || 0 }))); onClose() } catch (x: any) { setError(x.message) } })
      }}>
        <div className='erp-row'><span>Split equally:</span>{[1, 2, 3, 4, 5].map((n) => <button type='button' key={n} className='btn btn-secondary small' aria-label={`Split between ${n}`} onClick={() => share(n)}>{n}</button>)}</div>
        {rows.map((r, i) => (
          <div className='erp-fields' key={i}>
            <label className='erp-field'>Paid by<select value={r.method} onChange={(e) => set(i, 'method', e.target.value)}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className='erp-field'>Amount<input type='number' min='0.01' step='0.01' required value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} /></label>
            <label className='erp-field'>Tip<input type='number' min='0' step='0.01' value={r.tip} onChange={(e) => set(i, 'tip', e.target.value)} /></label>
            {r.method !== 'cash' && <label className='erp-field'>Reference<input value={r.reference} maxLength={80} placeholder='UPI or card number' onChange={(e) => set(i, 'reference', e.target.value)} /></label>}
          </div>
        ))}
        <div className='erp-row'>
          <button type='button' className='btn btn-secondary small' onClick={() => setRows([...rows, { method: 'upi', amount: Math.max(Math.round((due - sum) * 100) / 100, 0) || '', tip: '', reference: '' }])}>Add another payment</button>
          {rows.length > 1 && <button type='button' className='btn btn-secondary small' onClick={() => setRows(rows.slice(0, -1))}>Remove the last</button>}
        </div>
        {rows.length === 1 && rows[0].method === 'cash' && (
          <label className='erp-field'>Cash given by the guest<input type='number' min='0' value={given} onChange={(e) => setGiven(e.target.value)} />{Number(given) > sum && <b>Give back {money(Math.round((Number(given) - sum - (Number(rows[0].tip) || 0)) * 100) / 100)}</b>}</label>
        )}
        <p>{sum < due ? `${money(Math.round((due - sum) * 100) / 100)} stays open.` : sum > due ? 'That is more than the bill.' : 'This pays the bill completely.'}</p>
        {error && <p className='erp-problem' role='alert'>{error}</p>}
        <footer><button type='button' className='btn btn-secondary' onClick={onClose}>Cancel</button><button className='btn btn-primary' disabled={busy || sum <= 0 || sum > due}>{busy ? 'Saving…' : `Save ${money(sum)}`}</button></footer>
      </form>
    </Dialog>
  )
}

/** Dishes that go on a second bill. */
function SplitDialog({ items, onSplit, onClose }: { items: Row[]; onSplit: (items: Row[]) => Promise<unknown>; onClose: () => void }) {
  return (
    <FormDialog title='Move dishes to a second bill' fields={[]} save='Make the second bill' onClose={onClose}
      onSave={(v) => onSplit(items.filter((i) => Number(v[i.id]) > 0).map((i) => ({ id: i.id, quantity: Number(v[i.id]) })))}>
      {(v, set) => <div className='erp-lines'>{items.map((i) => (
        <label className='erp-line' key={i.id}><span>{i.name} <small>{i.quantity} on this bill</small></span><input type='number' min='0' max={i.quantity} step='1' value={v[i.id] ?? 0} onChange={(e) => set({ ...v, [i.id]: e.target.value })} /></label>
      ))}</div>}
    </FormDialog>
  )
}

export function OrderDialog({ billId, onClose }: { billId: string; onClose: () => void }) {
  const loaded = useLoad(`/orders/details?billId=${billId}`, 10000)
  return (
    <Dialog wide title={loaded.data ? `${loaded.data.bill.orderNumber}${loaded.data.bill.tableNumber ? ` · Table ${loaded.data.bill.tableNumber}` : ''}` : 'Order'} onClose={onClose}>
      <Loaded from={loaded}>{(data) => <Order {...data} refresh={loaded.refresh} />}</Loaded>
    </Dialog>
  )
}

type Form = { title: string; fields: Field[]; value?: Row; save?: string; onSave: (v: Row) => Promise<unknown> }

function Order({ bill, items, tickets, payments, refunds, events, refresh }: Row) {
  const { can } = useMe()
  const { busy, act } = useAct()
  const [picked, setPicked] = useState<string[]>([])
  const [form, setForm] = useState<Form | null>(null)
  const [open, setOpen] = useState<'pay' | 'split' | ''>('')
  const pos = useLoad('/pos/menu')
  const settings = pos.data?.settings
  const guest = useLoad(bill.customerId && can('customers.view') ? `/customers/details?id=${bill.customerId}` : '')
  const send = async (path: string, body: Row) => { await post(path, body); await refresh() }
  const change = (path: string, body: Row, done = '') => act(() => send(path, body), done)
  const isOpen = bill.status === 'open'
  const editable = isOpen && !bill.invoiceNumber
  const active = items.filter((i: Row) => i.status !== 'Cancelled')
  const chosen = picked.filter((id) => active.some((i: Row) => i.id === id))
  const tables = (pos.data?.tables ?? []) as Row[]

  const cancel = async () => {
    const reason = await ask({ title: chosen.length ? `Cancel ${chosen.length} dish${chosen.length > 1 ? 'es' : ''}?` : 'Cancel the whole order?', reason: 'Why?', yes: 'Cancel it', danger: true,
      text: 'Dishes that are already being cooked stay taken out of stock.' })
    if (reason && await change(chosen.length ? '/orders/items/cancel' : '/orders/cancel', { billId: bill.id, reason, ...(chosen.length && { itemIds: chosen }) }, 'Cancelled')) setPicked([])
  }
  const invoice = async () => {
    if (bill.invoiceNumber || await ask({ title: 'Make the invoice?', text: 'After this, dishes and discounts of this bill can no longer change.', yes: 'Make the invoice' })) {
      await act(async () => { if (!bill.invoiceNumber) await send('/orders/invoice', { billId: bill.id }); await download(`/orders/invoice.pdf?billId=${bill.id}`) })
    }
  }
  const forms: Record<string, () => Form> = {
    discount: () => ({
      title: 'Discount', value: { percent: bill.discountPercent || '', flat: bill.discountFlat || '', reason: bill.discountReason, username: '', password: '' },
      fields: [{ name: 'percent', label: 'Percent', type: 'number', min: 0, max: 100 }, { name: 'flat', label: 'Or a fixed amount', type: 'number', min: 0 }, { name: 'reason', label: 'Reason', wide: true, hint: 'Leave percent and amount empty to remove the discount.' },
        ...(can('discounts.approve') ? [] : [{ name: 'username', label: 'Manager user name', hint: `Needed above ${settings?.billing.discountApprovalPercent ?? 10}%` }, { name: 'password', label: 'Manager password', type: 'password' } as Field])],
      onSave: ({ username, password, ...v }) => send('/orders/discount', { billId: bill.id, ...v, approver: username ? { username, password } : null }),
    }),
    coupon: () => ({ title: 'Coupon', value: { code: bill.couponCode }, fields: [{ name: 'code', label: 'Coupon code', hint: 'Leave empty to remove it.' }], onSave: (v) => send('/orders/coupon', { billId: bill.id, code: v.code }) }),
    points: () => ({ title: 'Use loyalty points', fields: [{ name: 'points', label: `Points (of ${guest.data?.loyalty.points ?? '…'})`, type: 'number', min: 1, step: '1', required: true, hint: settings && `1 point is worth ${money(settings.loyalty.pointValue)}` }], onSave: (v) => send('/orders/points', { billId: bill.id, points: v.points }) }),
    customer: () => ({ title: 'Customer', value: { phone: bill.phone, name: bill.customerName, guests: bill.guests ?? '' }, fields: [{ name: 'phone', label: 'Phone', type: 'tel', required: true }, { name: 'name', label: 'Name' }, { name: 'guests', label: 'Guests', type: 'number', min: 1, step: '1' }], onSave: (v) => send('/orders/customer', { billId: bill.id, ...v }) }),
    charges: () => ({ title: 'Charges', value: { servicePercent: bill.servicePercent, deliveryCharge: bill.deliveryCharge }, fields: [{ name: 'servicePercent', label: 'Service charge %', type: 'number', min: 0, max: 30, hint: 'It is voluntary: set 0 if the guest does not want it.' }, { name: 'deliveryCharge', label: 'Delivery charge', type: 'number', min: 0 }], onSave: (v) => send('/orders/charges', { billId: bill.id, ...v }) }),
    move: () => ({ title: 'Move to another table', fields: [{ name: 'tableId', label: 'Table', type: 'select', required: true, options: tables.filter((t) => !t.billId && !t.mergedInto && t.status !== 'maintenance').map((t) => [t.id, `${t.tableNumber} · ${words(t.status)}`]) }], onSave: (v) => send('/orders/transfer', { billId: bill.id, tableId: v.tableId }) }),
    merge: () => ({ title: 'Merge into another bill', save: 'Merge', fields: [{ name: 'intoId', label: 'Bill', type: 'select', required: true, options: tables.filter((t) => t.billId && t.billId !== bill.id).map((t) => [t.billId, `Table ${t.tableNumber} · ${money(t.total)}`]) }], onSave: (v) => send('/orders/merge', { billId: bill.id, intoId: v.intoId }) }),
  }
  const button = (label: string, onClick: () => void, show: boolean, danger = false) => show && <button type='button' key={label} className={`btn small ${danger ? 'btn-danger' : 'btn-secondary'}`} disabled={busy} onClick={onClick}>{label}</button>
  const paidBack = (id: string) => refunds.filter((r: Row) => r.paymentId === id && r.status !== 'failed').reduce((s: number, r: Row) => s + r.amount, 0)

  return (
    <>
      <div className='erp-row'><Badge value={bill.stage} /><Badge value={bill.orderType} /><Badge value={bill.channel} />{bill.status === 'paid' ? <Badge value='paid' /> : isOpen && <Badge value={`${money(bill.due)} to pay`} tone='wait' />}</div>
      <div className='od' style={{ marginTop: 14 }}>
        <div>
          <Facts rows={[['Ordered', when(bill.createdAt)], ['Customer', bill.customerName], ['Phone', bill.phone && <a href={`tel:${bill.phone}`}>{bill.phone}</a>], ['Guests', bill.guests], ['Waiter', bill.waiter], ['Their number', bill.externalRef], ['Invoice', bill.invoiceNumber],
            ['Address', bill.deliveryAddress && [bill.deliveryAddress.street, bill.deliveryAddress.city, bill.deliveryAddress.zipcode].filter(Boolean).join(', ')], ['Rider', bill.rider], ['Picked up', bill.pickedUpAt && time(bill.pickedUpAt)], ['Delivered', bill.deliveredAt && time(bill.deliveredAt)],
            ['Note', bill.note], ['Cancelled because', bill.cancelReason]]} />
          <h3>Dishes</h3>
          <ul className='od-items'>
            {items.map((i: Row) => (
              <li key={i.id} className={i.status === 'Cancelled' ? 'gone' : ''}>
                {isOpen && can('orders.cancel') && i.status !== 'Cancelled' ? <input type='checkbox' aria-label={`Choose ${i.name}`} checked={picked.includes(i.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, i.id] : picked.filter((x) => x !== i.id))} /> : <span />}
                <span>{i.quantity} × {i.name}<small>{[...i.options.map((o: Row) => o.choice), i.note, i.cancelReason].filter(Boolean).join(', ')}</small></span>
                {i.status !== 'Cancelled' && STEPS[i.status] && (can('kitchen.update') || (i.status === 'Ready' && can('tables.service'))) ? <button type='button' className='btn btn-secondary small' disabled={busy} onClick={() => change('/orders/items/status', { itemIds: [i.id], status: STEPS[i.status][0] })}>{STEPS[i.status][1]}</button> : <Badge value={i.status} />}
                <b>{money(i.quantity * i.unitPrice)}</b>
              </li>
            ))}
          </ul>
          <div className='od-buttons' style={{ marginTop: 14 }}>
            {editable && can('orders.create') && <Link className='btn btn-secondary small' href={`/admin/pos?bill=${bill.id}`}>Add dishes</Link>}
            {button('Move table', () => setForm(forms.move()), editable && bill.orderType === 'dine_in' && can('orders.edit'))}
            {button('Merge', () => setForm(forms.merge()), editable && !bill.webOrderId && can('orders.edit'))}
            {button('Split bill', () => setOpen('split'), editable && !bill.webOrderId && active.length > 0 && can('orders.edit'))}
            {button('Customer', () => setForm(forms.customer()), isOpen && can('orders.create'))}
            {button(chosen.length ? `Cancel ${chosen.length} chosen` : 'Cancel order', cancel, active.length > 0 && can('orders.cancel'), true)}
          </div>
          {bill.orderType === 'delivery' && can('delivery.manage') && !['Cancelled', 'Refunded'].includes(bill.stage) && !bill.deliveredAt && (
            <><h3>Delivery</h3><div className='od-buttons'>
              {!bill.pickedUpAt && button('Out for delivery', () => change('/orders/delivery', { billId: bill.id, step: 'Out for delivery' }), true)}
              {button('Delivered, paid in cash', () => change('/orders/delivery', { billId: bill.id, step: 'Delivered', method: 'cash' }), true)}
              {isOpen && button('Delivered, paid by UPI', () => change('/orders/delivery', { billId: bill.id, step: 'Delivered', method: 'upi' }), true)}
              <Link className='btn btn-secondary small' href='/admin/delivery'>Choose a rider</Link>
            </div></>
          )}
          <h3>Kitchen tickets</h3>
          <div className='od-buttons'>{tickets.map((t: Row) => button(`Print KOT ${t.kotNumber}`, () => { printTicket(bill, t, items.filter((i: Row) => i.ticketId === t.id && i.status !== 'Cancelled'), settings?.billing.paperWidth); post('/orders/reprint', { billId: bill.id, what: 'KOT' }).then(refresh, () => {}) }, true))}</div>
        </div>
        <div>
          <div className='erp-sum'>
            <div><span>Subtotal</span><span>{money(bill.subtotal)}</span></div>
            {bill.discount > 0 && <div><span>Discount<small>{[bill.discountPercent > 0 && `${bill.discountPercent}%`, bill.couponCode, bill.pointsRedeemed > 0 && `${bill.pointsRedeemed} points`, bill.discountReason].filter(Boolean).join(', ')}</small></span><span>{money(-bill.discount)}</span></div>}
            {bill.serviceCharge > 0 && <div><span>Service charge ({bill.servicePercent}%)</span><span>{money(bill.serviceCharge)}</span></div>}
            {bill.deliveryCharge > 0 && <div><span>Delivery charge</span><span>{money(bill.deliveryCharge)}</span></div>}
            {bill.taxLines.map((t: Row) => <div key={t.rate}><span>GST {t.rate}%{bill.pricesIncludeTax && ' (included)'}</span><span>{money(t.tax)}</span></div>)}
            {bill.roundOff !== 0 && <div><span>Round off</span><span>{money(bill.roundOff)}</span></div>}
            <div className='total'><span>Total</span><span>{money(bill.total)}</span></div>
          </div>
          <div className='od-buttons' style={{ margin: '12px 0' }}>
            {button('Discount', () => setForm(forms.discount()), editable && can('discounts.give', 'discounts.approve'))}
            {button('Coupon', () => setForm(forms.coupon()), editable && can('orders.create'))}
            {button('Use points', () => setForm(forms.points()), editable && Boolean(bill.customerId) && !bill.pointsRedeemed && can('payments.take'))}
            {button('Charges', () => setForm(forms.charges()), editable && can('payments.take'))}
          </div>
          {isOpen && bill.due > 0 && can('payments.take') && <button type='button' className='btn btn-primary' style={{ width: '100%' }} onClick={() => setOpen('pay')}>Take payment {money(bill.due)}</button>}
          <div className='od-buttons' style={{ marginTop: 12 }}>
            {button('Print bill', () => { printBill({ bill, items, payments }, settings?.profile ?? {}, settings?.billing.paperWidth); post('/orders/reprint', { billId: bill.id, what: 'Bill' }).then(refresh, () => {}) }, true)}
            {button(bill.invoiceNumber ? 'Invoice (PDF)' : 'Make invoice', invoice, bill.total > 0 && bill.status !== 'void' && (Boolean(bill.invoiceNumber) || can('payments.take')))}
          </div>
          {payments.length > 0 && <h3>Payments</h3>}
          <ul className='od-items'>
            {payments.map((p: Row) => {
              const left = Math.round((p.amount - paidBack(p.id)) * 100) / 100
              return (
                <li key={p.id}><span /><span>{money(p.amount)} {words(p.method)}{p.tip > 0 && ` + ${money(p.tip)} tip`}<small>{[when(p.paidAt), p.reference || p.paymentId].filter(Boolean).join(' · ')}</small></span>
                  {left > 0 && button('Refund', () => setForm({ title: `Refund for ${money(p.amount)} ${words(p.method)}`, save: 'Give refund', value: { amount: left }, fields: [{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, max: left, step: '0.01', required: true, hint: p.method === 'online' ? 'Razorpay sends it back to the guest.' : 'Give the money to the guest yourself.' }, { name: 'reason', label: 'Reason', required: true }], onSave: (v) => send('/orders/refund', { paymentId: p.id, ...v }) }), can('payments.refund'))}
                </li>
              )
            })}
            {refunds.map((r: Row) => (
              <li key={r.id}><span /><span>{money(-r.amount)} refund<small>{r.reason}</small></span><Badge value={r.status} />
                {r.status === 'pending' && can('payments.refund') && <button type='button' className='btn btn-secondary small' onClick={async () => { const yes = await ask({ title: 'Did Razorpay send this refund?', text: 'Look it up in the Razorpay dashboard under Refunds first.', yes: 'Yes, it is there' }); if (yes) change('/orders/refund/settle', { refundId: r.id, done: true }) }}>Check</button>}</li>
            ))}
          </ul>
          <h3>What happened</h3>
          <ul className='od-events'>{events.map((e: Row, i: number) => <li key={i}><b>{time(e.createdAt)}</b> {e.type}{e.details && `: ${e.details}`}{e.staffName && ` (${e.staffName})`}</li>)}</ul>
        </div>
      </div>
      {form && <FormDialog {...form} onClose={() => setForm(null)} />}
      {open === 'pay' && <PayDialog due={bill.due} onClose={() => setOpen('')} onPay={(rows) => send('/orders/pay', { billId: bill.id, payments: rows })} />}
      {open === 'split' && <SplitDialog items={active} onClose={() => setOpen('')} onSplit={(rows) => send('/orders/split', { billId: bill.id, items: rows })} />}
    </>
  )
}
