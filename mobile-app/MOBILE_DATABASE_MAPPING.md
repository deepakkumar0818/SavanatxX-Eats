# Mobile app and database mapping

The app and the website work on the same data. This document shows which screen of the app belongs to which part of the website, which addresses it uses and which tables stand behind them.

## How the app reaches the data

```
The app ────HTTPS──> Next.js server (/api/erp, /api/food, …) ──> Supabase Postgres, schema "coterie"
Website ────────────> the same server ───────────────────────────> the same tables
```

The brief describes an app that talks to Supabase directly. Checking the project showed three things that rule this out, so the app uses the server of the website instead:

| The brief assumes | How the project works | What the app does |
|---|---|---|
| Staff sign in with Supabase Authentication | Staff logins are in `coterie.employees` with their own signed token. Supabase Authentication in this project belongs to another application. | Signs in at `POST /api/admin/login`, the login of the website. The token is kept in the encrypted store of Android. |
| Photos are in Supabase Storage | Dish photos are stored in Cloudinary by the server. | Sends photos to `/api/food/add` and `/api/food/update`. |
| Supabase Realtime | The access rules need to know the staff member, branch and permissions of every request. Only the server sets these. Realtime would need a second set of rules that opens the tables to phones. | Asks again at short intervals: kitchen and requests 5 s, tables 8 s, orders and deliveries 10 s, dashboard 30 s. Push notifications come on top. |

Because of this no Supabase key is in the app, and prices, taxes, stock, payments and permissions are decided in one place only. For the same reason `@supabase/supabase-js` is not installed.

Live address: `https://the-coterie-house.vercel.app`. It can be changed with `EXPO_PUBLIC_API_URL`.

## Customer screens

The customer login is separate from the staff login (`token` header, kept in the encrypted store). Screens in the first four rows and the information pages work without a login.

| App screen | Website page | Addresses | Tables |
|---|---|---|---|
| Home, menu, dish, favourites | `/`, `/menu`, `/favourites` | `/api/food/list`, `/api/order/offers` | foods; favourites stay on the phone |
| Cart, before login | `/cart` | `/api/order/quote` | foods, settings |
| Scan, table, receipt | `/t/:token`, `/receipt/:token` | `/api/dine/table/:token`, `/order`, `/call-waiter`, `/pay`, `/pay/verify`, `/receipt/:token`, `/rate` | dining_tables, dine_bills, dine_orders, order_items, dine_payments, waiter_calls, feedback |
| Book a table, my bookings | `/book-table`, `/my-bookings` | `/api/table/available`, `/api/booking/create`, `/user-bookings`, `/cancel`, `/payment/create`, `/payment/verify` | bookings, dining_tables |
| Sign in, account | login window, `/account` | `/api/user/register`, `/login`, `/profile`, `/loyalty` | customers, loyalty_transactions |
| Cart, after login | `/cart` | `/api/cart/list`, `/add`, `/remove`, `/delete`, `/merge` | customers (cart) |
| Checkout | `/order` | `/api/order/place-cod`, `/create-razorpay`, `/verify-razorpay` | orders, dine_bills, dine_orders |
| Tracking, my orders | `/order/:id`, `/myorders` | `/api/order/mine/:id`, `/api/order/userorders` | orders |
| Order notifications | not on the website | `/api/user/device`, `/device/remove` | customer_devices |
| Contact, events | `/contact`, `/events` | `/api/message/add` | messages |

The app asks again every 8 seconds on the table and tracking pages, every 20 seconds in My Orders.

## Staff modules

Addresses without `/api` are under `/api/erp`. "Permission" is the name in `website-next/src/server/erp/permissions.ts`.

