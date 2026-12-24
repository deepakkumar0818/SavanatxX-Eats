import Link from 'next/link';
import AppPromo from '../../components/home/AppPromo';
import CategoryCards from '../../components/home/CategoryCards';
import EventCards from '../../components/home/EventCards';
import Hero from '../../components/home/Hero';
import Loyalty from '../../components/home/Loyalty';
import OffersBanner from '../../components/home/OffersBanner';
import PhotoGrid from '../../components/home/PhotoGrid';
import PopularDishes from '../../components/home/PopularDishes';
import PostCards from '../../components/home/PostCards';
import ReserveBar from '../../components/home/ReserveBar';
import SectionTop from '../../components/home/SectionTop';
import StatsCard from '../../components/home/StatsCard';
import StoryIntro from '../../components/home/StoryIntro';
import Testimonials from '../../components/home/Testimonials';
import WhyUs from '../../components/home/WhyUs';
import YourWay from '../../components/home/YourWay';
import Icon from '../../components/Icon/Icon';
import JsonLd from '../../components/JsonLd';
import { restaurant } from '../../config/restaurant';
import { GALLERY } from '../../content/gallery';
import { POSTS } from '../../content/posts';
import { SITE_URL } from '../../utils/siteUrl';

export const metadata = {
  title: { absolute: `${restaurant.name} | Order food online, book a table, celebrate` },
  description: 'Order food online for delivery, reserve a table or plan a party at The Coterie House.',
  alternates: { canonical: '/' },
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (hour) => (hour === 24 ? '23:59' : `${String(hour).padStart(2, '0')}:00`);

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  name: restaurant.name,
  url: SITE_URL,
  image: `${SITE_URL}/images/site/share.jpg`,
  telephone: restaurant.phone,
  menu: `${SITE_URL}/menu`,
  acceptsReservations: true,
  ...(restaurant.address.length && { address: restaurant.address.join(', ') }),
  openingHoursSpecification: restaurant.hours.flatMap((range, day) =>
    range ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[day], opens: clock(range[0]), closes: clock(range[1]) }] : []),
};

export default function Page() {
  return (
    <>
      <JsonLd data={structuredData} />
      <Hero />
      <StatsCard />
      <YourWay />
      <CategoryCards />
      <PopularDishes />
      <OffersBanner />
      <StoryIntro />
      <section className='section' aria-labelledby='gallery-title'>
        <SectionTop id='gallery-title' title='Gallery' text='A look around the house.'>
          <Link href='/gallery' className='text-link'>See all photos <Icon name='arrow' size={18} /></Link>
        </SectionTop>
        <PhotoGrid photos={GALLERY.slice(0, 6)} featured />
      </section>
      <Testimonials />
      <section className='section' aria-labelledby='blog-title'>
        <SectionTop id='blog-title' title='From Our Kitchen' text='Notes on food, coffee and good evenings.'>
          <Link href='/blog' className='text-link'>Read the blog <Icon name='arrow' size={18} /></Link>
        </SectionTop>
        <PostCards posts={POSTS.slice(0, 4)} />
      </section>
      <section className='section h-events-section' aria-labelledby='events-title'>
        <SectionTop id='events-title' title='Events & Celebrations' text='Tell us the date and the number of guests. We will help with the rest.'>
          <Link href='/events#enquiry' className='ui-btn'>Book Your Event</Link>
        </SectionTop>
        <EventCards />
      </section>
      <ReserveBar />
      <WhyUs />
      <Loyalty />
      <AppPromo />
    </>
  );
}
