'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import './Navbar.css';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { StoreContext } from '../../context/storeContext.js';
import { CATEGORIES, categoryLink } from '../../utils/category';
import Icon from '../Icon/Icon';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/menu', label: 'Menu', dropdown: true },
  { to: '/book-table', label: 'Book a Table' },
  { to: '/events', label: 'Events' },
  { to: '/our-story', label: 'Our Story' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/blog', label: 'Blog' },
  { to: '/contact', label: 'Contact Us' },
];

const ACCOUNT_LINKS = [
  { to: '/account', label: 'My Account', icon: 'user' },
  { to: '/myorders', label: 'Orders', icon: 'bag' },
  { to: '/my-bookings', label: 'My Bookings', icon: 'calendar' },
  { to: '/favourites', label: 'Favourites', icon: 'heart' },
];

const Navbar = () => {
  const { token, signOut, cartCount, setShowLogin } = useContext(StoreContext);
  const [open, setOpen] = useState(''); // '' | 'menu' | 'profile'
  const [showCategories, setShowCategories] = useState(false);
  const profileRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();

  // Close open menus on Escape or a click outside the profile menu
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen('');
    };
    const onPointerDown = (e) => {
      if (!profileRef.current?.contains(e.target)) setOpen((current) => (current === 'profile' ? '' : current));
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  const close = () => {
    setOpen('');
    setShowCategories(false);
    // Lets the hover menu close after a choice
    document.activeElement?.blur();
  };
  const toggle = (name) => setOpen((current) => (current === name ? '' : name));

  const handleLogout = () => {
    close();
    signOut();
    router.push('/');
  };

  const isCurrent = (to) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));

  return (
    <header className='navbar'>
      <div className='wrap'>
        <Link href='/' className='navbar-logo' onClick={close}>
          <img className='logo' src='/logo.png' alt='The Coterie House' width='122' height='74' />
        </Link>

        <nav id='navbar-menu' className={`navbar-menu ${open === 'menu' ? 'open' : ''}`} aria-label='Main'>
          {NAV_LINKS.map(({ to, label, dropdown }) => (
            <div key={to} className={`navbar-item ${dropdown && showCategories ? 'expanded' : ''}`}>
              <Link href={to} className={isCurrent(to) ? 'active' : undefined} aria-current={isCurrent(to) ? 'page' : undefined} onClick={close}>
                {label}
              </Link>
              {dropdown && (
                <>
                  <button type='button' className='navbar-expand' aria-label='Show categories' aria-expanded={showCategories}
                    onClick={() => setShowCategories((shown) => !shown)}>
                    <Icon name='down' size={16} />
                  </button>
                  <div className='navbar-dropdown'>
                    {CATEGORIES.map(({ name }) => (
                      <Link key={name} href={categoryLink(name)} onClick={close}>{name}</Link>
                    ))}
                    <Link href='/offers' className='navbar-offers' onClick={close}>Offers & Rewards</Link>
                  </div>
                </>
              )}
            </div>
          ))}
        </nav>

        <div className='navbar-right'>
          <Link href='/menu?focus=search' className='navbar-icon' aria-label='Search dishes' onClick={close}>
            <Icon name='search' size={22} />
          </Link>
          <Link href='/cart' className='navbar-icon navbar-basket' onClick={close}
            aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}>
            <Icon name='bag' size={22} />
            {cartCount > 0 && <span className='cart-count-badge'>{cartCount > 99 ? '99+' : cartCount}</span>}
          </Link>

          {!token ? (
            <button type='button' onClick={() => setShowLogin(true)} className='sign-in-button'>Sign In</button>
          ) : (
            <div className={`navbar-profile ${open === 'profile' ? 'open' : ''}`} ref={profileRef}>
              <button type='button' className='navbar-icon' aria-label='Account menu' aria-expanded={open === 'profile'} onClick={() => toggle('profile')}>
                <Icon name='user' size={22} />
              </button>
              <ul className='nav-profile-dropdown'>
                {ACCOUNT_LINKS.map(({ to, label, icon }) => (
                  <li key={to}><Link href={to} onClick={close}><Icon name={icon} size={18} />{label}</Link></li>
                ))}
                <li><button type='button' onClick={handleLogout}><Icon name='logout' size={18} />Logout</button></li>
              </ul>
            </div>
          )}

          <button type='button' className='navbar-toggle' aria-label={open === 'menu' ? 'Close menu' : 'Open menu'}
            aria-expanded={open === 'menu'} aria-controls='navbar-menu' onClick={() => toggle('menu')}>
            <Icon name={open === 'menu' ? 'close' : 'menu'} size={24} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
