'use client';

import './Navbar.css'
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {assets} from '../../assets/assets'
import { API_URL } from '../../config'
import { usePolling } from '../usePolling'

const Navbar = ({ onSignOut }) => {
  const { data } = usePolling(`${API_URL}/api/message/count`, 60000)
  const newMessages = data?.count || 0
  const router = useRouter()

  const search = (e) => {
    e.preventDefault()
    const text = new FormData(e.currentTarget).get('q').trim()
    if (text) router.push(`/admin/search?q=${encodeURIComponent(text)}`)
  }

  return (
    <nav className='admin-navbar'>
      <div className="navbar-left">
        <img className='logo' src="/logo.png" alt="The Coterie House" />
        <div className="navbar-title">
          <span className="title-main">Admin Panel</span>
          <span className="title-sub">Manage your restaurant</span>
        </div>
      </div>
      <div className="navbar-right">
        <form className="navbar-search" role="search" onSubmit={search}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/>
            <path d="m21 21-4.35-4.35"/>
          </svg>
          <input type="search" name="q" maxLength={60} aria-label="Search dishes, orders, tables and bookings" placeholder="Dish, order, table, booking" enterKeyHint="search" />
        </form>
        <Link href="/admin/messages" className="navbar-notifications" aria-label={`Messages, ${newMessages} new`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          {newMessages > 0 && <span className="notification-badge">{newMessages}</span>}
        </Link>
        <div className="navbar-profile">
          <img className='profile' src={assets.profile_image} alt="Admin" />
          <div className="profile-info">
            <span className="profile-name">Admin</span>
            <span className="profile-role">Super Admin</span>
          </div>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onSignOut}>Sign out</button>
      </div>
    </nav>
  )
}

export default Navbar
