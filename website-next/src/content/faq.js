import { openingHours } from '../config/restaurant';

export const FAQ = [
  { q: 'When are you open?', a: `${openingHours().join('. ')}.` },
  { q: 'How long does delivery take?', a: 'Most orders arrive in 25 to 30 minutes. It can take longer at busy times or for addresses further away.' },
  { q: 'What does delivery cost?', a: 'There is no delivery fee. You pay only for your dishes.' },
  { q: 'How can I pay?', a: 'Pay by UPI or card when you order, or in cash when your food arrives. At the restaurant you can also pay from your phone by scanning the QR code on your table.' },
  { q: 'How do I use a coupon?', a: 'Copy the code from Offers & Rewards, open your cart and enter it under "Apply promo code". One coupon can be used per order.' },
  { q: 'How do I follow my order?', a: 'Sign in, open My Orders and choose Track. The page updates by itself while we cook and deliver.' },
  { q: 'How do loyalty points work?', a: 'You earn points on every order you place while signed in. They are added when the order is delivered, and you can use them in your cart on a later order.' },
  { q: 'Can I order from my table?', a: 'Yes. Scan the QR code on your table to see the menu, order and pay from your phone. You do not need an app or an account.' },
  { q: 'Can I change or cancel a table booking?', a: 'You can see and cancel your bookings under My Bookings. To change the time or the number of guests, please call us.' },
  { q: 'Do you host parties?', a: 'Yes, from birthdays to office dinners. Send us an enquiry on the Events page and we will call you to plan it.' },
  { q: 'I have a food allergy. What should I do?', a: 'Open a dish to see the allergens we have listed, and tell us about your allergy before you order.' },
];
