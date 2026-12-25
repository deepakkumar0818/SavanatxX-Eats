import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { API_URL } from '../config'

const base = `${API_URL}/api/erp`
export type Row = Record<string, any>

const problem = (error: any) => new Error(error.response?.data?.message
  || (error.isAxiosError ? 'No connection. Please check the internet and try again.' : error.message))

export async function get<T = any>(path: string): Promise<T> {
  try {
    const { data } = await axios.get(base + path, { timeout: 20000 })
    if (!data.success) throw new Error(data.message)
    return data
  } catch (error) { throw problem(error) }
}

/*
 * A request that got no answer may still have been saved. Trying the same thing again then sends the same key,
 * and the server gives the first answer instead of doing it twice.
 */
const unanswered = new Map<string, string>()
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
export async function post<T = any>(path: string, body: object = {}): Promise<T> {
  const same = path + JSON.stringify(body)
  const key = unanswered.get(same) ?? newId()
  unanswered.set(same, key)
  try {
    const { data } = await axios.post(base + path, body, { timeout: 30000, headers: { 'idempotency-key': key } })
    unanswered.delete(same)
    if (!data.success) throw new Error(data.message)
    return data
  } catch (error: any) {
    if (error.response) unanswered.delete(same)
    throw problem(error)
  }
}

export const query = (values: Row) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== '' && value !== null && value !== undefined) params.set(key, String(value))
  return params.size ? `?${params}` : ''
}

/** Loads an address, again every `everyMs`, and when refresh() is called. An empty path loads nothing. */
export function useLoad<T = any>(path: string, everyMs = 0) {
  const [state, setState] = useState<{ path: string; data: T | null; error: string }>({ path: '', data: null, error: '' })
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    if (!path) return
    const id = ++latest.current
    try {
      const data = await get<T>(path)
      if (id === latest.current) setState({ path, data, error: '' })
    } catch (error: any) {
      if (id === latest.current) setState((old) => ({ path, data: old.path === path ? old.data : null, error: error.message }))
    }
  }, [path])
  useEffect(() => {
    refresh()
    if (!everyMs) return undefined
    const timer = setInterval(() => { if (!document.hidden) refresh() }, everyMs)
    const back = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', back)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back) }
  }, [refresh, everyMs])
  const current = state.path === path
  return { data: current ? state.data : null, error: current ? state.error : '', refresh }
}

/** Files need the login too, so they are fetched and then handed to the browser. */
export async function download(path: string) {
  try {
    const { data, headers } = await axios.get(base + path, { responseType: 'blob', timeout: 60000 })
    if (String(headers['content-type']).includes('json')) throw new Error(JSON.parse(await data.text()).message)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(data)
    link.download = /filename="(.+?)"/.exec(headers['content-disposition'] || '')?.[1] ?? 'file'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  } catch (error) { throw problem(error) }
}
