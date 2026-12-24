'use client';

import { useContext, useState } from 'react';
import Link from 'next/link';
import { StoreContext } from '../../context/storeContext.js';
import FoodItem from '../FoodItem/FoodItem';
import FoodSkeleton from '../FoodSkeleton/FoodSkeleton';
import Icon from '../Icon/Icon';
import SectionTop from './SectionTop';

const FILTERS = {
  All: () => true,
  Veg: (dish) => dish.isVeg,
  'Non-Veg': (dish) => !dish.isVeg,
  Bestsellers: (dish) => dish.isBestseller,
  'New Arrivals': (dish) => dish.markedNew,
};

const score = (dish) => (dish.isBestseller ? 10 : 0) + (dish.rating || 0);

/** Best dishes first, taking turns between categories so the row is not eight salads. */
const pickDishes = (dishes, count) => {
  const taken = {};
  return [...dishes]
    .sort((a, b) => score(b) - score(a))
    .map((dish) => {
      taken[dish.category] = (taken[dish.category] ?? 0) + 1;
      return { dish, turn: taken[dish.category] };
    })
    .sort((a, b) => a.turn - b.turn)
    .slice(0, count)
    .map(({ dish }) => dish);
};

const PopularDishes = () => {
  const { food_list, foodStatus, fetchFoodList } = useContext(StoreContext);
  const [filter, setFilter] = useState('All');
  const dishes = pickDishes(
    food_list.filter((dish) => (!dish.status || dish.status === 'available') && FILTERS[filter](dish)),
    8
  );

  return (
    <section className='section bleed h-popular' aria-labelledby='popular-title'>
      <div className='wrap'>
        <SectionTop id='popular-title' title='From Our Menu' text='Not sure where to begin? Start with these.'>
          <Link href='/menu' className='text-link'>View All <Icon name='arrow' size={18} /></Link>
        </SectionTop>
        <div className='h-filters' role='group' aria-label='Filter dishes'>
          {Object.keys(FILTERS).filter((name) => name === filter || food_list.some(FILTERS[name])).map((name) => (
            <button key={name} type='button' aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
          ))}
        </div>
        {foodStatus === 'error' && (
          <div className='empty-note' role='alert'>
            <p>We couldn't load the menu. Please check your connection.</p>
            <button type='button' className='ui-btn' onClick={fetchFoodList}>Try again</button>
          </div>
        )}
        {foodStatus === 'ready' && dishes.length === 0 && (
          <div className='empty-note'><p>No dishes here right now. Try another filter.</p></div>
        )}
        <div className='h-dishes'>
          {foodStatus === 'loading' && <FoodSkeleton count={8} />}
          {dishes.map((dish) => <FoodItem key={dish._id} {...dish} id={dish._id} isNew={dish.markedNew} />)}
        </div>
      </div>
    </section>
  );
};

export default PopularDishes;
