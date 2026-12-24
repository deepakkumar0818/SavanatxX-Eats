'use client';

import { useContext } from 'react';
import Link from 'next/link';
import './OrderPages.css';
import { StoreContext } from '../../context/storeContext.js';
import { restaurant, telLink } from '../../config/restaurant';
import { useOrder } from '../../utils/useOrder';
import { rupees } from '../../utils/money';
import Icon from '../../components/Icon/Icon';
import OrderBill from '../../components/OrderBill/OrderBill';

const PAYMENT = { COD: 'Cash on delivery', UPI: 'UPI', CARD: 'Card' };
const orderNumber = (order) => `#${order._id.slice(-8).toUpperCase()}`;

/** What to show while there is no order to show. */
const NoOrder = ({ signedOut, error }) => {
  const { setShowLogin } = useContext(StoreContext);
  if (!signedOut && !error) return <div className='page-loading' aria-busy='true' />;
  return (
    <div className='order-page'>
      <div className='empty-note'>
        <p>{signedOut ? 'Sign in to see this order.' : error}</p>
        {signedOut
          ? <button type='button' className='ui-btn' onClick={() => setShowLogin(true)}>Sign In</button>
          : <Link href='/myorders' className='ui-btn'>My Orders</Link>}
      </div>
    </div>
  );
};

const Facts = ({ order }) => (
  <dl className='order-facts'>
    <div><dt>Order number</dt><dd>{orderNumber(order)}</dd></div>
    <div><dt>Payment</dt><dd>{PAYMENT[order.paymentMethod] ?? 'Online'}{order.payment && ', paid'}</dd></div>
    {order.paymentId && <div><dt>Payment ID</dt><dd>{order.paymentId}</dd></div>}
    <div><dt>Deliver to</dt><dd>{order.address.street}, {order.address.city} {order.address.zipCode ?? order.address.zipcode}</dd></div>
    {order.note && <div><dt>Note to the kitchen</dt><dd>{order.note}</dd></div>}
  </dl>
);

export const OrderConfirmed = ({ orderId }) => {
  const { order, error, signedOut } = useOrder(orderId);
  if (!order) return <NoOrder signedOut={signedOut} error={error} />;
  if (order.status === 'Pending Payment' || order.status === 'Payment Failed') return <TrackOrder orderId={orderId} />;
  return (
    <div className='order-page order-placed'>
      <div className='tick'><Icon name='check' size={42} /></div>
      <h1>Order Placed Successfully!</h1>
      <p>Thank you, {order.address.firstName}. The kitchen has your order, and most deliveries take 25 to 30 minutes.</p>
      <div className='order-card-plain'>
        <Facts order={order} />
        <OrderBill order={order} />
      </div>
      <div className='order-actions-row'>
        <Link href={`/order/${orderId}`} className='ui-btn'>Track Your Order</Link>
        <Link href='/' className='ui-btn outline'>Back to Home</Link>
      </div>
    </div>
  );
};

const STEPS = [
  { status: 'Food Processing', icon: 'chef', title: 'Preparing your food', text: 'The kitchen has your order.' },
  { status: 'Out for delivery', icon: 'truck', title: 'On the way', text: 'Your order has left the restaurant.' },
  { status: 'Delivered', icon: 'check', title: 'Delivered', text: 'Enjoy your meal!' },
];

export const TrackOrder = ({ orderId }) => {
  const { order, error, signedOut } = useOrder(orderId);
  if (!order) return <NoOrder signedOut={signedOut} error={error} />;
  const step = STEPS.findIndex(({ status }) => status === order.status);
  const delivered = order.status === 'Delivered';
  return (
    <div className='order-page'>
      <h1>Track Your Order</h1>
      {error && <p className='order-warning' role='status'>{error}</p>}
      <div className='order-card-plain'>
        {step < 0 ? (
          <>
            <h2>{order.status === 'Pending Payment' ? 'Waiting for your payment' : 'This order was not paid'}</h2>
            <p>The kitchen starts when the payment of {rupees(order.amount)} arrives. If you closed the payment window, please check out again. If money left your account, contact us.</p>
            <div className='order-actions-row'><Link href='/cart' className='ui-btn'>Back to Cart</Link></div>
          </>
        ) : (
          <ol className='order-steps' aria-live='polite'>
            {STEPS.map(({ status, icon, title, text }, index) => {
              const state = index < step || delivered ? 'done' : index === step ? 'now' : '';
              return (
                <li key={status} className={state} aria-current={index === step ? 'step' : undefined}>
                  <span className='dot'><Icon name={state === 'done' ? 'check' : icon} size={22} /></span>
                  <div><b>{title}</b>{index <= step && text}</div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className='order-card-plain'>
        <h2>Order Details</h2>
        <Facts order={order} />
        <OrderBill order={order} />
      </div>
      <div className='order-actions-row'>
        {restaurant.phone && <a href={telLink} className='ui-btn outline'><Icon name='phone' size={18} />Call Us</a>}
        <Link href='/myorders' className='ui-btn outline'>All My Orders</Link>
      </div>
    </div>
  );
};