| App screen | Website | Permission | Addresses | Tables |
|---|---|---|---|---|
| Login, profile | `/admin` login, My page | any login | `/api/admin/login`, `/me`, `/me/password`, `/me/clock` | employees, roles, role_permissions, branches, attendance |
| Dashboard | Dashboard | `dashboard.view` | `/dashboard`, `/reports/run`, `/alerts` | dine_bills, dine_payments, refunds, order_items, dining_tables, inventory_items, bookings |
| POS, order before sending | New order | `orders.create` | `/pos/menu`, `/orders/create` | foods, dining_tables, dine_bills, dine_orders, order_items, customers, coupons, settings |
| Orders, order history, bill | Orders and bills | `orders.view` | `/orders`, `/orders/details`, `/orders/items/status`, `/orders/items/cancel`, `/orders/cancel`, `/orders/customer`, `/orders/transfer`, `/orders/merge`, `/orders/split`, `/orders/reprint` | dine_bills, dine_orders, order_items, order_events |
| Payments, receipt, invoice | Bill window | `payments.take`, `payments.refund`, `discounts.give` | `/orders/pay`, `/orders/discount`, `/orders/coupon`, `/orders/points`, `/orders/charges`, `/orders/invoice`, `/orders/invoice.pdf`, `/orders/refund`, `/orders/refund/settle` | dine_payments, refunds, coupons, loyalty_transactions |
| Cash register | Cash register | `register.use` | `/register`, `/register/open`, `/register/move`, `/register/close`, `/register/history` | cash_registers, register_sessions, cash_movements |
| Kitchen display | Kitchen screen | `kitchen.view`, `kitchen.update` | `/kitchen`, `/kitchen/completed` (new), `/kitchen/priority`, `/kitchen/station`, `/orders/items/status`, `/calls/done` | dine_orders, order_items, kitchen_stations, waiter_calls |
| Requests and ready dishes | Kitchen screen, floor | `tables.service` | `/kitchen`, `/floor`, `/calls/done`, `/orders/items/status` | waiter_calls, order_items |
| Tables, QR scan, QR codes | Tables, Manage tables, QR codes | `tables.view`, `tables.service`, `tables.manage`, `orders.edit` | `/floor`, `/floor/status`, `/floor/waiter`, `/floor/join`, `/floor/separate`, `/floor/details`, `/floor/scan` (new), `/api/table/*`, `/api/dine/qr`, `/api/dine/qr/reset` | dining_tables, dine_bills, employees |
| Deliveries, history | Deliveries | `delivery.manage`, `delivery.own` | `/deliveries`, `/deliveries/history` (new), `/orders/rider`, `/orders/delivery` | dine_bills, employees |
| Menu | Dishes, Add a dish | `menu.manage` | `/api/food/list`, `/api/food/add`, `/api/food/update`, `/api/food/status`, `/api/food/remove`, `/stations` | foods, kitchen_stations |
| Inventory | Stock | `inventory.view`, `inventory.manage` | `/ingredients`, `/stock/move`, `/stock/transfer`, `/stock/count`, `/stock/batches`, `/stock/movements`, `/stock/alerts`, `/stock/cancelled`, `/stock/return-cancelled`, `/locations` | inventory_items, stock_batches, stock_movements, storage locations |
| Purchase and suppliers | Purchase | `purchase.*`, `suppliers.*` | `/purchase/orders`, `/purchase/requests`, `/purchase/receive`, `/purchase/suggest`, `/suppliers`, `/suppliers/invoice`, `/suppliers/pay` | purchase_orders, purchase_requests, goods receipts, suppliers, supplier_invoices, supplier_payments |
| Reservations | Reservations | `reservations.view`, `reservations.manage` | `/reservations`, `/reservations/month`, `/reservations/tables`, `/reservations/counts`, `/reservations/status`, `/reservations/seat` | bookings, dining_tables, customers |
| Customers, feedback | Customers, Feedback | `customers.view`, `customers.manage` | `/customers`, `/customers/details`, `/customers/points`, `/customers/referral`, `/feedback`, `/feedback/handle` | customers, loyalty_transactions, feedback |
| Reports | Reports | `reports.view` | `/reports`, `/reports/run` (table, Excel, PDF) | the tables above, read only |
| Staff logins | Staff | `staff.manage` | `/employees`, `/employees/login`, `/roles` | employees, roles |
| Restaurant settings | Settings | `settings.manage` | `/settings` | settings |

