'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ToastContainer } from 'react-toastify'
import Navbar from '../Navbar/Navbar'
import Sidebar from '../Sidebar/Sidebar'
import Login from '../Login/Login'
import { getToken, saveBranch, saveToken, watchSession } from '../../auth'
import { useLoad } from '../../erp/api'
import { MENU, pageOfPath } from '../../erp/menu'
import { AskHost, MeProvider, Problem, type Me } from '../../erp/ui'

const NARROW = '(max-width: 900px)'

/** Asks staff to sign in, then shows the page with the staff menu around it. */
const AdminShell = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(null) // null until the browser has been checked
  useEffect(() => {
    setToken(getToken())
    return watchSession(() => setToken(''))
  }, [])
  const signOut = useCallback(() => { saveToken(''); saveBranch(''); setToken('') }, [])
  if (token === null) return null
  if (!token) return <Login onSignedIn={setToken} />
  return <SignedIn key={token} onSignOut={signOut}>{children}</SignedIn>
}

function SignedIn({ children, onSignOut }: { children: ReactNode; onSignOut: () => void }) {
  const { data, error, refresh } = useLoad<Me>('/me')
  const [open, setOpen] = useState(false) // the menu on a phone
  const [small, setSmall] = useState(false) // the menu on a wide screen, as icons
  const pathname = usePathname() ?? ''
  const router = useRouter()
  useEffect(() => setSmall(localStorage.getItem('admin-menu') === 'small'), [])
  // A branch that was closed since the last visit
  useEffect(() => { if (data && !data.branches.some((b) => b.id === data.me.branchId)) saveBranch('') }, [data])

  const has = useCallback((needs: string[]) => Boolean(data && (data.me.permissions === '*' || needs.some((p) => data.me.permissions.includes(p)))), [data])
  const page = pageOfPath(pathname)
  const allowed = !page || has(page.need)
  const home = MENU.flatMap((s) => s.items).find((i) => has(i.need))
  useEffect(() => { if (data && !allowed && pathname === '/admin/dashboard' && home) router.replace(`/admin/${home.path}`) }, [data, allowed, pathname, home, router])

  if (!data) return <main className='erp' style={{ padding: 24 }}>{error ? <Problem text={error} retry={refresh} /> : <p role='status'>Loading…</p>}</main>

  const content = allowed ? children : (
    <div className='erp'><Problem text='Your role does not allow this page. Ask the owner or manager.' />{home && <Link href={`/admin/${home.path}`}>Go to {home.label}</Link>}</div>
  )
  const toasts = <ToastContainer position='top-center' autoClose={3000} newestOnTop />
  // The kitchen screen fills the whole display
  if (pathname === '/admin/kitchen' && allowed) return <MeProvider value={{ data, refresh }}>{toasts}{children}<AskHost /></MeProvider>

  const toggle = () => {
    if (window.matchMedia(NARROW).matches) { setOpen(!open); return }
    localStorage.setItem('admin-menu', small ? 'wide' : 'small')
    setSmall(!small)
  }
  return (
    <MeProvider value={{ data, refresh }}>
      <div className={`app-container ${small ? 'small-menu' : ''}`}>
        {toasts}
        <Navbar onSignOut={onSignOut} onMenu={toggle} />
        <div className='app-content'>
          <Sidebar open={open} onClose={() => setOpen(false)} />
          <main className='main-content'>{content}</main>
        </div>
      </div>
      <AskHost />
    </MeProvider>
  )
}

export default AdminShell
