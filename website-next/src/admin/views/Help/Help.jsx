import './Help.css'
import Link from 'next/link'

const TOPICS = [
  ['Table orders in the kitchen', '/admin/kitchen', 'Kitchen Screen', [
    'Keep this screen open on the kitchen tablet. Tap the sound button once so new orders ring.',
    'Tap an order to move it on: New, Cooking, Ready, Served.',
    'A guest who needs a waiter appears at the top. Tap it when someone has gone to the table.',
  ]],
  ['Taking payment at a table', '/admin/dashboard', 'Dashboard', [
    'Guests can pay on their phone when online payment is set up.',
    'For cash, find the table under Live tables and tap “Paid in cash”. This closes the bill and frees the table.',
  ]],
  ['Delivery orders', '/admin/orders', 'Delivery Orders', [
    '“New” in the menu means an order has come in that was not opened on this device yet.',
    'Set each order to Out for delivery, then Delivered. Delivered also marks a cash order as paid and gives the customer their points.',
  ]],
  ['Dishes and stock', '/admin/list', 'Menu Items', [
    'Edit changes the name, photo, description, category, price, veg or non-veg, and allergens.',
    'Set “Portions in stock” only for dishes you want to count. At 0 the dish shows as sold out by itself.',
    'To hide a dish for today, mark it Unavailable instead of deleting it.',
  ]],
  ['Table bookings', '/admin/bookings', 'Table Bookings', [
    'New bookings are Pending until you confirm them.',
    'Mark a booking Completed or Cancelled to free the table.',
  ]],
  ['Table QR codes', '/admin/qr-codes', 'Table QR Codes', [
    'Every table has its own code. Print it and keep it on that table only.',
    'If a code gets shared outside the restaurant, make a new one here. The old one stops working at once.',
  ]],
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
