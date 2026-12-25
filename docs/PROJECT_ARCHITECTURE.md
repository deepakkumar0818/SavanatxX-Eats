# Architecture

One Next.js 16 app in `website-next`: the website at `/`, the table pages at `/t/<token>`, the staff screens at `/admin`, the API at `/api`. The data is in Supabase Postgres, schema `coterie`.

```
Guest's phone ─┐
Website ───────┼─ /api/dine, /api/order, /api/booking … ─┐
Staff screens ─┴─ /api/erp ──────────────────────────────┼─ src/server/erp (rules) ─ Postgres (rules checked again)
Razorpay, WhatsApp ─ signed webhooks ────────────────────┘
```

## Where things are

| Folder in `website-next/src` | What is in it |
| --- | --- |
| `app` | Addresses. `(site)` website, `(guest)` table pages and receipts, `admin` staff screens |
| `views`, `components` | Website and guest pages |
| `admin/erp` | Staff screens in TypeScript. `ui.tsx` holds the shared parts: page, table, list, form, dialog, charts. `menu.ts` is the menu with the permission for each page |
| `admin/views`, `admin/components` | Kitchen, dishes, tables, QR codes, enquiries, and the frame around every page |
| `server/erp` | Business rules in TypeScript, listed below |
| `server/controllers`, `routes`, `services` | Website, guests, payments, WhatsApp, timed jobs |
| `server/db/migrations` | Changes to the database, each with a rollback |

| File in `server/erp` | Rules |
| --- | --- |
| `orders.ts` | The only place that opens bills, adds dishes, changes cooking status, takes payments, refunds and closes orders |
| `money.ts` | The only place that works out a bill: discount, points, service charge, GST, rounding |
| `stock.ts` | Stock ledger, batches (first to expire goes first), deduction by recipe |
| `delivery.ts`, `reservations.ts`, `offers.ts` | Deliveries, bookings, coupons, happy hour and points |
| `permissions.ts`, `staff.ts` | What roles may do, login, and who is asking |
| `http.ts`, `resource.ts` | Every staff address goes through `route()`: login, permission, checked input, one transaction, no double saving |
| `reports.ts`, `files.ts` | Reports, Excel and PDF |
| `api-*.ts` | The addresses |

## Decisions

- **One order system.** A QR order, a counter order and a website order are all a row in `dine_bills`, with tickets in `dine_orders` and dishes in `order_items`. The existing tables were extended instead of making new ones, so QR codes, receipts and customer pages keep working. A website order also keeps its row in `orders` for the customer's account.
- **Two checks for every right.** The server checks the permission, and Postgres checks permission and branch again.
- **Staff accounts are in `coterie.employees`,** not in Supabase Auth, because Supabase Auth of this project is shared with another application.
- **Screens ask again every 5 to 30 seconds** instead of using Supabase Realtime. Realtime would mean opening the tables to the browser. The kitchen shows a warning when the connection is lost and loads everything again after a refresh.
- **A payment by Razorpay counts only** after the server has checked its signature or received the signed webhook.
- **Nothing is invented.** GST, GSTIN, FSSAI number, invoice letters, service charge and delivery charge are empty or 0 until the owner fills them in. Without a GSTIN no GST is charged.
- **Timed jobs** run inside `npm start`. On Vercel, which has no running server, they run whenever a staff screen is open and once a night by `vercel.json`.
