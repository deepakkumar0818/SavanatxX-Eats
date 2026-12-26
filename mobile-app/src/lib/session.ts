import { create } from 'zustand'
import { access, ApiError, get, post, type Row } from './api'
import { queryClient } from './queries'
import { secure } from './storage'

export type Me = { id: string; name: string; role: string; branchId: string; allBranches: boolean; permissions: '*' | string[] }
type Session = {
  state: 'loading' | 'out' | 'in'
  me: Me | null
  branches: Row[]
  working: Row | null
  /** Shown on the login screen, for example after 30 days */
  notice: string
  start: () => Promise<void>
  refresh: () => Promise<void>
  signIn: (username: string, password: string) => Promise<void>
  signOut: (notice?: string) => Promise<void>
  chooseBranch: (id: string) => Promise<void>
}
const KEYS = { token: 'staff-token', me: 'staff-me', branch: 'staff-branch', device: 'push-token' }

export const useSession = create<Session>((set, now) => {
  const load = async () => {
    const { me, branches, working } = await get('/me')
    // A phone that had a branch which is closed now
    if (access.branch && !branches.some((b: Row) => b.id === access.branch)) { access.branch = ''; await secure.remove(KEYS.branch) }
    await secure.set(KEYS.me, JSON.stringify({ me, branches }))
    set({ state: 'in', me, branches, working, notice: '' })
  }
  const clear = async () => {
    access.token = ''; access.branch = ''
    await Promise.all([KEYS.token, KEYS.me, KEYS.branch].map(secure.remove))
    queryClient.clear()
  }
  access.onExpired = () => { if (now().state !== 'out') now().signOut('Your login has expired. Please sign in again.') }
  return {
    state: 'loading', me: null, branches: [], working: null, notice: '',
    start: async () => {
      access.token = (await secure.get(KEYS.token)) ?? ''
      if (!access.token) { set({ state: 'out' }); return }
      access.branch = (await secure.get(KEYS.branch)) ?? ''
      const known = await secure.get(KEYS.me)
      // Without internet the app opens with what the person was allowed last time; the server checks every request anyway
      if (known) set({ state: 'in', ...JSON.parse(known) })
      try { await load() } catch (error) {
        if (!known && now().state === 'loading') { set({ state: 'out', notice: (error as Error).message }); access.token = '' }
      }
    },
    refresh: async () => { try { await load() } catch { /* the next request says what is wrong */ } },
    signIn: async (username, password) => {
      const { token } = await post('/api/admin/login', { ...(username.trim() && { username: username.trim() }), password })
      access.token = token
      try { await load() } catch (error) { access.token = ''; throw error }
      await secure.set(KEYS.token, token)
    },
    signOut: async (notice = '') => {
      const device = await secure.get(KEYS.device)
      // While the login still works: this phone gets no more notifications
      if (device && !notice) await post('/me/device/remove', { token: device }).catch((e: ApiError) => e)
      await secure.remove(KEYS.device)
      await clear()
      set({ state: 'out', me: null, branches: [], working: null, notice })
    },
    chooseBranch: async (id) => {
      access.branch = id
      await secure.set(KEYS.branch, id)
      queryClient.clear()
      await load()
    },
  }
})

export const branchNow = () => access.branch || useSession.getState().me?.branchId || ''
export const allowed = (me: Me | null, ...needed: string[]) => Boolean(me && (me.permissions === '*' || needed.some((p) => (me.permissions as string[]).includes(p))))
/** Is one of these permissions there? The server checks the same again. */
export const useCan = () => { const me = useSession((s) => s.me); return (...needed: string[]) => allowed(me, ...needed) }
