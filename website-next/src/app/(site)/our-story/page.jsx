import Link from 'next/link';
import PageTop from '../../../views/Pages/PageTop';
import ReserveBar from '../../../components/home/ReserveBar';

export const metadata = {
  title: 'Our story',
  description: 'The people, the kitchen and the idea behind The Coterie House.',
  alternates: { canonical: '/our-story' },
};

const CHAPTERS = [
  { image: 'dining-room', alt: 'Dining room with booths and hanging plants', title: 'A table for your circle', text: ['A coterie is a small circle of people who enjoy the same things. We built a house for them, with soft light, comfortable seats and a kitchen that never feels far away.', 'Come for a quick lunch or stay for the whole evening. Either way, the table is yours.'] },
  { image: 'curries', alt: 'Two curries with fresh coriander', title: 'Fresh ingredients first', text: ['Good cooking starts before the stove is lit. We choose vegetables, herbs and meat with care, and we cook to order so your plate is hot when it reaches you.', 'We mark vegetarian dishes clearly and list the allergens we know about, so you can order with confidence.'] },
  { image: 'chef-flame', alt: 'Chef cooking over an open flame', title: 'A kitchen with experience', text: ['Our chefs taste everything, all day. They respect a classic recipe, and they know when a dish needs one more minute.'] },
  { image: 'private-dining', alt: 'Long table set with flowers for a private dinner', title: 'Hospitality, not just service', text: ['We remember that you are our guest. Someone will welcome you, look after you and ask how everything was, because we want to know.', 'If you are celebrating, tell us. We like a reason to light the candles.'] },
];

export default function Page() {
  return (
    <>
      <PageTop title='Our Story' text='Good food tastes better with your own people around the table.' />
      <div className='section story-rows'>
        {CHAPTERS.map(({ image, alt, title, text }) => (
          <section key={title} className='story-row'>
            <img src={`/images/site/gallery/${image}.webp`} alt={alt} width='1100' height='820' loading='lazy' />
            <div>
              <h2>{title}</h2>
              {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </section>
        ))}
        <p className='page-end'><Link href='/gallery' className='ui-btn outline'>Look around the house</Link></p>
      </div>
      <ReserveBar />
    </>
  );
}
