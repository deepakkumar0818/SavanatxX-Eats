'use client';

import { useContext } from 'react';
import { StoreContext } from '../../context/storeContext.js';
import CouponCard from '../../components/home/CouponCard';

const CouponList = () => {
  const { offers } = useContext(StoreContext);
  return (
    <>
      {offers ? (
        <div className='offers-list'>{offers.coupons.map((coupon) => <CouponCard key={coupon.code} {...coupon} />)}</div>
      ) : (
        <p className='empty-note'>We could not load the offers. Please try again in a minute.</p>
      )}
      <ul className='offers-rules'>
        <li>One coupon can be used per order.</li>
        <li>A coupon replaces the member discount. You can still use points.</li>
        {offers && <li>Points can pay for up to {offers.loyalty.maxShare * 100}% of the dishes in an order.</li>}
      </ul>
    </>
  );
};

export default CouponList;
