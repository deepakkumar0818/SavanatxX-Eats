import './Help.css'
import Link from 'next/link'

const TOPICS = [
  ['Start and finish work', '/admin/me', 'My page', ['Everyone signs in with their own user name. Tap your name at the top, then Start work and Finish work.', 'Ask for leave and change your password on the same page.']],
  ['Taking an order', '/admin/pos', 'New order', ['Choose the table, tap the dishes, then Send to kitchen. If the table already has a bill, the dishes are added to it.', 'For takeaway, delivery, Swiggy and Zomato choose the kind of order at the top.']],
  ['Table orders in the kitchen', '/admin/kitchen', 'Kitchen screen', ['Keep this screen open on the kitchen tablet. Tap the sound button once so new orders ring.', 'Move a whole ticket on with the big button, or one dish with the small one. Ingredients leave the stock when cooking starts.', 'A guest who needs a waiter or the bill appears at the top. Tap it when someone has gone to the table.']],
  ['Bill and payment', '/admin/orders', 'Orders and bills', ['Open the order. Discount, coupon and points come before the invoice. After the invoice the bill cannot change.', 'Take payment accepts cash, UPI and card, also mixed or split. A guest can also pay on their phone when online payment is set up.', 'To give money back, use Refund next to the payment.']],
  ['After the guests leave', '/admin/floor', 'Tables', ['A paid table is marked Cleaning. Tap it and choose Free and clean when it is ready.', 'Two tables pushed together: tap one, then Join to another table.']],
  ['Reservations', '/admin/bookings', 'Reservations', ['Bookings from the website are Pending until you confirm them.', 'When the guests come, tap Guests are here. Their table gets a bill with everything they already paid or ordered.']],
  ['Cash register', '/admin/register', 'Cash register', ['Open the register before the first cash payment with the cash that is in the drawer.', 'In the evening use Count and close. The difference is saved with your reason.']],
  ['Dishes and stock', '/admin/list', 'Dishes', ['To hide a dish for today, mark it Unavailable instead of deleting it.', 'Recipes tell how much of each ingredient a dish needs. Without a recipe the stock does not change and the food cost is unknown.', 'Goods that arrive are entered under Purchase, Receive goods.']],
  ['Table QR codes', '/admin/qr-codes', 'Table QR codes', ['Every table has its own code. Print it and keep it on that table only.', 'If a code gets shared outside the restaurant, make a new one here. The old one stops working at once.']],
]

const Help = () => (
  <div className='help-page'>
    <h1>Staff guide</h1>
    {TOPICS.map(([title, href, label, steps]) => (
      <section key={title}>
        <h2>{title}</h2>
        <ul>{steps.map((step) => <li key={step}>{step}</li>)}</ul>
        <Link href={href}>Open {label}</Link>
      </section>
    ))}
  </div>
)

export default Help
