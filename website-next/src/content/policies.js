import { restaurant } from '../config/restaurant';

// Drafts. The owner should read and correct them before the website goes live.
const contact = `Write to ${restaurant.email} or call ${restaurant.phone}.`;

export const PRIVACY = {
  title: 'Privacy Policy',
  intro: `This page explains what ${restaurant.name} does with your information when you use this website.`,
  sections: [
    { heading: 'What we collect', text: ['Your name, email address and password when you create an account. Passwords are stored in a scrambled form that we cannot read.', 'Your delivery address, phone number and order details when you order. Your contact details, date and number of guests when you book a table or send an enquiry. Your birthday, only if you add it for the birthday reward.'] },
    { heading: 'What we use it for', text: ['To prepare and deliver your orders, keep your bookings, answer your messages and look after your loyalty points. If you give us your WhatsApp number at the table, we use it to send your receipt and messages about your visit.'] },
    { heading: 'Payments', text: ['Online payments are handled by Razorpay. Your card and UPI details go to them and are never stored by us.'] },
    { heading: 'Location', text: ['The menu page can show your area if you allow it. Your browser then sends your position to OpenStreetMap to look up the name of the area. We do not store it.'] },
    { heading: 'What is kept in your browser', text: ['Your sign-in, your cart, your favourites and your recent areas are kept in your browser so that the website remembers them. You can clear them in your browser settings.'] },
    { heading: 'Your choices', text: [`You can ask us to show, correct or delete your information. ${contact}`] },
  ],
};

export const TERMS = {
  title: 'Terms & Conditions',
  intro: `These terms apply when you order, book or pay through the ${restaurant.name} website.`,
  sections: [
    { heading: 'Orders', text: ['An order is accepted when you see the confirmation page. If a dish runs out or we cannot deliver to your address, we will call you to change or cancel the order.'] },
    { heading: 'Prices', text: ['Prices are in Indian rupees. The total in your cart, after any discount, is what you pay.'] },
    { heading: 'Coupons and loyalty points', text: ['One coupon can be used per order. Coupons and points have no cash value and cannot be moved to another account. Points are added when an order is delivered. We may change or end an offer, but not for an order you have already placed.'] },
    { heading: 'Table bookings', text: ['Please arrive on time and call us if you are late or cannot come. An event is booked only after we confirm it with you.'] },
    { heading: 'Allergies', text: ['We list the allergens we know about, but our kitchen handles nuts, milk, wheat and other allergens. Tell us about an allergy before you order.'] },
    { heading: 'Your account', text: ['Keep your password to yourself, and tell us if you think someone else is using your account.'] },
    { heading: 'Questions', text: [contact] },
  ],
};

export const REFUNDS = {
  title: 'Refund Policy',
  intro: 'We want you to enjoy your meal. If something is wrong, tell us and we will look into it.',
  sections: [
    { heading: 'Wrong, missing or damaged items', text: [`Contact us as soon as you can on the day of the order, with the order number and a photo if possible. ${contact}`, 'After checking, we will send the item again or refund it.'] },
    { heading: 'Cancelling an order', text: ['Call us straight away. We can cancel and refund an order if cooking has not started.'] },
    { heading: 'Payment taken but no order', text: ['If money left your account and you do not see an order in My Orders, send us the payment ID. A payment without an order is refunded in full.'] },
    { heading: 'How refunds are paid', text: ['Online payments are refunded to the card or UPI account you paid with. How long it takes depends on your bank.'] },
    { heading: 'Pre-orders with a table booking', text: ['Tell us as early as possible if you need to cancel. We will explain what can be refunded, depending on how much has been prepared.'] },
  ],
};
