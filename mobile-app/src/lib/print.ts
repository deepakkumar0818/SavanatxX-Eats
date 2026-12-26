import { Directory, File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { address, headers, type Row } from './api'
import { money, when, words } from './format'

/* The same receipt as on the staff website. All amounts come from the server; nothing is calculated here except the halves of GST. */
const safe = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const choices = (i: Row) => [...(i.options ?? []).map((o: Row) => o.choice), i.note].filter(Boolean).join(', ')

const page = (body: string, width: number) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
  @page { size: ${width}mm auto; margin: 3mm } * { margin: 0; box-sizing: border-box }
  body { width: ${width - 6}mm; font: 12px/1.35 sans-serif; color: #000 }
  h1 { font-size: 17px; text-align: center } p { text-align: center } .big { font-size: 20px; font-weight: 700 }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000 }
  td { padding: 2px 0; vertical-align: top } td:last-child { text-align: right; white-space: nowrap } .kot td { font-size: 16px; font-weight: 600 } small { font-size: 12px; font-weight: 400; display: block }
  .sum { display: flex; justify-content: space-between } .total { font-size: 16px; font-weight: 700; border-top: 1px solid #000; margin-top: 3px }
</style><body>${body}</body>`

export const ticketHtml = (order: Row, ticket: Row, items: Row[], width = 80) => page(`<h1>KOT ${safe(ticket.kotNumber)}</h1><p class=big>${order.tableNumber ? `Table ${safe(order.tableNumber)}` : safe(words(order.orderType))}</p>
  <p>${safe(order.orderNumber)} · ${safe(when(ticket.createdAt))}${ticket.waiterName ? ` · ${safe(ticket.waiterName)}` : ''}</p>
  <table class=kot>${items.map((i) => `<tr><td>${i.quantity} × ${safe(i.name)}${choices(i) ? `<small>${safe(choices(i))}</small>` : ''}</td><td></td></tr>`).join('')}</table>
  ${ticket.note ? `<p><b>${safe(ticket.note)}</b></p>` : ''}`, width)

export function billHtml({ bill, items, payments }: Row, shop: Row = {}, width = 80) {
  const d = bill.invoiceDetails ?? {}
  const line = (label: string, value: number, extra = '') => `<div class="sum ${extra}"><span>${safe(label)}</span><span>${safe(money(value))}</span></div>`
  const taxes = (bill.taxLines ?? []).map((t: Row) => { const half = Math.round(t.tax * 50) / 100; return line(`CGST ${t.rate / 2}%`, half) + line(`SGST ${t.rate / 2}%`, Math.round((t.tax - half) * 100) / 100) }).join('')
  return page(`<h1>${safe(d.brand || shop.name || 'The Coterie House')}</h1>
    ${[d.address || shop.address, d.phone || shop.phone, d.gstin && `GSTIN ${d.gstin}`, d.fssai && `FSSAI ${d.fssai}`].filter(Boolean).map((x) => `<p>${safe(x)}</p>`).join('')}
    <p>${bill.invoiceNumber ? `Invoice ${safe(bill.invoiceNumber)}` : 'Bill (not an invoice)'} · ${safe(bill.orderNumber)}</p><p>${bill.tableNumber ? `Table ${safe(bill.tableNumber)} · ` : ''}${safe(when(bill.invoicedAt || bill.createdAt))}</p>
    <table>${items.filter((i: Row) => i.status !== 'Cancelled').map((i: Row) => `<tr><td>${i.quantity} × ${safe(i.name)}${choices(i) ? `<small>${safe(choices(i))}</small>` : ''}</td><td>${safe(money(Math.round(i.quantity * i.unitPrice * 100) / 100))}</td></tr>`).join('')}</table>
    ${line('Subtotal', bill.subtotal)}${bill.discount ? line('Discount', -bill.discount) : ''}${bill.serviceCharge ? line('Service charge', bill.serviceCharge) : ''}${bill.deliveryCharge ? line('Delivery', bill.deliveryCharge) : ''}
    ${taxes}${bill.roundOff ? line('Round off', bill.roundOff) : ''}${line('Total', bill.total, 'total')}${payments.map((p: Row) => line(`Paid ${words(p.method)}`, p.amount)).join('')}${bill.due ? line('To pay', bill.due, 'total') : ''}
    <p style="margin-top:8px">${safe(d.footer || shop.receiptFooter || 'Thank you!')}</p>`, width)
}

/** Opens the print window of Android, for every printer that Android knows. */
export const print = (html: string) => Print.printAsync({ html })

/** Files hold names and amounts, so older ones are removed before a new one is made. */
function folder() {
  const dir = new Directory(Paths.cache, 'shared')
  if (dir.exists) dir.delete()
  dir.create({ intermediates: true })
  return dir
}
export async function share(file: File, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('This device cannot share files.')
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: file.name })
}
const PT = 72 / 25.4
export async function shareReceipt(html: string, name: string, width = 80, lines = 10) {
  const { uri } = await Print.printToFileAsync({ html, width: Math.round(width * PT), height: Math.round((110 + lines * 11) * PT) })
  const file = new File(folder(), `${name.replace(/[^\w-]+/g, '-')}.pdf`)
  await new File(uri).move(file)
  await share(file, 'application/pdf')
}
/** A file that the server makes, such as an invoice or a report. */
export async function shareFromServer(path: string, name: string, mimeType: string) {
  const file = new File(folder(), name.replace(/[^\w.-]+/g, '-'))
  try { await File.downloadFileAsync(address(path), file, { headers: headers() }) } catch { throw new Error('The file could not be loaded. Please try again.') }
  // The server says no with a JSON text instead of a file
  const start = await file.text().then((t) => t.slice(0, 300)).catch(() => '')
  if (start.startsWith('{')) { file.delete(); throw new Error(JSON.parse(start).message ?? 'The file could not be made.') }
  await share(file, mimeType)
}
