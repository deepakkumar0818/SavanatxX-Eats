import './Footer.css';
import Link from 'next/link';
import SocialLinks, { hasSocial } from '../SocialLinks/SocialLinks';
import { openingHours, restaurant, telLink } from '../../config/restaurant';

const COMPANY = [
  ['/', 'Home'], ['/menu', 'Menu'], ['/our-story', 'Our Story'], ['/gallery', 'Gallery'],
  ['/events', 'Events'], ['/blog', 'Blog'], ['/contact', 'Contact Us'],
];
const SUPPORT = [
  ['/faq', 'FAQ'], ['/myorders', 'Order Tracking'], ['/offers', 'Offers & Rewards'], ['/privacy', 'Privacy Policy'],
  ['/terms', 'Terms & Conditions'], ['/refund-policy', 'Refund Policy'],
];

const Column = ({ title, links }) => (
  <nav aria-label={title}>
    <h2>{title}</h2>
    <ul>{links.map(([to, label]) => <li key={to}><Link href={to}>{label}</Link></li>)}</ul>
  </nav>
);

const Footer = () => (
  <footer className='footer' id='footer'>
    <div className='wrap footer-grid'>
      <div className='footer-about'>
        <img src='/logo.png' alt='The Coterie House' width='165' height='100' loading='lazy' />
        <p>Good food, warm rooms and people who are glad you came. Dine with us, order in, or bring the whole party.</p>
        {hasSocial && (
          <>
            <h2>Follow Us</h2>
            <div className='footer-social'><SocialLinks size={20} /></div>
          </>
        )}
      </div>
      <Column title='Company' links={COMPANY} />
      <Column title='Customer Support' links={SUPPORT} />
      <div>
        <h2>Contact</h2>
        <ul>
          {restaurant.phone && <li><a href={telLink}>{restaurant.phone}</a></li>}
          {restaurant.email && <li><a href={`mailto:${restaurant.email}`}>{restaurant.email}</a></li>}
          {restaurant.address.length > 0 && <li>{restaurant.address.map((line) => <span key={line}>{line}<br /></span>)}</li>}
        </ul>
        <h2 className='footer-hours'>Opening Hours</h2>
        <ul>{openingHours().map((line) => <li key={line}>{line}</li>)}</ul>
      </div>
    </div>
    <p className='wrap footer-copyright'>© {new Date().getFullYear()} {restaurant.name}. All rights reserved.</p>
  </footer>
);

export default Footer;
