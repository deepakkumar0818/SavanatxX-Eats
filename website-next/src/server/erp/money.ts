export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export type BillLine = { quantity: number; unitPrice: number; taxRate: number }
export type BillCharges = {
  discountPercent?: number; discountFlat?: number; couponDiscount?: number; pointsDiscount?: number
  servicePercent?: number; deliveryCharge?: number; chargesTaxRate?: number; pricesIncludeTax?: boolean; roundToRupee?: boolean
}

/**
 * The one place where a bill is added up, for every kind of order.
 * A discount is spread over all dishes, so each tax rate applies to what is really paid.
 */
export function calculateBill(lines: BillLine[], charges: BillCharges = {}) {
  const subtotal = round2(lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0))
  const wanted = subtotal * (charges.discountPercent ?? 0) / 100 + (charges.discountFlat ?? 0)
    + (charges.couponDiscount ?? 0) + (charges.pointsDiscount ?? 0)
  const discount = round2(Math.min(wanted, subtotal))
  const share = subtotal ? (subtotal - discount) / subtotal : 0
  const serviceCharge = round2((subtotal - discount) * (charges.servicePercent ?? 0) / 100)
  const deliveryCharge = round2(charges.deliveryCharge ?? 0)

  const byRate = new Map<number, number>()
  const add = (rate: number, amount: number) => byRate.set(rate, (byRate.get(rate) ?? 0) + amount)
  for (const l of lines) add(l.taxRate, l.quantity * l.unitPrice * share)
  if (serviceCharge + deliveryCharge > 0) add(charges.chargesTaxRate ?? 0, serviceCharge + deliveryCharge)

  const taxLines = [...byRate].filter(([, amount]) => amount > 0).sort(([a], [b]) => a - b).map(([rate, amount]) => {
    const taxable = round2(charges.pricesIncludeTax ? amount / (1 + rate / 100) : amount)
    return { rate, taxable, tax: round2(charges.pricesIncludeTax ? amount - taxable : taxable * rate / 100) }
  })
  const taxable = round2(taxLines.reduce((sum, t) => sum + t.taxable, 0))
  const tax = round2(taxLines.reduce((sum, t) => sum + t.tax, 0))
  const exact = round2(taxable + tax)
  const total = charges.roundToRupee ? Math.round(exact) : exact
  return {
    subtotal, discount, serviceCharge, deliveryCharge, taxable, tax,
    taxLines: taxLines.filter((t) => t.rate > 0), roundOff: round2(total - exact), total,
  }
}
