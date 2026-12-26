# Progress

State: 25 December 2026. Everything below is built and checked on a private copy of the database. The live database and the live website are unchanged until the owner approves the upgrade.

## Modules

| | Module | State |
| --- | --- | --- |
| 1 | Dashboard | Done |
| 2 | POS and billing | Done |
| 3 | Orders | Done |
| 4 | Kitchen | Done |
| 5 | Tables | Done |
| 6 | Reservations | Done |
| 7 | Stock | Done |
| 8 | Recipes and food cost | Done |
| 9 | Purchase | Done |
| 10 | Suppliers | Done |
| 11 | Customers | Done |
| 12 | Loyalty and offers | Done |
| 13 | Staff | Done |
| 14 | Roles and permissions | Done |
| 15 | Expenses | Done |
| 16 | Cash register | Done |
| 17 | Reports | Done, with Excel and PDF |
| 18 | WhatsApp | Built. Needs the restaurant's Meta account and approved templates |
| 19 | Feedback | Done |
| 20 | Delivery | Done |
| 21 | Party bookings | Done |
| 22 | Branches | Done |
| 23 | Settings | Done |
| 24 | Staff screens for phones and tablets, installable app | Done, see STAFF_APP.md |

## Checked

| What | Result |
| --- | --- |
| Important flows on a real Postgres (`npm run test:flows`): login, rights, branches, orders, kitchen, tax, payments, webhook sent twice, refunds, stock, purchase, bookings, register, points | 23 of 23 |
| Quick checks (`npm test`) | 7 of 7 |
| Upgrade of a database in use, rollback, upgrade again; other tables of the project untouched | 40 of 40 |
| Every staff page on desktop and phone, and the daily work done by clicking through it in Chrome | passed |
| Website, QR ordering, bookings, online payment with a stand-in for Razorpay | passed |
| Staff screens at 320, 375, 430, 768, 1024 and 1366 px: all 30 pages, nothing wider than the screen | passed |
| Phone screens, rights per role, install file, offline page, nothing private saved on the device | passed in Chrome |
| Types, lint (no errors), production build | passed |

## Not checked with the real service

- **Razorpay:** payment and refund with real keys. Signatures and webhooks were checked with test keys and a stand-in.
- **WhatsApp:** real sending. Without keys, messages are marked as skipped.
- **Cloudinary:** uploading with a real account.
- **Phones:** the screens were checked in Chrome with phone sizes, not on a real iPhone or Android phone. Installing was not tried on a device.
- **Printers:** tickets and bills use the print window of the browser, for 58 and 80 mm paper. Not tried on a real printer.

## Known limits

- Swiggy and Zomato orders are typed in by staff. There is no connection to them.
- A dish where the guest must choose a size cannot be ordered in the website cart, only at the table, at the counter or by phone. The cart says so.
- The website sells the menu of the first branch only.
- Screens refresh every few seconds instead of instantly.
- Currency is the rupee and the logo is the file `public/logo.png`; neither can be changed in Settings.
- Staff cannot reset a forgotten password themselves. A manager sets a new one under Staff.
- Limits against too many requests are counted for each server copy separately on Vercel.
- The last booking time stays 9:30 PM until the owner decides otherwise.

## The restaurant has to fill in

GSTIN, GST rate, FSSAI number, invoice letters, service and delivery charge, discount limit; veg or non-veg and allergens for each dish; ingredients, opening stock and recipes; staff and logins.
