import Link from 'next/link';

const StoryIntro = () => (
  <section className='section h-story' aria-labelledby='story-title'>
    <div className='h-story-photos'>
      <img src='/images/site/gallery/dining-room.webp' alt='Dining room with booths and hanging plants' width='1100' height='820' loading='lazy' />
      <img src='/images/site/gallery/chef-flame.webp' alt='Chef cooking over an open flame' width='1100' height='820' loading='lazy' />
    </div>
    <div className='h-story-text'>
      <h2 id='story-title'>The Coterie House</h2>
      <p>A coterie is a small circle of people who enjoy the same things. Ours gathers around a table: neighbours, families, colleagues and first-time guests.</p>
      <p>Our philosophy is simple. Cook with care, serve with warmth and let nobody leave hungry.</p>
      <dl>
        <div><dt>Fresh ingredients</dt><dd>Chosen with care and cooked to order.</dd></div>
        <div><dt>Experienced chefs</dt><dd>A kitchen that tastes everything before you do.</dd></div>
        <div><dt>Real hospitality</dt><dd>Someone to welcome you, and to ask how it was.</dd></div>
      </dl>
      <Link href='/our-story' className='ui-btn'>Know More About Us</Link>
    </div>
  </section>
);

export default StoryIntro;
