import Link from 'next/link';
import Icon from '../Icon/Icon';
import SectionTop from './SectionTop';

const WAYS = [
  { icon: 'qr', title: 'Dine In', points: ['Scan the QR code on your table', 'Order without waiting', 'Pay online when you are done'], link: '/book-table', action: 'Book a table' },
  { icon: 'bag', title: 'Order at Home', points: ['Browse the full menu', 'Fill your cart', 'We deliver it hot to your door'], link: '/menu', action: 'View menu' },
  { icon: 'party', title: 'Celebrate With Us', points: ['Birthdays', 'Family dinners', 'Corporate events'], link: '/events', action: 'Plan a party' },
];

const YourWay = () => (
  <section className='section bleed on-dark h-ways' aria-labelledby='ways-title'>
    <div className='wrap'>
      <SectionTop id='ways-title' title='Enjoy The Coterie House Your Way' text='At our table, at yours, or with everyone you love.' centered />
      <div className='h-ways-grid'>
        {WAYS.map(({ icon, title, points, link, action }) => (
          <article key={title} className='h-way reveal'>
            <Icon name={icon} size={36} />
            <h3>{title}</h3>
            <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
            <Link href={link} className='ui-btn gold'>{action}</Link>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export default YourWay;
