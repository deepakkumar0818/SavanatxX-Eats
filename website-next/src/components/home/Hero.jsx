'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { openStatus } from '../../config/restaurant';
import { categoryLink } from '../../utils/category';
import { useHydrated } from '../../utils/useHydrated';
import Icon from '../Icon/Icon';

const POPULAR = ['Pizza', 'Main Course', 'Burgers', 'Pasta', 'Desserts'];

const Hero = () => {
  const [search, setSearch] = useState('');
  const router = useRouter();
  // Known only in the browser: the page itself may have been prepared a minute earlier
  const status = useHydrated() ? openStatus() : null;

  const handleSearch = (e) => {
    e.preventDefault();
    const query = search.trim();
    router.push(query ? `/menu?q=${encodeURIComponent(query)}` : '/menu');
  };

  return (
    <section className='h-hero bleed on-dark'>
      <picture>
        <source media='(max-width: 800px)' srcSet='/images/site/hero-phone.webp' />
        <img className='h-hero-photo' src='/images/site/hero.webp' width='1672' height='941' fetchPriority='high'
          alt='Pasta and a cold drink on a dark wooden table beside the glowing sign of The Coterie House' />
      </picture>
      <div className='wrap'>
        <div className='h-hero-text'>
          <p className='h-hero-kicker'>DINE <span>•</span> ORDER <span>•</span> CELEBRATE</p>
          <h1>Order Delicious Food Online</h1>
          <p className='h-hero-lead'>Freshly cooked favourites from our kitchen, brought to your door or served at your table.</p>
          <form className='h-search' role='search' onSubmit={handleSearch}>
            <Icon name='search' size={20} />
            <input type='search' placeholder='Search for a dish or cuisine' aria-label='Search for a dish or cuisine'
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <button type='submit'>Search</button>
          </form>
          <div className='h-chips'>
            {POPULAR.map((name) => <Link key={name} href={categoryLink(name)}>{name}</Link>)}
          </div>
          <div className='h-hero-actions'>
            <Link href='/menu' className='ui-btn gold'>View Full Menu</Link>
            <Link href='/book-table' className='ui-btn light'>Book a Table</Link>
          </div>
          <p className={`h-status ${status?.open ? 'open' : ''}`} style={status ? undefined : { visibility: 'hidden' }}>
            {status?.text || 'Open now'}
          </p>
        </div>
      </div>
    </section>
  );
};

export default Hero;
