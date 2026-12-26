import * as Crypto from 'expo-crypto'

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://the-coterie-house.vercel.app').replace(/\/+$/, '')
export type Row = Record<string, any>

/** `unanswered`: nobody knows if the server got it, so it may only be sent again with the same key. */
export class ApiError extends Error {
  status: number
  unanswered: boolean
  constructor(message: string, status = 0, unanswered = false) { super(message); this.status = status; this.unanswered = unanswered }
}

/** Who is signed in. Set by session.ts, so that this file needs to know nothing about screens. */
export const access = { token: '', branch: '', onExpired: () => {} }
export const headers = (): Record<string, string> => ({ ...(access.token && { token: access.token }), ...(access.branch && { branch: access.branch }) })

/** "/orders" is an address of the ERP, "/api/food/list" is used as it is. */
export const address = (path: string) => API_URL + (path.startsWith('/api/') ? path : `/api/erp${path}`)

type Init = RequestInit & { headers?: Record<string, string> }
/** One request without any login. Staff and customers add their own. */
export async function request<T>(path: string, init: Init, wait: number): Promise<T> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), wait)
  let response: Response
  let data: any
  try {
    response = await fetch(address(path), { ...init, signal: stop.signal })
    data = await response.json().catch(() => null)
  } catch {
    throw new ApiError('No connection. Please check the internet and try again.', 0, true)
  } finally { clearTimeout(timer) }
  if (data?.success) return data
  if (data?.message) throw new ApiError(data.message, response.status || 200)
  // Not an answer of our server, for example a page of a hotel Wi-Fi or a server that is restarting
  if (response.status === 404) throw new ApiError('The website does not know this yet. It needs the newest version.', 404)
  throw new ApiError('The server did not answer properly. Please try again.', response.status, true)
}

async function ask<T>(path: string, init: Init, wait: number): Promise<T> {
  const token = access.token
  try { return await request<T>(path, { ...init, headers: { ...headers(), ...init.headers } }, wait) } catch (error) {
    if ((error as ApiError).status === 401 && token && token === access.token) access.onExpired()
    throw error
  }
}

export const get = <T = any>(path: string) => ask<T>(path, { method: 'GET' }, 20000)

export const newId = () => Crypto.randomUUID().replace(/-/g, '')
/*
 * A request that got no answer may still have been saved. Trying the same thing again then sends the same key,
 * and the server gives the first answer instead of doing it twice.
 */
const unanswered = new Map<string, string>()
export async function post<T = any>(path: string, body: object = {}): Promise<T> {
  const same = path + JSON.stringify(body)
  const key = unanswered.get(same) ?? newId()
  unanswered.set(same, key)
  try {
    const data = await ask<T>(path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'idempotency-key': key } }, 30000)
    unanswered.delete(same)
    return data
  } catch (error) {
    if (!(error as ApiError).unanswered) unanswered.delete(same)
    throw error
  }
}
export const upload = <T = any>(path: string, form: FormData) => ask<T>(path, { method: 'POST', body: form }, 60000)

export const query = (values: Row) => {
  const parts = Object.entries(values).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
  return parts.length ? `?${parts.join('&')}` : ''
}
