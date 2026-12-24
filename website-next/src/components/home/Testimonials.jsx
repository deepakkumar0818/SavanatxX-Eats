'use client';

import { useRef } from 'react';
import { TESTIMONIALS as ALL } from '../../content/testimonials';
import Icon from '../Icon/Icon';
import SectionTop from './SectionTop';

// Placeholders are never shown as if guests had written them
const TESTIMONIALS = ALL.filter(({ sample }) => !sample);

const Testimonials = () => {
  const track = useRef(null);
  if (TESTIMONIALS.length === 0) return null;
  const move = (direction) => {
    const { firstElementChild: card, scrollLeft, scrollWidth, clientWidth } = track.current;
    const atEnd = direction > 0 ? scrollLeft + clientWidth >= scrollWidth - 5 : scrollLeft <= 5;
    const otherEnd = direction > 0 ? 0 : scrollWidth;
    track.current.scrollTo({ left: atEnd ? otherEnd : scrollLeft + direction * (card.offsetWidth + 24), behavior: 'smooth' });
  };

  return (
    <section className='section bleed h-words' aria-labelledby='words-title'>
      <div className='wrap'>
        <SectionTop id='words-title' title='What Our Guests Say'>
          <div className='h-arrows'>
            <button type='button' aria-label='Previous reviews' onClick={() => move(-1)}><Icon name='back' /></button>
            <button type='button' aria-label='Next reviews' onClick={() => move(1)}><Icon name='arrow' /></button>
          </div>
        </SectionTop>
        <ul className='h-quotes' ref={track} tabIndex={0} aria-label='Reviews'>
          {TESTIMONIALS.map(({ name, rating, text, photo }) => (
            <li key={name}>
              <div className='h-stars' role='img' aria-label={`${rating} out of 5 stars`}>
                {Array.from({ length: rating }, (_, i) => <Icon key={i} name='star' size={18} filled />)}
              </div>
              <blockquote>{text}</blockquote>
              <div className='h-guest'>
                {photo ? <img src={photo} alt='' width='48' height='48' loading='lazy' /> : <span aria-hidden='true'>{name[0]}</span>}
                <b>{name}</b>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Testimonials;
