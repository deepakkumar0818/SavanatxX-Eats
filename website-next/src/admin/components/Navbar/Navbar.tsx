'use client'

import './Navbar.css'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { saveBranch } from '../../auth'
import { useLoad } from '../../erp/api'
import { titleOfPath } from '../../erp/menu'
import { useMe } from '../../erp/ui'

/** Shown to people who may see more than one branch. */
export const BranchPick = () => {
  const { me, branches } = useMe()
  if (branches.length < 2) return null
  return (
    <select className='navbar-branch' aria-label='Branch' value={me.branchId} onChange={(e) => { saveBranch(e.target.value); window.location.reload() }}>
      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
  )
}

const Navbar = ({ onSignOut, onMenu }: { onSignOut: () => void; onMenu: () => void }) => {
  const { me, can } = useMe()
  const pathname = usePathname() ?? ''
  const { data } = useLoad<{ alerts: { kind: string; text: string; link: string }[] }>('/alerts', 30000)
  const [open, setOpen] = useState(false)
  const bell = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const alerts = data?.alerts ?? []

  useEffect(() => {
    if (!open) return undefined
    const close = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape' || (e.type === 'mousedown' && !bell.current?.contains(e.target as Node))) setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  return (
    <nav className='admin-navbar' aria-label='Top bar'>
      <div className='navbar-left'>
        <button type='button' className='navbar-notifications menu-button' aria-label='Show or hide the menu' onClick={onMenu}>
          <svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'><path d='M4 6h16M4 12h16M4 18h16' /></svg>
        </button>
        <img className='logo' src='/logo.png' alt='The Coterie House' />
        <span className='page-title' aria-hidden='true'>{titleOfPath(pathname)}</span>
        <BranchPick />
      </div>
      <div className='navbar-right'>
        {can('orders.view') && (
          <form className='navbar-search' role='search' onSubmit={(e) => {
            e.preventDefault()
            const text = String(new FormData(e.currentTarget).get('q')).trim()
            if (text) router.push(`/admin/search?q=${encodeURIComponent(text)}`)
          }}>
            <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'><circle cx='11' cy='11' r='8' /><path d='m21 21-4.35-4.35' /></svg>
            <input type='search' name='q' maxLength={60} aria-label='Search dishes, orders, tables and bookings' placeholder='Dish, order, table, booking' enterKeyHint='search' />
          </form>
        )}
        <div className='navbar-bell' ref={bell}>
          <button type='button' className='navbar-notifications' aria-expanded={open} aria-label={`${alerts.length} things need attention`} onClick={() => setOpen(!open)}>
            <svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'><path d='M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' /><path d='M13.73 21a2 2 0 0 1-3.46 0' /></svg>
            {alerts.length > 0 && <span className='notification-badge'>{alerts.length}</span>}
          </button>
          {open && (
            <div className='navbar-alerts'>
              {alerts.length === 0 ? <p>Nothing needs attention right now.</p> : alerts.map((a) => <Link key={a.text} href={a.link} onClick={() => setOpen(false)}>{a.text}</Link>)}
            </div>
          )}
        </div>
        <Link href='/admin/me' className='navbar-profile'><span className='profile-info'><span className='profile-name'>{me.name}</span><span className='profile-role'>{me.role}</span></span>
          <svg className='profile-icon' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' aria-hidden='true'><path d='M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0' /></svg><span className='sr'>My page</span></Link>
        <button type='button' className='btn btn-secondary sign-out-button' onClick={onSignOut}>Sign out</button>
      </div>
    </nav>
  )
}
export default Navbar
