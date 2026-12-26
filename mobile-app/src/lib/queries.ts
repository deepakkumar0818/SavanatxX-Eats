import { useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { ApiError, get, query, type Row } from './api'
import { success, warn } from './feel'
import { toast } from '../ui/toast'

const DAY = 86400000
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 3000, gcTime: DAY, retry: (n, error) => (error as ApiError).unanswered && n < 2, networkMode: 'offlineFirst' }, mutations: { networkMode: 'always' } },
})
/** Only menus with the table names are kept on the phone. Guests, bills and money are always asked again. */
export const MENU = '/pos/menu'
/** The public menu and offers for customers */
export const SHOP_MENU = '/api/food/list'
export const SHOP_OFFERS = '/api/order/offers'
export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'menu-cache', throttleTime: 3000 })
export const persistOptions = { persister, maxAge: 3 * DAY, dehydrateOptions: { shouldDehydrateQuery: (q: { queryKey: readonly unknown[]; state: { status: string } }) => [MENU, SHOP_MENU, SHOP_OFFERS].includes(q.queryKey[0] as string) && q.state.status === 'success' } }

/** Loads an address, again every `everyMs` while its screen is open. An empty path loads nothing. */
export function useLoad<T = any>(path: string, everyMs = 0) {
  const focused = useIsFocused()
  const { data, error, refetch, dataUpdatedAt } = useQuery<T>({ queryKey: [path], queryFn: () => get<T>(path), enabled: Boolean(path), refetchInterval: focused && everyMs ? everyMs : false, subscribed: focused })
  return { data: path ? data : undefined, error: path && error ? (error as Error).message : '', refresh: refetch as () => Promise<unknown>, at: dataUpdatedAt }
}
export type Loaded<T = any> = ReturnType<typeof useLoad<T>>
/** Short lists that are needed whole, for choosing from. */
export const useAll = (path: string) => { const loaded = useLoad(path ? `${path}?all=1` : ''); return { ...loaded, rows: (loaded.data?.rows ?? []) as Row[] } }

export function usePages(path: string, params: Row, everyMs = 0) {
  const focused = useIsFocused()
  const base = path + query(params)
  const q = useInfiniteQuery({
    queryKey: [path, base], initialPageParam: 1, subscribed: focused, refetchInterval: focused && everyMs ? everyMs : false,
    queryFn: ({ pageParam }) => get(base + (base.includes('?') ? '&' : '?') + `page=${pageParam}`),
    getNextPageParam: (last: Row) => (last.page < last.pages ? last.page + 1 : undefined),
  })
  // A new order moves the others one place on, so the same one can come on two pages
  const seen = new Set<string>()
  const rows = (q.data?.pages ?? []).flatMap((p) => p.rows as Row[]).filter((r) => !seen.has(r.id) && seen.add(r.id))
  return { rows, total: (q.data?.pages[0]?.total ?? 0) as number, ready: Boolean(q.data), error: q.error ? (q.error as Error).message : '', refresh: q.refetch as () => Promise<unknown>, more: () => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage() }, loadingMore: q.isFetchingNextPage }
}

/** After a change everything that is on a screen asks again. */
export const changed = () => queryClient.invalidateQueries()

/** Runs one change at a time and says how it went. Answers true when it was saved. */
export function useAct() {
  const [busy, setBusy] = useState(false)
  const act = async (work: () => Promise<unknown>, done = '') => {
    if (busy) return false
    setBusy(true)
    try {
      await work()
      if (done) toast(done)
      success()
      return true
    } catch (error) {
      toast((error as Error).message, 'bad'); warn()
      return false
    } finally { setBusy(false) }
  }
  return { busy, act }
}
