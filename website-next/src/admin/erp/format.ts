const zone = { timeZone: 'Asia/Kolkata' } as const
export const money = (n: number | null | undefined) => (n === null || n === undefined ? '–'
  : `${n < 0 ? '−' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`)
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('en-IN', { maximumFractionDigits: 3 }))
export const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...zone }) : '–')
export const time = (d: string | null | undefined) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', ...zone }) : '–')
export const when = (d: string | null | undefined) => (d ? `${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...zone })}, ${time(d)}` : '–')
/** Today's date in India as 2027-01-31 */
export const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
export const ago = (d: string) => {
  const m = Math.max(Math.floor((Date.now() - Date.parse(d)) / 60000), 0)
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} days`
}
export const words = (s: string | null | undefined) => {
  const known: Record<string, string> = { dine_in: 'Dine-in', upi: 'UPI', qr: 'QR', pos: 'POS', online: 'Online', aggregator: 'Swiggy / Zomato' }
  const text = String(s ?? '')
  return known[text] ?? (text ? text[0].toUpperCase() + text.slice(1).replaceAll('_', ' ') : '–')
}
/** 1500 g is easier to read as 1.5 kg */
export const amountOf = (n: number, unit: string) => (unit === 'g' && Math.abs(n) >= 1000 ? `${num(n / 1000)} kg` : unit === 'ml' && Math.abs(n) >= 1000 ? `${num(n / 1000)} litre` : `${num(n)} ${unit === 'piece' ? (n === 1 ? 'piece' : 'pieces') : unit}`)
/** Opens a WhatsApp chat. Indian numbers are often written without 91. */
export const whatsappLink = (phone?: string) => {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '')
  return digits.length < 10 ? '' : `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`
}
