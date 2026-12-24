'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { StoreContext } from '../../context/storeContext.js';
import Icon from '../Icon/Icon';
import LoyaltyLevels from './LoyaltyLevels';
import SectionTop from './SectionTop';

const loyaltyBenefits = (offers) => {
  const loyalty = offers?.loyalty;
  const birthday = offers?.coupons.find(({ code }) => code.startsWith('BIRTHDAY'));
  return [
    { icon: 'coins', title: 'Earn on every order', text: loyalty ? `${loyalty.pointsPer100} points for every ₹100, added when your order is delivered.` : 'Points are added when your order is delivered.' },
    { icon: 'wallet', title: 'Redeem in your cart', text: loyalty ? `100 points take ₹${100 * loyalty.pointValue} off your next order.` : 'Use your points to pay for part of an order.' },
    { icon: 'percent', title: 'Member-only discounts', text: 'Higher levels save on every order, without a code.' },
    { icon: 'gift', title: 'Birthday reward', text: birthday ? `${birthday.title} with the code ${birthday.code}.` : 'A treat from us when your day comes round.' },
  ];
};

/** What members get, next to the membership levels. */
export const LoyaltyDetails = () => {
  const { offers } = useContext(StoreContext);
  return (
    <div className='h-loyalty-grid'>
      <ul className='h-benefits'>
        {loyaltyBenefits(offers).map(({ icon, title, text }) => (
          <li key={title}><Icon name={icon} size={28} /><div><h3>{title}</h3><p>{text}</p></div></li>
        ))}
      </ul>
      {offers && <LoyaltyLevels loyalty={offers.loyalty} />}
    </div>
  );
};

const Loyalty = () => (
  <section className='section bleed h-loyalty' aria-labelledby='loyalty-title'>
    <div className='wrap'>
      <SectionTop id='loyalty-title' title='Come Back, Get More' text='Sign in when you order and rewards add up by themselves.'>
        <Link href='/offers' className='text-link'>See Offers & Rewards <Icon name='arrow' size={18} /></Link>
      </SectionTop>
      <LoyaltyDetails />
    </div>
  </section>
);

export default Loyalty;
