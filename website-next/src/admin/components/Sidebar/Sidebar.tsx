'use client'

import './Sidebar.css'
import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MENU } from '../../erp/menu'
import { useMe } from '../../erp/ui'
import { getOrdersSeen, watchOrdersSeen } from '../../seenOrders'
import { API_URL } from '../../config'
import { usePolling } from '../usePolling'

const Sidebar = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const pathname = usePathname()
  const { can } = useMe()
  const seen = useSyncExternalStore(watchOrdersSeen, getOrdersSeen, () => '')
  const { data: unseen } = usePolling(`${API_URL}/api/order/unseen?since=${encodeURIComponent(seen)}`, 30000) as any
  return (
    <>
      {open && <div className='sidebar-shade' onClick={onClose} />}
      <aside className={`admin-sidebar ${open ? 'open' : ''}`} aria-label='Staff menu'>
        <div className='sidebar-menu'>
          {MENU.map(({ title, items }) => {
            const mine = items.filter((i) => can(...i.need))
            return mine.length > 0 && (
              <div className='menu-section' key={title}>
                <span className='menu-label'>{title}</span>
                {mine.map((i) => {
                  const here = pathname === `/admin/${i.path}`
                  return (
                    <Link key={i.path} href={`/admin/${i.path}`} className={`sidebar-item ${here ? 'active' : ''}`} aria-current={here ? 'page' : undefined} title={i.label} onClick={onClose}>
                      <div className='item-icon'><svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d={i.icon} /></svg></div>
                      <span className='item-text'>{i.label}</span>
                      {i.path === 'orders' && unseen?.count > 0 && <span className='item-badge' title={`${unseen.count} not opened yet`}>New</span>}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div className='sidebar-footer'><Link href='/admin/help' className='help-link' onClick={onClose}>Need help? Read the staff guide</Link></div>
      </aside>
    </>
  )
}
export default Sidebar
