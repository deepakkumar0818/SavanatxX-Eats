# Customer side: what exists today

Audit of the customer website (`website-next`) before its mobile app was written, 26 December 2026.
The phone version of the website is the design reference. Nothing here is a wish; proposals are listed separately at the end.

## 1. How customers use the restaurant today

| Way | Starts at | Login | Ends with |
|---|---|---|---|
| Delivery order | Home or menu → cart → checkout | Needed for checkout. The cart works without. | Order page that follows the kitchen, points |
| Order at the table | QR code on the table, `/t/<secret>` | None | Dishes go to the kitchen, bill is paid by phone or in cash, receipt with rating |
| Table booking | `/book-table` | None | Booking waits for confirmation; food can be ordered and paid in advance |
| Party enquiry, message | `/events`, `/contact` | None | Staff call back |

## 2. Pages

| Page | Content | Data |
|---|---|---|
| `/` | Hero with search and opening status, three facts, ways to enjoy, categories, popular dishes with filters, coupons, story, gallery, blog, events, reservation form, reasons, loyalty | menu, offers, content files |
| `/menu` | Delivery area, search, category pictures and pills, filters (veg, rating, offers, fast, price), sorting, grid or list | `GET /api/food/list` |
| `/menu/[id]` | Photo, veg mark, price, spice, cooking time, allergens, related dishes | menu |
| `/cart` | Lines, cooking instructions, coupon, points, bill, way to pay | `POST /api/order/quote` |
| `/order` | Address, way to pay, summary | `place-cod`, `create-razorpay`, `verify-razorpay` |
| `/order/[id]`, `/order/[id]/confirmed` | Steps, bill, facts; asks again every 20 s | `GET /api/order/mine/:id` |
| `/myorders` | Counts, list, order again, invoice | `POST /api/order/userorders` |
| `/account` | Name, birthday, points, level | `/api/user/profile`, `/api/user/loyalty` |
| `/favourites` | Saved dishes, quick order | kept on the device |
| `/book-table`, `/my-bookings` | Three steps; list by email **and** phone, cancel | `/api/table/available`, `/api/booking/*` |
| `/t/[token]` | Menu of the table, sizes and extras, wishes, waiter, bill, split, tip, payment | `/api/dine/*`, every 8 s |
| `/receipt/[token]` | Bill, payments, rating, Google review link | `/api/dine/receipt/:token`, `/api/dine/rate` |
| `/offers` `/events` `/our-story` `/gallery` `/blog` `/blog/[slug]` `/contact` `/faq` `/privacy` `/terms` `/refund-policy` | Texts in `src/content`, facts in `src/config/restaurant.js` | `/api/order/offers`, `/api/message/add` |

## 3. Accounts

- Email and password. The server answers with a token (header `token`), separate from the staff login. No one-time codes, no Google or phone login.
- The website keeps the token in the browser. A rejected token is answered with `success: false` and a message, not with status 401.
- There is **no** customer "forgot password" on the server.

## 4. Orders, money and safety

- The server works out every price from the menu, the coupon, the points and the tax settings. The browser only sends dish numbers and quantities.
- Online payment: the order is saved as *Pending Payment*, Razorpay opens, the signature is checked on the server. The Razorpay webhook settles it too if the phone never comes back. Both may arrive; the second one changes nothing.
- Table orders carry a `requestId`, so an order that is sent twice is saved once. **Cash delivery orders had no such key**: a lost answer could lead to a second order. This is fixed on the server together with the app.
- The secret in the QR link identifies the table. The server finds table and bill from it; no table number is ever accepted from the phone.
- A paid delivery order and every table order become bills of the ERP, so they are in the POS and on the kitchen display. The kitchen's progress changes the customer's order.

## 5. Tables used (schema `coterie`)

`foods`, `customers` (with cart), `orders`, `dining_tables`, `dine_bills`, `dine_orders` and their items, payments, `bookings`, `messages`, offers and settings. All have row level security, and only the server of the website has a database login. The app therefore calls the existing API and holds no Supabase key.

## 6. Storage and live updates

- Dish photos: Cloudinary, or files of the website. Pictures of the pages: `public/images/site`.
- Live updates: the pages ask the server again. Supabase Realtime is not used, because it would need a database key on every phone.
- Notifications to customers: only WhatsApp for table guests who leave a number, once it is configured. None for delivery orders.

## 7. Design that the app must keep

Maroon `#861919`, dark brown `#2b100e`, gold `#e8b76a`, cream `#fff8f1`; Playfair Display for headings, Outfit for text; round buttons, cards with 20–24 px corners; dark bar with the phone number, white header with logo, search, cart, sign-in and menu button; dark footer; green WhatsApp button. The table and receipt pages have no header or footer. The website has no bottom tab bar, so the app has none.

## 8. Things that are not right on the website

- "Popular Areas" in the delivery window lists areas of Bangalore; the restaurant is in Lucknow. The app leaves them out.
- The menu shows a "25–30 min" delivery time that is a fixed text.
- The invoice in My Orders always prints "Tax ₹0", also when tax was charged. The app prints the tax of the order.
- The booking page says that a confirmation email has been sent. That is only true once email is configured, so the app does not claim it.

## 9. Not supported today: proposals

| Wish | State |
|---|---|
| Reset a password without calling | Needs an email service and a new server route. The app shows how to contact the restaurant. |
| Address book in the account | The server stores an address only inside an order. The app remembers the last address on the phone, encrypted. |
| Sizes and extras for delivery orders | The delivery cart of the server knows dish and quantity only. They work for orders at the table. |
| Guest checkout for delivery | The server needs an account. |
| Promotional notifications | Need the customer's consent stored on the server and a screen for staff. |
| Notifications about the own order | **Added**: one new table, `customer_devices`, in migration 008. |
