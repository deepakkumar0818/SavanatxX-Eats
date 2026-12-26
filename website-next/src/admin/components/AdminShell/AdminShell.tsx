'use client'

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ToastContainer } from 'react-toastify'
import Navbar from '../Navbar/Navbar'
import Sidebar from '../Sidebar/Sidebar'
import MobileNav from '../MobileNav/MobileNav'
import Login from '../Login/Login'
import { usePolling } from '../usePolling'
import { getToken, saveBranch, saveToken, watchSession } from '../../auth'
import { useLoad } from '../../erp/api'
import { MENU, pageOfPath } from '../../erp/menu'
import { AskHost, MeProvider, Problem, Skeleton, type Me } from '../../erp/ui'
import { startWorker, useOnline } from '../../pwa'
import { getOrdersSeen, watchOrdersSeen } from '../../seenOrders'
import { API_URL } from '../../config'

/** Asks staff to sign in, then shows the page with the staff menu around it. */
const AdminShell = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(null) // null until the browser has been checked
  useEffect(() => {
    setToken(getToken())
    startWorker()
    return watchSession(() => setToken(''))
  }, [])
  const signOut = useCallback(() => { saveToken(''); saveBranch(''); setToken('') }, [])
  if (token === null) return null
  if (!token) return <Login onSignedIn={setToken} />
  return <SignedIn key={token} onSignOut={signOut}>{children}</SignedIn>
}

function SignedIn({ children, onSignOut }: { children: ReactNode; onSignOut: () => void }) {
  const { data, error, refresh } = useLoad<Me>('/me')
  const [small, setSmall] = useState(false) // the menu on a wide screen, as icons
  const pathname = usePathname() ?? ''
  const online = useOnline()
  const seen = useSyncExternalStore(watchOrdersSeen, getOrdersSeen, () => '')
  const { data: news } = usePolling(`${API_URL}/api/order/unseen?since=${encodeURIComponent(seen)}`, 30000) as { data: { count: number } | null }
  const unseen = news?.count ?? 0
  const router = useRouter()
  useEffect(() => setSmall(localStorage.getItem('admin-menu') === 'small'), [])
  // A branch that was closed since the last visit
  useEffect(() => { if (data && !data.branches.some((b) => b.id === data.me.branchId)) saveBranch('') }, [data])

  const has = useCallback((needs: string[]) => Boolean(data && (data.me.permissions === '*' || needs.some((p) => data.me.permissions.includes(p)))), [data])
  const page = pageOfPath(pathname)
  const allowed = !page || has(page.need)
  const home = MENU.flatMap((s) => s.items).find((i) => has(i.need))
  useEffect(() => { if (data && !allowed && pathname === '/admin/dashboard' && home) router.replace(`/admin/${home.path}`) }, [data, allowed, pathname, home, router])

  if (!data) return <main className='erp' style={{ padding: 24 }}>{error ? <Problem text={error} retry={refresh} /> : <Skeleton />}</main>

  const content = allowed ? children : (
    <div className='erp'><Problem text='Your role does not allow this page. Ask the owner or manager.' />{home && <Link href={`/admin/${home.path}`}>Go to {home.label}</Link>}</div>
  )
  const toasts = <ToastContainer position='top-center' autoClose={3000} newestOnTop />
  const offline = !online && <p className='offline-bar' role='alert'>No internet. Nothing new is shown or saved until it is back.</p>
  const nav = <MobileNav unseen={unseen} onSignOut={onSignOut} />
  const toggle = () => {
    localStorage.setItem('admin-menu', small ? 'wide' : 'small')
    setSmall(!small)
  }
  // On a big display the kitchen screen fills everything
  if (pathname === '/admin/kitchen' && allowed) {
    return <MeProvider value={{ data, refresh }}>{toasts}<div className='only-mobile'><Navbar onSignOut={onSignOut} onMenu={toggle} /></div>{offline}{children}{nav}<AskHost /></MeProvider>
  }
  return (
    <MeProvider value={{ data, refresh }}>
      <div className={`app-container ${small ? 'small-menu' : ''}`}>
        {toasts}
        <Navbar onSignOut={onSignOut} onMenu={toggle} />
        {offline}
        <div className='app-content'>
          <Sidebar unseen={unseen} />
          <main className='main-content'>{content}</main>
        </div>
        {nav}
      </div>
      <AskHost />
    </MeProvider>
  )
}

export default AdminShell
