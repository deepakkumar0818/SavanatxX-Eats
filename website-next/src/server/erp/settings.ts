import { query } from '../config/db.js'
import { LOYALTY } from '../config/offers.js'

/** Starting values. Nothing here is invented: tax, GSTIN and licence numbers stay empty until the restaurant fills them in. */
export const DEFAULTS = {
  profile: { name: '', address: '', phone: '', email: '', logo: '/logo.png' },
  tax: { legalName: '', gstin: '', fssai: '', defaultRate: 0, pricesIncludeTax: false },
  billing: {
    invoicePrefix: '', servicePercent: 0, roundToRupee: false, discountApprovalPercent: 10, receiptFooter: '', paperWidth: 80,
  },
  kitchen: { stockEvent: 'cooking' },
  stock: { allowNegative: false, expiryAlertDays: 7 },
  booking: { durationMins: 90, bufferMins: 15 },
  delivery: { charge: 0, freeAbove: 0 },
  loyalty: LOYALTY,
  messages: { orderAccepted: true, orderReady: true, bookingConfirmed: true, bookingReminder: true, lowStock: true },
}
export type Settings = typeof DEFAULTS
export type SettingsKey = keyof Settings

const cache = new Map<string, { at: number; value: Settings }>()
export const forgetSettings = () => cache.clear()

export async function getSettings(branchId = 'main'): Promise<Settings> {
  const known = cache.get(branchId)
  if (known && Date.now() - known.at < 10000) return known.value
  const { rows } = await query('select key, value from coterie.settings where branch_id = $1', [branchId])
  const saved = Object.fromEntries(rows.map((r: any) => [r.key, r.value]))
  const value = Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, start]) => [key, { ...start, ...saved[key] }])
  ) as Settings
  cache.set(branchId, { at: Date.now(), value })
  return value
}

/** GST is only charged once a GSTIN has been entered. */
export const taxRate = ({ tax }: Settings, own?: number | null) => (tax.gstin ? own ?? tax.defaultRate : 0)
