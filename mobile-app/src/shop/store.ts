import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ApiError, newId, request, type Row } from '../lib/api'
import { queryClient, SHOP_MENU, SHOP_OFFERS } from '../lib/queries'
import { secure } from '../lib/storage'
import { toast } from '../ui/toast'

export type Dish = {
  _id: string; name: string; price: number; description: string; image: string; category: string; isVeg: boolean; rating: number; reviews: number
  isBestseller: boolean; markedNew: boolean; offer: string; status: string; deliveryTime: string; spice: string; prepMins: number; allergens: string[]
  stock: number | null; options?: { name: string; required: boolean; max: number; choices: { name: string; price: number }[] }[]
}
export type Offers = { coupons: { code: string; title: string; text: string }[]; loyalty: { pointsPer100: number; pointValue: number; maxShare: number; levels: { name: string; from: number; percent: number }[] } }
export type TableCart = { lines: { key: string; id: string; quantity: number; options: { group: string; choice: string }[]; note: string }[]; requestId: string; receipt: string }
type Cart = Record<string, number>
const NO_CHECKOUT = { couponCode: '', usePoints: false, note: '' }
const KEYS = { token: 'customer-token', user: 'customer-user', address: 'customer-address', device: 'customer-push' }

type Kept = { guestCart: Cart; favourites: string[]; seen: boolean; method: string; areas: { name: string; address: string }[]; area: string; tables: Record<string, TableCart>; lastTable: string }
/** Kept on this phone as on the website. The login, addresses and phone numbers are in the encrypted store instead. */
export const useKept = create<Kept>()(
  persist((): Kept => ({ guestCart: {}, favourites: [], seen: false, method: '', areas: [], area: '', tables: {}, lastTable: '' }), { name: 'shop', storage: createJSONStorage(() => AsyncStorage) }))

type Shop = { ready: boolean; token: string; user: Row | null; cart: Cart; checkout: typeof NO_CHECKOUT; login: boolean; notice: string }
export const useShop = create<Shop>(() => ({ ready: false, token: '', user: null, cart: {}, checkout: NO_CHECKOUT, login: false, notice: '' }))
const { getState: now, setState: set } = useShop