### Only on the website

The brief does not ask for these on the phone. The app shows a link to them under More: recipes and food cost, offers and coupons, party bookings, WhatsApp campaigns, enquiries, shifts and salaries, expenses, activity log, comparing branches, and the drawn floor plan. Coupons that were made there can be used on a bill in the app.

## Roles

The bottom bar follows from the permissions of the role. If the owner changes a role on the website, the app follows as soon as it is opened again.

| Role | Bottom bar | Everything else under More |
|---|---|---|
| Owner, manager | Dashboard, POS, Orders, Kitchen | all allowed modules |
| Cashier | POS, Orders, Payments, Tables | register, reservations, customers |
| Waiter | Tables, POS, Orders, Requests | reservations, kitchen |
| Head chef | Kitchen, Inventory, Purchase | |
| Kitchen staff | Kitchen (New, Cooking, Ready, Completed) | |
| Delivery | Deliveries, Delivery history | |

## Order states

The brief names eight states. The database has them on two levels: every dish has a state, and the order takes the state of its slowest dish.

| Brief | Order (`dine_bills.stage`) | Dish (`order_items.status`) |
|---|---|---|
| New, Confirmed | Confirmed | New, Accepted |
| Preparing | Preparing | Cooking |
| Ready | Ready to Serve | Ready |
| Served | Served | Served |
| Completed | Completed (paid and served) | |
| Cancelled | Cancelled | Cancelled |
| Refunded | Refunded | |

## Added on the server

No table was copied and no existing address was changed. New:

- `GET /kitchen/completed`: tickets served today.
- `GET /deliveries/history`: finished deliveries; a rider sees only their own.
- `GET /floor/scan`: the table behind a scanned QR code.
- `POST /me/device`, `POST /me/device/remove`: phones that receive notifications.
- `POST /api/user/device`, `POST /api/user/device/remove`: the same for customers.
- `POST /api/order/place-cod` accepts an optional `requestId`. The same id gives the same order, never a second one.
- Tables `coterie.push_devices` and `coterie.customer_devices` in `website-next/src/server/db/migrations/008_push_devices.sql`, with a rollback file. They are **not applied to the live database yet**. Until then everything works except push notifications.

## Rules against double or wrong saving

| Danger | What prevents it |
|---|---|
| A customer pays, but the app closes | The webhook of Razorpay tells the server directly. The app also asks the server for the state of the order. |
| A false message "paid" | The server checks the signature of Razorpay. The app cannot mark anything as paid. |
| Another table or another customer | The server finds the table from the secret of the QR code, and an order only for its own customer. |
| The same order twice | Every order has its own number (`requestId`). The server saves a number once, however often it is sent. |
| A tap that is sent twice | Every change carries an `idempotency-key`. If there was no answer, the same key is sent again. |
| Wrong prices | The app sends only dish, choice and quantity. The server reads the prices from the menu. |
| Payment without internet | The button is switched off, and payments are never kept for later. |
| Stock taken twice | Only the server takes ingredients out, once per dish, when cooking begins. |
| Old order after a long time without internet | After 30 minutes it is no longer sent by itself. A person decides. |

## What is kept on the phone

| Data | Where |
|---|---|
| Login token, own name and permissions | encrypted store (Expo SecureStore) |
| Name, phone and address of a guest in an unsent order | encrypted store, removed after sending |
| Menu and table list, for up to 3 days | app storage |
| Dishes of the current and of unsent orders | app storage, without guest data |
| Customer login, last delivery address, phone and email of the last booking | encrypted store; login and address are removed by logging out |
| Cart before login, favourites, dishes picked at a table | app storage |
| Bills, payments, customers, reports | not kept |
