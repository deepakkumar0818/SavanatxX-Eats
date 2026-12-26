import { View } from 'react-native'
import { rupees } from '@site/utils/money'
import type { Row as Data } from '../lib/api'
import { K, Row, T } from './ui'

/** What the server worked out for the cart. */
export const QuoteLines = ({ quote, first = 'Item Total', total = 'To Pay' }: { quote: Data; first?: string; total?: string }) => (
  <View>
    <Row left={first} right={rupees(quote.subtotal)} />
    {quote.discount > 0 && <Row color={K.green} left={quote.discountLabel} right={`−${rupees(quote.discount)}`} />}
    {quote.pointsDiscount > 0 && <Row color={K.green} left={`${quote.pointsRedeemed} points`} right={`−${rupees(quote.pointsDiscount)}`} />}
    {quote.deliveryCharge > 0 && <Row left='Delivery charge' right={rupees(quote.deliveryCharge)} />}
    {quote.tax > 0 && <Row left={`GST${quote.taxIncluded ? ' (included)' : ''}`} right={rupees(quote.tax)} />}
    <View style={{ marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#d8cbbd' }}><Row bold s={18} left={total} right={rupees(quote.total)} /></View>
  </View>
)

/** The same reading of an order as OrderBill.jsx: older orders have no subtotal, and their amount held a delivery fee. */
export function orderTotals({ items, amount, subtotal: saved, discount = 0, tax = 0, deliveryCharge = 0 }: Data) {
  const subtotal: number = saved || items.reduce((sum: number, i: Data) => sum + i.price * i.quantity, 0)
  if (tax || deliveryCharge) return { subtotal, discount, deliveryFee: deliveryCharge, tax, taxIncluded: amount < subtotal - discount + deliveryCharge + tax - 0.5 }
  return { subtotal, discount, deliveryFee: Math.max(amount + discount - subtotal, 0), tax: 0, taxIncluded: false }
}
export const discountLabel = ({ couponCode, pointsRedeemed }: Data) => ['Discount', couponCode && `(${couponCode})`, pointsRedeemed > 0 && `(${pointsRedeemed} points)`].filter(Boolean).join(' ')
export const sums = (order: Data): [string, string][] => {
  const { subtotal, deliveryFee, discount, tax, taxIncluded } = orderTotals(order)
  return ([['Subtotal', rupees(subtotal)], deliveryFee > 0 && ['Delivery fee', rupees(deliveryFee)], discount > 0 && [discountLabel(order), `−${rupees(discount)}`], tax > 0 && [taxIncluded ? 'GST (included)' : 'GST', rupees(tax)]] as ([string, string] | false)[]).filter((x): x is [string, string] => Boolean(x))
}
export const OrderBill = ({ order }: { order: Data }) => (
  <View style={{ paddingTop: 16, borderTopWidth: 1, borderTopColor: '#e3d2c1' }}>
    {order.items.map((i: Data, n: number) => <Row key={n} left={`${i.quantity} × ${i.name}`} right={rupees(i.price * i.quantity)} />)}
    <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e3d2c1' }}>{sums(order).map(([a, b]) => <Row key={a} left={a} right={b} />)}<Row bold s={18} left='Total' right={rupees(order.amount)} /></View>
  </View>
)

const cash = (n: number) => rupees(Math.round(Number(n) * 100) / 100)
/** What stands between the dishes and the total of a table: discount, service charge, GST. Nothing if there is none of it. */
export function BillLines({ bill }: { bill: Data }) {
  const rows = ([['Discount', -bill.discount, bill.couponCode], ['Service charge', bill.serviceCharge], ['Delivery charge', bill.deliveryCharge],
    ...(bill.taxLines ?? []).flatMap(({ rate, tax }: Data) => { const half = Math.round(tax * 50) / 100; const note = bill.pricesIncludeTax ? 'included' : ''; return [[`CGST ${rate / 2}%`, half, note], [`SGST ${rate / 2}%`, Math.round((tax - half) * 100) / 100, note]] }),
    ['Round off', bill.roundOff]] as [string, number, string?][]).filter(([, n]) => n)
  return rows.length ? <><Row left='Dishes' right={cash(bill.subtotal)} />{rows.map(([label, n, note]) => <Row key={label} s={14} color={K.soft} left={`${label}${note ? ` (${note})` : ''}`} right={`${n < 0 ? '−' : ''}${cash(Math.abs(n))}`} />)}</> : null
}
export const Total = ({ left, right }: { left: string; right: number }) => <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: K.border }}><Row bold left={left} right={cash(right)} /></View>
export { cash }
export const Note = ({ children }: { children: string }) => <T s={13} c={K.muted} center>{children}</T>
