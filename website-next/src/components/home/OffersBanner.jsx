'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { StoreContext } from '../../context/storeContext.js';
import CouponCard from './CouponCard';

/** The coupons come from server/config/offers.js, so what is shown here always works in the cart. */
const OffersBanner = () => {
  const { offers } = useContext(StoreContext);
  const [main, ...others] = offers?.coupons ?? [];
  return (
    <section className='section' aria-labelledby='offers-title'>
      <div className='h-offers on-dark'>
        <div className='h-offers-main'>
          <h2 id='offers-title'>{main ? main.title : 'Offers & Rewards'}</h2>
          <p>{main
            ? 'Copy the code, fill your cart and enter it before you pay.'
            : "We could not load today's offers. Please try again in a minute."}</p>
          {main && <CouponCard {...main} title='Your code' />}
          <Link href='/menu' className='ui-btn gold'>Order Now</Link>
        </div>
        {others.length > 0 && (
          <div className='h-offers-more'>
            {others.map((coupon) => <CouponCard key={coupon.code} {...coupon} />)}
          </div>
        )}
      </div>
    </section>
  );
};

export default OffersBanner;