const REJECTED = /log in again|invalid token|session expired|not authorized|authentication failed/i
/** A request of the customer: GET without a body, POST with one. The staff login is never sent along. */
export async function call<T = any>(path: string, body?: object, wait = 20000): Promise<T> {
  const { token } = now()
  try {
    return await request<T>(path, { method: body ? 'POST' : 'GET', headers: { ...(token && { token }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) }, wait)
  } catch (error) {
    if (token && token === now().token && ((error as ApiError).status === 401 || REJECTED.test((error as Error).message))) {
      await signOut()
      set({ login: true, notice: 'Your login has expired. Please log in again. Your cart is saved.' })
    }
    throw error
  }
}

export const openLogin = (notice = '') => set({ login: true, notice })
const loadAccount = async () => {
  const { token } = now()
  const [cart, profile] = await Promise.all([call('/api/cart/list'), call('/api/user/profile')])
  if (token !== now().token) return
  set({ cart: cart.cartData ?? {}, user: profile.data })
  await secure.set(KEYS.user, JSON.stringify(profile.data))
}
export async function startShop() {
  if (!useKept.persist.hasHydrated()) await new Promise<void>((done) => { useKept.persist.onFinishHydration(() => done()); useKept.persist.rehydrate() })
  const token = (await secure.get(KEYS.token)) ?? ''
  if (!token) { set({ cart: useKept.getState().guestCart, ready: true }); return }
  const user = await secure.get(KEYS.user)
  set({ token, user: user ? JSON.parse(user) : null })
  // Without internet the account opens with what is known; the cart comes as soon as there is a connection
  await loadAccount().catch(() => {})
  set({ ready: true })
}
/** Dishes picked before signing in are added to the cart that is saved in the account. */
export async function signIn(path: 'login' | 'register', body: Row) {
  const { token } = await request<{ token: string }>(`/api/user/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 30000)
  const picked = Object.fromEntries(Object.entries(now().cart).filter(([, n]) => n > 0))
  await secure.set(KEYS.token, token)
  set({ token })
  if (Object.keys(picked).length) await call('/api/cart/merge', { items: picked }).then(() => useKept.setState({ guestCart: {} })).catch(() => toast('Some dishes could not be added to your saved cart.', 'bad'))
  await loadAccount().catch(() => {})
  set({ login: false, notice: '' })
}
export async function signOut() {
  const { token } = now()
  const device = await secure.get(KEYS.device)
  // While the login still works: this phone gets no more news about the orders of this account
  if (device && token) await request('/api/user/device/remove', { method: 'POST', headers: { token, 'Content-Type': 'application/json' }, body: JSON.stringify({ token: device }) }, 8000).catch(() => {})
  await Promise.all(Object.values(KEYS).map(secure.remove))
  useKept.setState({ guestCart: {} })
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'mine' })
  set({ token: '', user: null, cart: {}, checkout: NO_CHECKOUT })
}
export const saveUser = async (user: Row) => { set({ user }); await secure.set(KEYS.user, JSON.stringify(user)) }
export const lastAddress = async (): Promise<Row | null> => JSON.parse((await secure.get(KEYS.address)) ?? 'null')
export const keepAddress = (address: Row) => secure.set(KEYS.address, JSON.stringify(address))
export const deviceKey = KEYS.device

/* One change after the other, so that quick taps reach the server in the right order. */
let queue: Promise<unknown> = Promise.resolve()
const saveCart = (action: string, body: object) => {
  if (!now().token) { useKept.setState({ guestCart: now().cart }); return }
  queue = queue.then(() => call(`/api/cart/${action}`, body)).catch((e: ApiError) => { if (e.unanswered) toast('No connection. This change of your cart is only on this phone.', 'bad') })
}
const change = (id: string, by: number) => set(({ cart }) => ({ cart: { ...cart, [id]: Math.max((cart[id] ?? 0) + by, 0) } }))
export const addToCart = (id: string) => { change(id, 1); saveCart('add', { itemId: id }) }
export const removeFromCart = (id: string) => { change(id, -1); saveCart('remove', { itemId: id }) }
export const deleteFromCart = (id: string) => { change(id, -Infinity); saveCart('delete', { itemId: id }) }
export const addMany = (items: { id: string; quantity: number }[]) => { items.forEach((i) => change(i.id, i.quantity)); saveCart('merge', { items: Object.fromEntries(items.map((i) => [i.id, i.quantity])) }) }
export const setCheckout = (more: Partial<typeof NO_CHECKOUT>) => set(({ checkout }) => ({ checkout: { ...checkout, ...more } }))
/** After an order the server has emptied the cart, so it is emptied here too. */
export const finishCheckout = () => { useKept.setState({ method: '' }); set({ checkout: NO_CHECKOUT, cart: {} }) }
export const useCount = () => useShop((s) => Object.values(s.cart).reduce((sum, n) => sum + Math.max(n, 0), 0))

export const toggleFavourite = (id: string) => useKept.setState(({ favourites }) => ({ favourites: favourites.includes(id) ? favourites.filter((x) => x !== id) : [...favourites, id] }))
export const keepTable = (token: string, more: Partial<TableCart>) => useKept.setState(({ tables }) => {
  const next: TableCart = { ...(tables[token] ?? { lines: [], requestId: '', receipt: '' }), ...more }
  const { [token]: _old, ...others } = tables
  return { tables: next.lines.length || next.receipt ? { ...others, [token]: next } : others }
})
export { newId }

const NONE: Dish[] = []
export function useMenu() {
  const focused = useIsFocused()
  const { data, error, refetch } = useQuery({ queryKey: [SHOP_MENU], queryFn: () => call<{ data: Dish[] }>(SHOP_MENU), staleTime: 60000, refetchInterval: focused ? 60000 : false, subscribed: focused })
  return { menu: data?.data ?? NONE, status: data ? 'ready' : error ? 'error' : 'loading', refresh: refetch as () => Promise<unknown> }
}
export const useOffers = () => useQuery({ queryKey: [SHOP_OFFERS], queryFn: () => call<{ offers: Offers }>(SHOP_OFFERS), staleTime: 60000 }).data?.offers
/** Something of the signed-in customer. An empty path loads nothing. */
export function useMine<T = any>(path: string, { body, every = 0 }: { body?: object; every?: number | ((data: T | undefined) => number) } = {}) {
  const token = useShop((s) => s.token)
  const focused = useIsFocused()
  const q = useQuery<T>({
    queryKey: ['mine', token, path], queryFn: () => call<T>(path, body), enabled: Boolean(token && path), subscribed: focused, gcTime: 600000,
    refetchInterval: (query) => (focused && (typeof every === 'function' ? every(query.state.data) : every)) || false,
  })
  return { data: q.data, error: q.error ? (q.error as Error).message : '', refresh: q.refetch as () => Promise<unknown> }
}

const FINISHED = ['Delivered', 'Payment Failed', 'Cancelled']
/** One order of the customer, followed until it is delivered. */
export function useOrder(id: string) {
  const { data, error, refresh } = useMine<{ order: Row }>(`/api/order/mine/${encodeURIComponent(id)}`, { every: (d) => (FINISHED.includes(d?.order.status) ? 0 : 8000) })
  const { ready, token } = useShop()
  return { order: data?.order, error, refresh, signedOut: ready && !token }
}

/** What the cart costs, worked out by the server. `busy` is true while a newer total is on its way. */
export function useQuote() {
  const { token, ready, cart, checkout: { couponCode, usePoints } } = useShop()
  const { menu } = useMenu()
  const focused = useIsFocused()
  const items = menu.filter((d) => cart[d._id] > 0).map((d) => ({ _id: d._id, quantity: cart[d._id] }))
  const wanted = JSON.stringify({ items, couponCode, usePoints })
  const [asked, setAsked] = useState(wanted)
  useEffect(() => { const timer = setTimeout(() => setAsked(wanted), 200); return () => clearTimeout(timer) }, [wanted])
  const on = ready && items.length > 0
  const q = useQuery({ queryKey: ['mine', token, 'quote', asked], queryFn: () => call<{ quote: Row }>('/api/order/quote', JSON.parse(asked)), enabled: on, subscribed: focused, staleTime: 0, gcTime: 30000 })
  const fresh = asked === wanted
  return { items, quote: fresh ? q.data?.quote : undefined, error: fresh && q.error ? (q.error as Error).message : '', busy: on && (!fresh || q.isPending), again: q.refetch }
}
