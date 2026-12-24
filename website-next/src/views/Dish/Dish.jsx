'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { StoreContext } from '../../context/storeContext.js';
import { categoryLabel, categoryLink, isSameCategory } from '../../utils/category';
import { optimizedImage } from '../../utils/image';
import { rupees } from '../../utils/money';
import { SPICE } from '../../components/DishDialog/DishDialog';
import FoodItem from '../../components/FoodItem/FoodItem';
import Icon from '../../components/Icon/Icon';
import SectionTop from '../../components/home/SectionTop';

const Dish = ({ dish: loaded }) => {
  const { food_list, cartItems, addToCart, removeFromCart, isFavourite, toggleFavourite } = useContext(StoreContext);
  // The price and stock may have changed since the page was prepared
  const dish = food_list.find(({ _id }) => _id === loaded._id) ?? loaded;
  const count = cartItems[dish._id] || 0;
  const available = !dish.status || dish.status === 'available';
  const liked = isFavourite(dish._id);
  const related = food_list
    .filter((other) => other._id !== dish._id && isSameCategory(other.category, dish.category) && (!other.status || other.status === 'available'))
    .slice(0, 4);

  return (
    <>
      <nav className='crumbs' aria-label='Breadcrumb'>
        <Link href='/menu'>Menu</Link> / <Link href={categoryLink(categoryLabel(dish.category))}>{categoryLabel(dish.category)}</Link> / <span>{dish.name}</span>
      </nav>
      <article className='dish-page'>
        <img src={optimizedImage(dish.image, 1000)} alt={dish.name} fetchPriority='high' />
        <div>
          <div className='dish-tags'>
            <span><span className={`veg-indicator ${dish.isVeg ? 'veg' : 'non-veg'}`}><span className='indicator-dot' /></span>{dish.isVeg ? 'Vegetarian' : 'Non-vegetarian'}</span>
            {dish.rating > 0 && <span className='star'><Icon name='star' size={17} filled />{dish.rating}</span>}
            {dish.isBestseller && <span className='badge badge-bestseller'>Bestseller</span>}
          </div>
          <h1>{dish.name}</h1>
          <p className='lead'>{dish.description}</p>
          <p className='price'>{rupees(dish.price)}</p>
          <div className='dish-buy'>
            {!available && <button type='button' className='ui-btn' disabled>{dish.status === 'out_of_stock' ? 'Out of stock' : 'Unavailable'}</button>}
            {available && count === 0 && <button type='button' className='ui-btn' onClick={() => addToCart(dish._id)}>Add to Cart</button>}
            {available && count > 0 && (
              <>
                <div className='dish-count'>
                  <button type='button' aria-label='Remove one' onClick={() => removeFromCart(dish._id)}>−</button>
                  <b aria-live='polite'>{count}</b>
                  <button type='button' aria-label='Add one' onClick={() => addToCart(dish._id)}>+</button>
                </div>
                <Link href='/cart' className='ui-btn'>Go to Cart</Link>
              </>
            )}
            <button type='button' className='ui-btn outline' aria-pressed={liked} onClick={() => toggleFavourite(dish._id)}>
              <Icon name='heart' filled={liked} />{liked ? 'Saved' : 'Save'}
            </button>
          </div>
          <dl className='dish-facts'>
            {dish.deliveryTime && <div><dt>Delivery</dt><dd>{dish.deliveryTime}</dd></div>}
            {SPICE[dish.spice] && <div><dt>Spice</dt><dd>{SPICE[dish.spice]}</dd></div>}
            {dish.prepMins > 0 && <div><dt>Cooking time</dt><dd>About {dish.prepMins} min</dd></div>}
            <div><dt>Allergens</dt><dd>{dish.allergens?.length ? `Contains ${dish.allergens.join(', ')}` : 'Not listed. Please ask us before ordering.'}</dd></div>
          </dl>
        </div>
      </article>
      {related.length > 0 && (
        <section className='section' style={{ paddingTop: 0 }}>
          <SectionTop title={`More ${categoryLabel(dish.category)}`} />
          <div className='h-dishes'>
            {related.map((other) => <FoodItem key={other._id} {...other} id={other._id} isNew={other.markedNew} />)}
          </div>
        </section>
      )}
    </>
  );
};

export default Dish;
