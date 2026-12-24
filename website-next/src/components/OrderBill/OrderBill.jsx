import './OrderBill.css';
import { rupees } from '../../utils/money';

/** Older orders have no subtotal saved, and their amount included a delivery fee. New orders have no fee. */
export const orderTotals = ({ items, amount, subtotal: saved, discount = 0 }) => {
  const subtotal = saved || items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  return { subtotal, discount, deliveryFee: Math.max(amount + discount - subtotal, 0) };
};

export const discountLabel = ({ couponCode, pointsRedeemed }) =>
  ['Discount', couponCode && `(${couponCode})`, pointsRedeemed > 0 && `(${pointsRedeemed} points)`].filter(Boolean).join(' ');

const OrderBill = ({ order }) => {
  const { subtotal, deliveryFee, discount } = orderTotals(order);
  return (
    <div className='order-bill'>
      <ul>
        {order.items.map((item, index) => (
          <li key={index}><span>{item.quantity} × {item.name}</span><span>{rupees(item.price * item.quantity)}</span></li>
        ))}
      </ul>
      <dl>
        <div><dt>Subtotal</dt><dd>{rupees(subtotal)}</dd></div>
        {deliveryFee > 0 && <div><dt>Delivery fee</dt><dd>{rupees(deliveryFee)}</dd></div>}
        {discount > 0 && <div><dt>{discountLabel(order)}</dt><dd>−{rupees(discount)}</dd></div>}
        <div className='total'><dt>Total</dt><dd>{rupees(order.amount)}</dd></div>
      </dl>
    </div>
  );
};

export default OrderBill;
