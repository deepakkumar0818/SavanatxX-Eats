import Link from 'next/link';
import { CATEGORIES, categoryLink } from '../../utils/category';
import Icon from '../Icon/Icon';
import SectionTop from './SectionTop';

const CategoryCards = () => (
  <section className='section' aria-labelledby='categories-title'>
    <SectionTop id='categories-title' title='Explore Our Menu' text='Breakfast to dessert. Pick a category to see its dishes.'>
      <Link href='/menu' className='text-link'>View All Categories <Icon name='arrow' size={18} /></Link>
    </SectionTop>
    <div className='h-categories'>
      {CATEGORIES.map(({ name, image }) => (
        <Link key={name} href={categoryLink(name)}>
          <img src={image} alt='' width='280' height='280' loading='lazy' />
          <span>{name}</span>
        </Link>
      ))}
    </div>
  </section>
);

export default CategoryCards;
