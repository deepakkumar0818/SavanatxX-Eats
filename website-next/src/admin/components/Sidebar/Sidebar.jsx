'use client';

import './Sidebar.css'
import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { API_URL } from '../../config';
import { getOrdersSeen, watchOrdersSeen } from '../../seenOrders';
import { usePolling } from '../usePolling';

const Sidebar = () => {
  const pathname = usePathname()
  const seen = useSyncExternalStore(watchOrdersSeen, getOrdersSeen, () => '')
  const { data: unseen } = usePolling(`${API_URL}/api/order/unseen?since=${encodeURIComponent(seen)}`, 30000)
  const linkProps = (path) => ({
    className: `sidebar-item ${pathname === path ? 'active' : ''}`,
    'aria-current': pathname === path ? 'page' : undefined,
  })

  return (
    <aside className='admin-sidebar'>
      <div className="sidebar-menu">
        <div className="menu-section">
          <span className="menu-label">Restaurant</span>

          <Link href="/admin/dashboard" {...linkProps('/admin/dashboard')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>
              </svg>
            </div>
            <span className="item-text">Dashboard</span>
          </Link>

          <Link href="/admin/kitchen" {...linkProps('/admin/kitchen')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 14h12v6H6zM6 14a4 4 0 1 1 1-7.9 5 5 0 0 1 10 0A4 4 0 1 1 18 14"/>
              </svg>
            </div>
            <span className="item-text">Kitchen Screen</span>
          </Link>

          <Link href="/admin/qr-codes" {...linkProps('/admin/qr-codes')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3M21 14v7h-7"/>
              </svg>
            </div>
            <span className="item-text">Table QR Codes</span>
          </Link>

          <Link href="/admin/messages" {...linkProps('/admin/messages')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 5h16v14H4zM4 6l8 7 8-7"/>
              </svg>
            </div>
            <span className="item-text">Messages</span>
          </Link>
        </div>

        <div className="menu-section">
          <span className="menu-label">Menu</span>
          
          <Link href="/admin/add" {...linkProps('/admin/add')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="12" y1="8" x2="12" y2="16"/>
                <line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
            </div>
            <span className="item-text">Add Item</span>
          </Link>
          
          <Link href="/admin/list" {...linkProps('/admin/list')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="8" y1="6" x2="21" y2="6"/>
                <line x1="8" y1="12" x2="21" y2="12"/>
                <line x1="8" y1="18" x2="21" y2="18"/>
                <line x1="3" y1="6" x2="3.01" y2="6"/>
                <line x1="3" y1="12" x2="3.01" y2="12"/>
                <line x1="3" y1="18" x2="3.01" y2="18"/>
              </svg>
            </div>
            <span className="item-text">Menu Items</span>
          </Link>
        </div>

        <div className="menu-section">
          <span className="menu-label">Orders & Tables</span>
          
          <Link href="/admin/orders" {...linkProps('/admin/orders')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                <line x1="3" y1="6" x2="21" y2="6"/>
                <path d="M16 10a4 4 0 0 1-8 0"/>
              </svg>
            </div>
            <span className="item-text">Delivery Orders</span>
            {unseen?.count > 0 && <span className="item-badge" title={`${unseen.count} not opened yet`}>New</span>}
          </Link>
          
          <Link href="/admin/tables" {...linkProps('/admin/tables')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="8" width="18" height="4" rx="1"/>
                <path d="M5 12v8"/>
                <path d="M19 12v8"/>
                <path d="M4 8V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2"/>
              </svg>
            </div>
            <span className="item-text">Manage Tables</span>
          </Link>
          
          <Link href="/admin/bookings" {...linkProps('/admin/bookings')}>
            <div className="item-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            </div>
            <span className="item-text">Table Bookings</span>
          </Link>
        </div>
      </div>

      <div className="sidebar-footer">
        <Link href="/admin/help" className="help-card">
          <div className="help-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
          <span className="help-title">Need Help?</span>
          <span className="help-text">Read the staff guide</span>
        </Link>
      </div>
    </aside>
  )
}

export default Sidebar
