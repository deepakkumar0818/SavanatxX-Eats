# Deployment

## Settings

`website-next/.env.example` lists all of them. On Vercel they belong under **Settings, Environment Variables**; deploy again after a change.

| Name | Needed for |
| --- | --- |
| `DATABASE_URL` | Everything |
| `ADMIN_PASSWORD` | The first sign-in. Stops working once an owner has a login |
| `JWT_SECRET` | Logins. A long random text |
| `NEXT_PUBLIC_STORE_URL`, `PUBLIC_STORE_URL` | Address of the website: QR codes, receipt links |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payment and refunds. Webhook: `/api/dine/webhook/razorpay`, event `payment.captured` |
| `CLOUDINARY_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET_KEY` | Photos of dishes and expense bills. Needed on Vercel, which keeps no files |
| `WA_PHONE_ID`, `WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `STAFF_PHONE`, `OWNER_PHONE` | WhatsApp, see [QR_ORDERING_SETUP.md](QR_ORDERING_SETUP.md) |
| `GOOGLE_REVIEW_URL` | Review link after a rating |
| `CRON_SECRET` | The nightly timer on Vercel. A long random text |

**Settings** in the staff screens shows which services are connected.

## New, empty database

Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md). The setup file already holds every module.

## Upgrading the database that is in use

Do this while the restaurant is closed. The old website is not made for the upgraded database (its table orders would not get a correct total), and the new one does not run on the old database. So put the new version online directly after step 3.

1. `cd website-next`, then `npm run db:export`. This saves dishes and tables only. For everything else use a backup from Supabase (**Database, Backups**, or `pg_dump --schema=coterie`).
2. `npm run db:upgrade`. It writes two files in `src/server/db` and sends nothing.
3. Paste `upgrade.generated.sql` into the Supabase SQL Editor and press **Run**. It is one transaction: it works completely or changes nothing. A second run stops with "already exists".
4. Put the new version of the website online.
5. Open `/admin` and check the dashboard, an old order and a table QR code.

**Going back:** put the old version online, then run `downgrade.generated.sql`. Dishes, tables, bookings, QR orders and website orders stay. Everything entered in the new modules is lost: staff, stock, purchase, expenses, points, feedback, invoices. Customers without a website account are removed; UPI and card payments are kept as "online".

Both files only touch the schema `coterie`.

## First steps after the upgrade

1. **Settings**: restaurant, GST (ask your accountant), billing, charges.
2. **Staff**: add the owner with the role Restaurant Owner and a login. From then on the shared password is off. Then everyone else.
3. **Dishes**: GST rate if it differs, sizes and extras, veg or non-veg, allergens.
4. **Stock**: storage places, ingredients, opening stock. Then **Recipes**.
5. **Cash register**: open it before the first cash payment.

## Checks before going online

```
npm run lint
npm run typecheck
npm test
npm run build
npm run test:flows
```

`test:flows` needs a Postgres **on your own computer** with the setup file run in it, and its address in `DATABASE_URL`. It writes a lot of data and refuses any other address.

## Timed jobs

With `npm start` they run by themselves every minute. On Vercel, `vercel.json` calls `/api/erp/jobs` once a night, and they also run while a staff screen is open. Booking reminders and rating requests therefore only go out on time if a staff screen is open. For exact times, let any timer service call that address every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`.
