import Link from 'next/link';
import { EVENT_TYPES } from '../../content/events';

const EventCards = () => (
  <div className='h-events'>
    {EVENT_TYPES.map(({ name, text, image }) => (
      <Link key={name} href={`/events?type=${encodeURIComponent(name)}#enquiry`}>
        <img src={image} alt='' width='1100' height='820' loading='lazy' />
        <h3>{name}</h3>
        <p>{text}</p>
      </Link>
    ))}
  </div>
);

export default EventCards;
