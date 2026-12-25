import PDFDocument from 'pdfkit'
import zlib from 'zlib'
import type { Report } from './reports.ts'

// ---------------------------------------------------------------- Excel

const xml = (v: unknown) => String(v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const column = (i: number): string => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + i % 26)

/** A real .xlsx file: a zip with one sheet. Numbers stay numbers, so Excel can add them up. */
export function toExcel(report: Report): Buffer {
  const cell = (value: unknown, r: number, i: number, style = 0) => {
    if (value === null || value === undefined || value === '') return ''
    const at = `r="${column(i)}${r}"`
    return typeof value === 'number' ? `<c ${at} s="${style}"><v>${value}</v></c>` : `<c ${at} s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
  }
  const rows = [
    `<row r="1">${report.columns.map((c, i) => cell(c.label, 1, i, 1)).join('')}</row>`,
    ...report.rows.map((row, n) => `<row r="${n + 2}">${report.columns.map((c, i) => cell(row[c.key], n + 2, i, c.money ? 2 : 0)).join('')}</row>`),
  ]
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  return zip({
    '[Content_Types].xml': `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Report" sheetId="1" r:id="r1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${head}<worksheet xmlns="${main}"><cols>${report.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.key === 'label' ? 32 : 16}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`,
  })
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (data: Buffer) => { let c = 0xffffffff; for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content)
    const packed = zlib.deflateRawSync(data)
    const info = Buffer.alloc(26)
    info.writeUInt16LE(20, 0); info.writeUInt16LE(0x800, 2); info.writeUInt16LE(8, 4); info.writeUInt16LE(0x21, 8)
    info.writeUInt32LE(crc32(data), 10); info.writeUInt32LE(packed.length, 14); info.writeUInt32LE(data.length, 18); info.writeUInt16LE(Buffer.byteLength(name), 22)
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), info, Buffer.from(name), packed)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(offset, 10)
    list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), info, tail, Buffer.from(name))
    offset += 30 + Buffer.byteLength(name) + packed.length
  }
  const directory = Buffer.concat(list)
  const end = Buffer.alloc(18)
  const count = Object.keys(files).length
  end.writeUInt16LE(count, 4); end.writeUInt16LE(count, 6); end.writeUInt32LE(directory.length, 8); end.writeUInt32LE(offset, 12)
  return Buffer.concat([...parts, directory, Buffer.from('PK\x05\x06', 'latin1'), end])
}

// ---------------------------------------------------------------- PDF

// The fonts built into every PDF reader have no rupee sign and only Western letters
const rs = (n: number) => `${n < 0 ? '-' : ''}Rs. ${Math.abs(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const plain = (s: unknown) => String(s ?? '').replaceAll('₹', 'Rs. ').replace(/[^\x20-\x7e\u00a0-\u00ff–—‘’“”•\n]/g, '?')
const finish = (doc: PDFKit.PDFDocument) => new Promise<Buffer>((resolve, reject) => {
  const chunks: Buffer[] = []
  doc.on('data', (d) => chunks.push(d)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject)
  doc.end()
})
const showDay = (d: unknown) => (d ? new Date(d as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '')

function table(doc: PDFKit.PDFDocument, columns: { label: string; width: number; right?: boolean }[], rows: unknown[][]) {
  const left = doc.page.margins.left
  const draw = (cells: unknown[], bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9)
    const height = Math.max(...cells.map((v, i) => doc.heightOfString(plain(v) || ' ', { width: columns[i].width - 6 }))) + 6
    if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage()
    const y = doc.y
    let x = left
    cells.forEach((v, i) => { doc.text(plain(v), x, y + 3, { width: columns[i].width - 6, align: columns[i].right ? 'right' : 'left' }); x += columns[i].width })
    doc.y = y + height
    doc.moveTo(left, doc.y).lineTo(x, doc.y).lineWidth(bold ? 1 : 0.4).strokeColor(bold ? '#861919' : '#dddddd').stroke()
  }
  draw(columns.map((c) => c.label), true)
  rows.forEach((r) => draw(r))
  doc.x = left
}

export function reportPdf(report: Report, subtitle: string) {
  const doc = new PDFDocument({ size: 'A4', layout: report.columns.length > 6 ? 'landscape' : 'portrait', margin: 36 })
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#861919').text(plain(report.title)).fillColor('#222222')
  doc.font('Helvetica').fontSize(10).text(plain(subtitle)).moveDown()
  const width = (doc.page.width - 72) / (report.columns.length + 1)
  table(doc, report.columns.map((c, i) => ({ label: c.label, width: i === 0 ? width * 2 : width, right: Boolean(c.money) })),
    report.rows.map((row) => report.columns.map((c) => (row[c.key] === null || row[c.key] === undefined ? '' : c.money ? rs(row[c.key]).replace('Rs. ', '') : row[c.key]))))
  if (!report.rows.length) doc.moveDown().text('No entries in this period.')
  if (report.note) doc.moveDown().fontSize(9).text(plain(report.note))
  return finish(doc)
}

/** Invoice of an order, or a bill when it has no invoice number yet. */
export function invoicePdf(bill: any, items: any[], payments: any[]) {
  const d = bill.invoice_details
  const doc = new PDFDocument({ size: 'A4', margin: 48 })
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#861919').text(plain(d.brand || d.name)).fillColor('#222222').font('Helvetica').fontSize(10)
  if (d.name !== d.brand) doc.text(plain(d.name))
  for (const line of [d.address, d.phone && `Phone: ${d.phone}`, d.gstin && `GSTIN: ${d.gstin}`, d.fssai && `FSSAI: ${d.fssai}`]) if (line) doc.text(plain(line))
  doc.moveDown().font('Helvetica-Bold').fontSize(13).text(d.gstin ? 'Tax invoice' : 'Bill').font('Helvetica').fontSize(10)
  for (const line of [`Invoice number: ${bill.invoice_number}`, `Date: ${showDay(bill.invoiced_at)}`, `Order: ${bill.order_number}${bill.table_number && `, table ${bill.table_number}`}`,
    bill.customer_name && `Customer: ${bill.customer_name}`]) if (line) doc.text(plain(line))
  doc.moveDown()
  const taxed = Boolean(d.gstin)
  table(doc, [{ label: 'Dish', width: taxed ? 240 : 290 }, { label: 'Qty', width: 45, right: true }, { label: 'Price', width: 80, right: true }, ...(taxed ? [{ label: 'GST %', width: 50, right: true }] : []), { label: 'Amount', width: 84, right: true }],
    items.map((i) => [`${i.name}${i.options.length ? ` (${i.options.map((o: any) => o.choice).join(', ')})` : ''}`, i.quantity, rs(i.unit_price).slice(4), ...(taxed ? [i.tax_rate] : []), rs(i.quantity * i.unit_price).slice(4)]))
  doc.moveDown()
  const sum = (label: string, value: number, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10)
    const y = doc.y
    doc.text(plain(label), 300, y, { width: 140 }); doc.text(rs(value), 440, y, { width: 107, align: 'right' })
    doc.y = y + (bold ? 18 : 15)
  }
  sum('Subtotal', bill.subtotal)
  if (bill.discount) sum('Discount', -bill.discount)
  if (bill.service_charge) sum('Service charge', bill.service_charge)
  if (bill.delivery_charge) sum('Delivery charge', bill.delivery_charge)
  for (const t of bill.tax_lines) {
    const half = Math.round(t.tax * 50) / 100
    sum(`CGST ${t.rate / 2}%${bill.prices_include_tax ? ' (included)' : ''}`, half)
    sum(`SGST ${t.rate / 2}%${bill.prices_include_tax ? ' (included)' : ''}`, t.tax - half)
  }
  if (bill.round_off) sum('Round off', bill.round_off)
  sum('Total', bill.total, true)
  for (const p of payments) sum(`Paid (${p.method})`, p.amount)
  doc.x = 48
  if (d.footer) doc.moveDown().font('Helvetica').fontSize(10).text(plain(d.footer), 48, doc.y, { align: 'center' })
  return finish(doc)
}

export function partyPdf(party: any, payments: any[], details: any) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 })
  const invoice = Boolean(party.invoice_number)
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#861919').text(plain(details.brand)).fillColor('#222222').font('Helvetica').fontSize(10)
  for (const line of [details.address, details.phone && `Phone: ${details.phone}`, details.gstin && `GSTIN: ${details.gstin}`]) if (line) doc.text(plain(line))
  doc.moveDown().font('Helvetica-Bold').fontSize(13).text(invoice ? `Event invoice ${party.invoice_number}` : `Quotation ${party.number}`).font('Helvetica').fontSize(10).moveDown(0.5)
  for (const line of [`Customer: ${party.customer_name}`, party.phone && `Phone: ${party.phone}`, `Event: ${party.event_type}`, `Date: ${showDay(party.event_date)}${party.start_time ? `, ${String(party.start_time).slice(0, 5)}` : ''}`,
    `Guests: ${party.guests}`, party.venue && `Place: ${party.venue}`, party.menu && `Menu: ${party.menu}`]) if (line) doc.text(plain(line))
  doc.moveDown()
  const taxable = party.guests * party.per_person + party.decoration + party.other_charges - party.discount
  table(doc, [{ label: 'Item', width: 360 }, { label: 'Amount', width: 139, right: true }], [
    [`Food: ${party.guests} guests x ${rs(party.per_person)}`, rs(party.guests * party.per_person)], ...(party.decoration ? [['Decoration', rs(party.decoration)]] : []), ...(party.other_charges ? [['Other charges', rs(party.other_charges)]] : []),
    ...(party.discount ? [['Discount', rs(-party.discount)]] : []), ...(party.tax_rate ? [[`GST ${party.tax_rate}%`, rs(party.total - taxable)]] : []), ['Total', rs(party.total)],
    ...payments.map((p) => [`Paid on ${showDay(p.created_at)} (${p.method})`, rs(p.amount)]), ['Still to pay', rs(party.total - payments.reduce((s, p) => s + p.amount, 0))]])
  return finish(doc)
}
