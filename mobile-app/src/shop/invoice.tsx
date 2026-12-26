import { Platform, View } from 'react-native'
import { restaurant } from '@site/config/restaurant'
import { rupees } from '@site/utils/money'
import type { Row as Data } from '../lib/api'
import { print, shareReceipt } from '../lib/print'
import { useAct } from '../lib/queries'
import { sums } from './bill'
import { Btn } from './ui'

const safe = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const long = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
/** The number that the website prints on the same invoice. */
export const invoiceNumber = (o: Data) => { const d = new Date(new Date(o.date).getTime() + 330 * 60000); return `INV-${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}-${o._id.slice(-6).toUpperCase()}` }
const page = (body: string) => `<!doctype html><meta charset="utf-8"><style>@page{margin:14mm}*{box-sizing:border-box;margin:0}body{font:14px/1.5 sans-serif;color:#241817}h1{color:#861919;font-size:26px}h2{font-size:22px;letter-spacing:2px}h4{margin-bottom:4px;color:#861919}.top,.info{display:flex;justify-content:space-between;gap:24px;padding-bottom:16px;margin-bottom:16px;border-bottom:2px solid #e8b76a}.info{border-bottom:0}.info div{flex:1}table{width:100%;border-collapse:collapse}th{background:#2b100e;color:#fff}th,td{padding:8px;text-align:left;border-bottom:1px solid #eee0d3}td:last-child,th:last-child{text-align:right}.sum{display:flex;justify-content:space-between;padding:5px 8px;margin-left:45%}.total{font-size:18px;font-weight:700;border-top:2px solid #861919}p.end{margin-top:26px;text-align:center}</style>${body}`
const line = ([a, b]: [string, string], more = '') => `<div class="sum ${more}"><span>${safe(a)}</span><span>${safe(b)}</span></div>`

export function invoiceHtml(o: Data) {
  const a = o.address
  return page(`<div class=top><div><h1>${safe(restaurant.name)}</h1></div><div><h2>INVOICE</h2><p>${safe(invoiceNumber(o))}</p></div></div>
    <div class=info><div><h4>From</h4><p><b>${safe(restaurant.name)}</b></p>${[...restaurant.address, `Phone: ${restaurant.phone}`, `Email: ${restaurant.email}`].map((x) => `<p>${safe(x)}</p>`).join('')}</div>
    <div><h4>Bill To</h4><p><b>${safe(a.firstName)} ${safe(a.lastName)}</b></p><p>${safe(a.street)}</p><p>${safe(a.city)}, ${safe(a.state)} - ${safe(a.zipCode ?? a.zipcode)}</p><p>Phone: ${safe(a.phone)}</p><p>Email: ${safe(a.email)}</p></div>
    <div><h4>Invoice Details</h4><p>Order ID: #${safe(o._id.slice(-8).toUpperCase())}</p><p>Date: ${safe(long(o.date))}</p><p>Payment: ${o.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Online Payment'}</p><p>Status: ${o.payment ? 'Paid' : 'Pending'}</p></div></div>
    <table><tr><th>#</th><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>${o.items.map((i: Data, n: number) => `<tr><td>${n + 1}</td><td>${safe(i.name)}</td><td>${i.quantity}</td><td>${safe(rupees(i.price))}</td><td>${safe(rupees(i.price * i.quantity))}</td></tr>`).join('')}</table><br>
    ${sums(o).map((s) => line(s)).join('')}${line(['Grand Total', rupees(o.amount)], 'total')}<p class=end>Thank you for ordering with us!<br><small>This is a computer-generated invoice and does not require a signature.</small></p>`)
}
/** The bill of a visit at a table. All amounts come from the server. */
export function receiptHtml(r: Data) {
  const d = r.invoiceDetails ?? {}
  const rows = ([['Dishes', r.subtotal], ['Discount', -r.discount], ['Service charge', r.serviceCharge], ['Delivery charge', r.deliveryCharge], ...(r.taxLines ?? []).map((t: Data) => [`GST ${t.rate}%${r.pricesIncludeTax ? ' (included)' : ''}`, t.tax]), ['Round off', r.roundOff]] as [string, number][]).filter(([, n]) => n)
  return page(`<div class=top><div><h1>${safe(d.name || restaurant.name)}</h1>${[d.address || restaurant.address.join(', '), d.gstin && `GSTIN ${d.gstin}`, d.fssai && `FSSAI ${d.fssai}`].filter(Boolean).map((x) => `<p>${safe(x)}</p>`).join('')}</div><div><h2>${r.invoiceNumber ? (d.gstin ? 'TAX INVOICE' : 'INVOICE') : 'BILL'}</h2><p>${safe(r.invoiceNumber)}</p><p>${r.tableNumber ? `Table ${safe(r.tableNumber)}` : `Order ${safe(r.orderNumber)}`}</p>${r.paidAt ? `<p>${safe(long(r.paidAt))}</p>` : ''}</div></div>
    <table><tr><th>Item</th><th>Qty</th><th>Total</th></tr>${r.orders.flatMap((o: Data) => o.items).map((i: Data) => `<tr><td>${safe(i.name)}${i.options ? ` (${safe(i.options)})` : ''}</td><td>${i.quantity}</td><td>${safe(rupees(i.price * i.quantity))}</td></tr>`).join('')}</table><br>
    ${rows.map(([a, n]) => line([a, `${n < 0 ? '−' : ''}${rupees(Math.abs(n))}`])).join('')}${line(['Total', rupees(r.total)], 'total')}${r.payments.map((p: Data) => line([`Paid${p.tip > 0 ? ` (with ${rupees(p.tip)} tip)` : ''}`, rupees(p.amount + p.tip)])).join('')}<p class=end>Thank you!</p>`)
}
export function PaperButtons({ html, name }: { html: () => string; name: string }) {
  const { busy, act } = useAct()
  return <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}><Btn small grow kind='outline' icon='print' label='Print' disabled={busy} onPress={() => { act(() => print(html())) }} />{Platform.OS !== 'web' && <Btn small grow kind='outline' icon='send' label='Save PDF' disabled={busy} onPress={() => { act(() => shareReceipt(html(), name, 210, 14)) }} />}</View>
}
export const InvoiceButtons = ({ order }: { order: Data }) => <PaperButtons html={() => invoiceHtml(order)} name={invoiceNumber(order)} />
