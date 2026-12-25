import { money, when, words } from './format'
import type { Row } from './api'

const safe = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const choices = (i: Row) => [...(i.options ?? []).map((o: Row) => o.choice), i.note].filter(Boolean).join(', ')

/** Prints on whatever printer the browser knows. Receipt printers work too: choose them once in the print window. */
function print(title: string, body: string, width: number) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.title = title
  frame.srcdoc = `<!doctype html><title>${safe(title)}</title><style>
    @page { size: ${width}mm auto; margin: 3mm } * { margin: 0; box-sizing: border-box }
    body { width: ${width - 6}mm; font: 12px/1.35 system-ui, sans-serif; color: #000 }
    h1 { font-size: 17px; text-align: center } p { text-align: center } .big { font-size: 20px; font-weight: 700 }
    table { width: 100%; border-collapse: collapse; margin: 6px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000 }
    td { padding: 2px 0; vertical-align: top } td:last-child { text-align: right; white-space: nowrap } .kot td { font-size: 16px; font-weight: 600 } small { font-size: 12px; font-weight: 400; display: block }
    .sum { display: flex; justify-content: space-between } .total { font-size: 16px; font-weight: 700; border-top: 1px solid #000; margin-top: 3px }
  </style><body>${body}</body>`
  frame.onload = () => {
    frame.contentWindow!.focus()
    frame.contentWindow!.print()
    setTimeout(() => frame.remove(), 60000)
  }
  document.body.append(frame)
}

export function printTicket(order: Row, ticket: Row, items: Row[], width = 80) {
  print(`KOT ${ticket.kotNumber}`, `<h1>KOT ${safe(ticket.kotNumber)}</h1><p class=big>${order.tableNumber ? `Table ${safe(order.tableNumber)}` : safe(words(order.orderType))}</p>
    <p>${safe(order.orderNumber)} · ${safe(when(ticket.createdAt))}${ticket.waiterName ? ` · ${safe(ticket.waiterName)}` : ''}</p>
    <table class=kot>${items.map((i) => `<tr><td>${i.quantity} × ${safe(i.name)}${choices(i) ? `<small>${safe(choices(i))}</small>` : ''}</td><td></td></tr>`).join('')}</table>
    ${ticket.note ? `<p><b>${safe(ticket.note)}</b></p>` : ''}`, width)
}

export function printBill({ bill, items, payments }: Row, shop: Row, width = 80) {
  const d = bill.invoiceDetails ?? {}
  const line = (label: string, value: number, extra = '') => `<div class="sum ${extra}"><span>${safe(label)}</span><span>${safe(money(value))}</span></div>`
  const taxes = bill.taxLines.map((t: Row) => { const half = Math.round(t.tax * 50) / 100; return line(`CGST ${t.rate / 2}%`, half) + line(`SGST ${t.rate / 2}%`, Math.round((t.tax - half) * 100) / 100) }).join('')
  print(`Bill ${bill.orderNumber}`, `<h1>${safe(d.brand || shop.name || 'The Coterie House')}</h1>
    ${[d.address || shop.address, d.phone || shop.phone, d.gstin && `GSTIN ${d.gstin}`, d.fssai && `FSSAI ${d.fssai}`].filter(Boolean).map((x) => `<p>${safe(x)}</p>`).join('')}
    <p>${bill.invoiceNumber ? `Invoice ${safe(bill.invoiceNumber)}` : 'Bill (not an invoice)'} · ${safe(bill.orderNumber)}</p><p>${bill.tableNumber ? `Table ${safe(bill.tableNumber)} · ` : ''}${safe(when(bill.invoicedAt || bill.createdAt))}</p>
    <table>${items.filter((i: Row) => i.status !== 'Cancelled').map((i: Row) => `<tr><td>${i.quantity} × ${safe(i.name)}${choices(i) ? `<small>${safe(choices(i))}</small>` : ''}</td><td>${safe(money(i.quantity * i.unitPrice))}</td></tr>`).join('')}</table>
    ${line('Subtotal', bill.subtotal)}${bill.discount ? line('Discount', -bill.discount) : ''}${bill.serviceCharge ? line('Service charge', bill.serviceCharge) : ''}${bill.deliveryCharge ? line('Delivery', bill.deliveryCharge) : ''}
    ${taxes}${bill.roundOff ? line('Round off', bill.roundOff) : ''}${line('Total', bill.total, 'total')}${payments.map((p: Row) => line(`Paid ${words(p.method)}`, p.amount)).join('')}${bill.due ? line('To pay', bill.due, 'total') : ''}
    <p style="margin-top:8px">${safe(d.footer || 'Thank you!')}</p>`, width)
}
