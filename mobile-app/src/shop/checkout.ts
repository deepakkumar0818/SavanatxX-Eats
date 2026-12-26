import * as Crypto from 'expo-crypto'
import { ApiError, type Row } from '../lib/api'
import { openPayment, type Paid } from './pay'
import { call, newId, useShop } from './store'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
export const COLOR = '#861919'

/**
 * Tells the server about a payment. The same payment may be reported again and again, so a lost answer is simply asked again.
 * Razorpay also tells the server by itself, for the case that this phone never comes back.
 */
export async function confirmPaid<T = Row>(path: string, paid: Paid): Promise<T> {
  for (let n = 0; ; n += 1) {
    try { return await call<T>(path, paid) } catch (error) {
      if (!(error as ApiError).unanswered || n >= 3) throw error
      await wait(1500 * (n + 1))
    }
  }
}

/* A cash order whose answer was lost: it may be saved already. */
let open: { requestId: string; body: string } | null = null
/** The number that the server gives the order of this key, see services/orders.js. */
const numberOf = async (requestId: string) => (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${useShop.getState().user?._id}:${requestId}`)).slice(0, 24)

export async function orderWithCash(order: Row): Promise<string> {
  const body = JSON.stringify(order)
  if (open && open.body !== body) {
    // Something was changed in between. First find out if the earlier order went through.
    const id = await numberOf(open.requestId)
    try { await call(`/api/order/mine/${id}`); open = null; return id } catch (error) { if ((error as Error).message !== 'Order not found') throw error }
    open = null
  }
  const { requestId } = (open ??= { requestId: newId(), body })
  for (let n = 0; ; n += 1) {
    try {
      const { orderId } = await call('/api/order/place-cod', { ...order, requestId }, 25000)
      open = null
      return orderId
    } catch (error) {
      if (!(error as ApiError).unanswered) { open = null; throw error }
      if (n >= 1) throw new ApiError('We got no answer from the restaurant. Tap once more: your order is never placed twice.', 0, true)
      await wait(1500)
    }
  }
}

/** Pays online. Gives the number of the order and if the payment is confirmed, or null when the customer went back. */
export async function orderOnline(order: Row, person: { name: string; email: string; contact: string }): Promise<{ orderId: string; paid: boolean } | null> {
  const { order: bill, orderId, key } = await call('/api/order/create-razorpay', order, 30000)
  let paid: Paid | null = null
  try {
    paid = await openPayment({ key, order_id: bill.id, amount: bill.amount, currency: bill.currency, name: 'The Coterie House', description: `Order #${orderId.slice(-8).toUpperCase()}`, prefill: person, theme: { color: COLOR } })
  } finally {
    // A UPI app sometimes takes the money although the window reports a problem
    if (!paid) { const known = await call(`/api/order/mine/${orderId}`).catch(() => null); if (known?.order.payment) return { orderId, paid: true } }
  }
  if (!paid) return null
  try { await confirmPaid('/api/order/verify-razorpay', paid); return { orderId, paid: true } } catch (error) {
    if ((error as ApiError).unanswered) return { orderId, paid: false }
    throw new Error(`We could not confirm your payment. Please contact us with payment ID ${paid.razorpay_payment_id}.`)
  }
}
