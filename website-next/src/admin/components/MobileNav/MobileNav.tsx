'use client'

import './MobileNav.css'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { FIRST, MENU } from '../../erp/menu'
import { ask, Dialog, useMe } from '../../erp/ui'
import { install, useInstall } from '../../pwa'
import { BranchPick } from '../Navbar/Navbar'

export const Icon = ({ d, size = 22 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d={d} /></svg>
)

/** Bar at the bottom of phones and tablets. The rest of the menu opens from More. */
const MobileNav = ({ unseen, onSignOut }: { unseen: number; onSignOut: () => void }) => {
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const { me, can } = useMe()
  const [open, setOpen] = useState(false)
  const offer = useInstall()

  const allowed = MENU.flatMap((s) => s.items).filter((i) => can(...i.need))
  const first = FIRST.flatMap((path) => allowed.find((i) => i.path === path) ?? []).slice(0, 4)
  const isHere = (path: string) => pathname === `/admin/${path}`
  const close = () => setOpen(false)
  const inMore = !first.some((i) => isHere(i.path))

  return (
    <>
      <nav className='mobile-nav' aria-label='Main pages'>
        {first.map((i) => (
          <Link key={i.path} href={`/admin/${i.path}`} aria-current={isHere(i.path) ? 'page' : undefined}>
            <span className='nav-icon'><Icon d={i.icon} />{i.path === 'orders' && unseen > 0 && <em aria-label={`${unseen} new`}>{unseen > 99 ? '99+' : unseen}</em>}</span>{i.short ?? i.label}
          </Link>
        ))}
        <button type='button' className={inMore ? 'here' : ''} aria-expanded={open} onClick={() => setOpen(true)}>
          <span className='nav-icon'><Icon d='M4 6h16M4 12h16M4 18h16' /></span>More
        </button>
      </nav>
      {open && (
        <Dialog title='More' onClose={close}>
          <div className='more'>
            <Link href='/admin/me' className='more-me' onClick={close}><i aria-hidden='true'>{me.name.slice(0, 1).toUpperCase()}</i><span><b>{me.name}</b><small>{me.role}</small></span><span>My page</span></Link>
            <BranchPick />
            {can('orders.view') && (
              <form role='search' onSubmit={(e) => {
                e.preventDefault()
                const text = String(new FormData(e.currentTarget).get('q')).trim()
                if (text) { close(); router.push(`/admin/search?q=${encodeURIComponent(text)}`) }
              }}><input type='search' name='q' maxLength={60} aria-label='Search dishes, orders, tables and bookings' placeholder='Dish, order, table, booking' enterKeyHint='search' /></form>
            )}
            {MENU.map(({ title, items }) => {
              const mine = items.filter((i) => allowed.includes(i) && !first.includes(i))
              return mine.length > 0 && (
                <section key={title}><h3>{title}</h3>
                  <div className='more-grid'>{mine.map((i) => <Link key={i.path} href={`/admin/${i.path}`} aria-current={isHere(i.path) ? 'page' : undefined} onClick={close}><Icon d={i.icon} />{i.short ?? i.label}</Link>)}</div>
                </section>
              )
            })}
            <section className='more-end'>
              {offer && <button type='button' onClick={() => { close(); if (offer === 'ask') install(); else ask({ title: 'Install on this iPhone or iPad', text: 'Open this page in Safari, tap the Share button, then “Add to Home Screen”.', yes: 'OK' }) }}><Icon size={20} d='M12 3v12M7 10l5 5 5-5M4 20h16' />Install the app</button>}
              <Link href='/admin/help' onClick={close}><Icon size={20} d='M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01' />Staff guide</Link>
              <button type='button' className='sign-out' onClick={onSignOut}><Icon size={20} d='M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9' />Sign out</button>
            </section>
          </div>
        </Dialog>
      )}
    </>
  )
}
export default MobileNav
