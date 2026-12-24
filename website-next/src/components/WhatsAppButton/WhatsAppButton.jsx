'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './WhatsAppButton.css';
import { restaurant } from '../../config/restaurant';

const WhatsAppButton = () => {
  const onHome = usePathname() === '/';
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 300);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  // On phones it would cover the search and buttons at the top of the home page, so it waits for a scroll
  return restaurant.whatsapp && (
    <a
      className={`whatsapp-button${onHome && !scrolled ? ' waits' : ''}`}
      href={`https://wa.me/${restaurant.whatsapp}?text=${encodeURIComponent(`Hello ${restaurant.name}, I have a question.`)}`}
      target='_blank'
      rel='noreferrer'
      aria-label='Chat with us on WhatsApp'
    >
      <svg width='28' height='28' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinejoin='round' strokeLinecap='round' aria-hidden='true'>
        <path d='M3.5 20.5l1.3-4.4A8.5 8.5 0 1 1 8 19.3z' />
        <path d='M9 8.2c-.6 3.4 3.4 7.4 6.8 6.8l.4-1.9-2.1-1-1 .9c-1-.5-1.6-1.1-2.1-2.1l.9-1-1-2.1z' fill='currentColor' stroke='none' />
      </svg>
    </a>
  );
};

export default WhatsAppButton;
