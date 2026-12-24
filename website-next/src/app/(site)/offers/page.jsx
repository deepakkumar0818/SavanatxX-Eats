import Link from 'next/link';
import PageTop from '../../../views/Pages/PageTop';
import CouponList from '../../../views/Pages/CouponList';
import { LoyaltyDetails } from '../../../components/home/Loyalty';
import SectionTop from '../../../components/home/SectionTop';

export const metadata = {
  title: 'Offers and rewards',
  description: 'Coupon codes, loyalty points, member discounts and a birthday reward.',
  alternates: { canonical: '/offers' },
};

export default function Page() {
  return (
    <>
      <PageTop title='Offers & Rewards' text='Copy a code, enter it in your cart and see the new total straight away.' />
      <section className='section'>
        <SectionTop title="Today's Coupons" />
        <CouponList />
      </section>
      <section className='section bleed h-loyalty'>
        <div className='wrap'>
          <SectionTop title='Loyalty Points' text='Every order you place while signed in counts.'>
            <Link href='/account' className='ui-btn'>See My Points</Link>
          </SectionTop>
          <LoyaltyDetails />
        </div>
      </section>
    </>
  );
}
