import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ApiError, newId, post, type Row } from './api'
import { round2 } from './format'
import { branchNow, useSession } from './session'
import { secure } from './storage'

// ---------------------------------------------------------------- the order being taken

export type Option = { group: string; choice: string; price: number }
export type Line = { key: string; id: string; name: string; price: number; quantity: number; options: Option[]; note: string }
export type Details = { orderType: string; channel: string; tableId: string; guests: string; phone: string; customerName: string; address: string; deliveryCharge: string; externalRef: string; note: string; priority: boolean }
export type Bill = { id: string; orderNumber: string; tableNumber: string; orderType: string }
export const EMPTY: Details = { orderType: 'dine_in', channel: 'pos', tableId: '', guests: '', phone: '', customerName: '', address: '', deliveryCharge: '', externalRef: '', note: '', priority: false }

/** Only for showing. The server works out every price again from the menu. */
export const priceOf = (l: Line) => l.price + l.options.reduce((sum, o) => sum + o.price, 0)
export const totalOf = (lines: Line[]) => round2(lines.reduce((sum, l) => sum + l.quantity * priceOf(l), 0))
export const countOf = (lines: Line[]) => lines.reduce((n, l) => n + l.quantity, 0)
export const dishCount = (lines: Line[]) => { const n = countOf(lines); return `${n} dish${n === 1 ? '' : 'es'}` }

type Cart = {
  lines: Line[]; details: Details; addTo: Bill | null; owner: string
  /** The server saves an order with the same number only once. Every change of the order gives it a new one. */
  requestId: string
  add: (dish: Row, options?: Option[], note?: string) => void
  change: (key: string, by: number) => void
  note: (key: string, note: string) => void
  set: (values: Partial<Details>) => void
  begin: (values: { addTo?: Bill | null; tableId?: string }) => void
  fill: (lines: Line[], details: Details, addTo: Bill | null) => void
  clear: () => void
}
export const useCart = create<Cart>()(persist((set) => {
  const update = (work: (c: Cart) => Partial<Cart>) => set((c) => ({ ...work(c), requestId: newId(), owner: useSession.getState().me?.id ?? '' }))
  return {
    lines: [], details: EMPTY, addTo: null, owner: '', requestId: newId(),
    add: (dish, options = [], note = '') => update(({ lines }) => {
      const key = JSON.stringify([dish.id, options.map((o) => [o.group, o.choice]), note])
      return { lines: lines.some((l) => l.key === key) ? lines.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l)) : [...lines, { key, id: dish.id, name: dish.name, price: dish.price, quantity: 1, options, note }] }
    }),
    change: (key, by) => update(({ lines }) => ({ lines: lines.map((l) => (l.key === key ? { ...l, quantity: l.quantity + by } : l)).filter((l) => l.quantity > 0) })),
    note: (key, note) => update(({ lines }) => ({ lines: lines.map((l) => (l.key === key ? { ...l, note } : l)) })),
    set: (values) => update(({ details }) => ({ details: { ...details, ...values } })),
    begin: ({ addTo = null, tableId = '' }) => update(({ details }) => ({ addTo, details: tableId ? { ...details, orderType: 'dine_in', channel: 'pos', tableId } : details })),
    fill: (lines, details, addTo) => update(() => ({ lines, details, addTo })),
    clear: () => update(({ details }) => ({ lines: [], details: { ...EMPTY, orderType: details.orderType, channel: details.channel }, addTo: null })),
  }
}, {
  name: 'pos-cart', storage: createJSONStorage(() => AsyncStorage), version: 1,
  // A guest's phone number and address are not written to the open storage of the phone
  partialize: ({ lines, details, addTo, requestId, owner }) => ({ lines, addTo, requestId, owner, details: { ...details, phone: '', customerName: '', address: '' } }),
}))

// ---------------------------------------------------------------- orders on their way to the server

export type Waiting = {
  id: string; at: number; staff: string; branch: string; title: string; total: number
  lines: Line[]; details: Details; addTo: Bill | null
  /** Why the server said no. Empty while it had no answer yet. */
  refused: string
}
type Private = Pick<Details, 'phone' | 'customerName' | 'address'>
const vault = (id: string) => `order-${id}`

export const useOutbox = create<{ orders: Waiting[] }>()(persist((): { orders: Waiting[] } => ({ orders: [] }), { name: 'pos-outbox', storage: createJSONStorage(() => AsyncStorage), version: 1 }))
const put = (order: Waiting) => useOutbox.setState(({ orders }) => ({ orders: [...orders.filter((o) => o.id !== order.id), order] }))
export const dropWaiting = async (id: string) => { useOutbox.setState(({ orders }) => ({ orders: orders.filter((o) => o.id !== id) })); await secure.remove(vault(id)) }

const bodyOf = (o: Waiting, secret: Private) => ({
  ...o.details, ...secret, ...(o.addTo && { billId: o.addTo.id, orderType: o.addTo.orderType }), requestId: o.id,
  items: o.lines.map((l) => ({ id: l.id, quantity: l.quantity, note: l.note, options: l.options.map(({ group, choice }) => ({ group, choice })) })),
})
const onTheWay = new Set<string>()
/** Sends one order. Because of its number it can be sent again and again and is still only one order. */
async function deliver(order: Waiting): Promise<Row | null> {
  if (onTheWay.has(order.id)) return null
  onTheWay.add(order.id)
  try {
    const secret = JSON.parse((await secure.get(vault(order.id))) ?? '{}') as Private
    const answer = await post('/orders/create', bodyOf(order, secret))
    await dropWaiting(order.id)
    return answer
  } finally { onTheWay.delete(order.id) }
}

/** Gives the saved bill, or null when there was no answer: then the order waits and is sent again by itself. */
export async function sendOrder(title: string): Promise<Row | null> {
  const { lines, details, addTo, requestId } = useCart.getState()
  const { phone, customerName, address } = details
  const order: Waiting = { id: requestId, at: Date.now(), staff: useSession.getState().me?.id ?? '', branch: branchNow(), title, total: totalOf(lines), lines, addTo, refused: '', details: { ...details, phone: '', customerName: '', address: '' } }
  // Written down first, so that the order survives if the phone switches off while sending
  await secure.set(vault(order.id), JSON.stringify({ phone, customerName, address }))
  put(order)
  try {
    const answer = await deliver(order)
    useCart.getState().clear()
    return answer
  } catch (error) {
    if ((error as ApiError).unanswered) { useCart.getState().clear(); return null }
    await dropWaiting(order.id) // refused: the order stays in the cart, to be corrected
    throw error
  }
}

const FRESH = 30 * 60000
/** After half an hour somebody has to decide: the guests may have left. */
export const isOld = (o: Waiting) => Date.now() - o.at > FRESH
export const isMine = (o: Waiting) => o.staff === (useSession.getState().me?.id ?? '') && o.branch === branchNow()

export async function retry(order: Waiting) {
  try { return await deliver(order) } catch (error) {
    if (!(error as ApiError).unanswered && (error as ApiError).status !== 401) put({ ...order, refused: (error as Error).message })
    throw error
  }
}
export async function retryAll() {
  let sent = 0
  for (const order of useOutbox.getState().orders.filter((o) => !o.refused && !isOld(o) && isMine(o))) {
    try { if (await retry(order)) sent++ } catch (error) { if ((error as ApiError).unanswered) break }
  }
  return sent
}
export async function backToCart(order: Waiting) {
  const secret = JSON.parse((await secure.get(vault(order.id))) ?? '{}') as Private
  useCart.getState().fill(order.lines, { ...order.details, ...secret }, order.addTo)
  await dropWaiting(order.id)
}
