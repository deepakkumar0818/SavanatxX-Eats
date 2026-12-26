# Progress of the staff side

The customer side has its own page: [CUSTOMER_APP_IMPLEMENTATION_PROGRESS.md](CUSTOMER_APP_IMPLEMENTATION_PROGRESS.md). Since both sides are in one app, the staff screens are under `/staff`.

State: 26 December 2026. The code of all screens is written and was tested in Chrome against a private copy of the server with sample data. **It has not run on an Android phone yet, and no APK exists yet**: this needs the Expo account of the owner (see BUILD.md).

## Phases

| | Phase | State |
|---|---|---|
| 1 | Audit and mapping | Done |
| 2 | Expo project | Done: Expo SDK 58, React Native 0.88, TypeScript, NativeWind |
| 3 | Login and navigation | Done. Forgotten passwords are set by a manager, because the server has no reset by email |
| 4 | Dashboard | Done |
| 5 | POS | Done |
| 6 | Orders | Done |
| 7 | Kitchen | Done |
| 8 | Tables and menu | Done |
| 9 | Inventory and reservations | Done, with purchase and suppliers |
| 10 | Customers and reports | Done, with feedback, cash register, staff logins and settings |
| 11 | Native functions | Written, not tried on a phone |
| 12 | Tests and APK | Browser tests done. APK and AAB open |

## Tested

In Chrome, with phone, small phone and tablet sizes.

| Test | Result |
|---|---|
| Type check | no errors |
| Android bundle (Hermes) | is built |
| All 19 screens open for the owner, fit the width, no console errors | passed |
| Bottom bar of owner, cashier, waiter, chef, rider | passed |
| Repeated after the customer side was added (all staff tests) | passed |
| Order by the waiter, cooked by the chef, split payment by the cashier; every button of the kitchen pressed twice | passed, nothing doubled |
| Answer of the server lost while sending an order | sent again with the same number, saved once |
| Order without internet | kept, sent once after reconnecting |
| Payment without internet | not possible, as intended |
| Discount, wrong coupon, split, move, merge, cancel a dish, refund | passed |
| Supplier, purchase order, receiving goods, stock count | passed |
| Customer, points, booking, cancel booking, settings, table, hide a dish | passed |
| Register: open, put in cash, count, close | passed |
| Rider sees only own deliveries, takes cash, history | passed |
| Expired login | leads to the login page |
| New addresses of the server, with and without permission | passed |

## Not tested

- Everything that needs a real phone: camera and QR scanner, vibration, sound, printing, sharing files, the back button of Android, encrypted storage, app icon and splash screen, speed.
- Push notifications: need Firebase, an EAS build and the new table (migration 008).
- Uploading a dish photo: the test server has no Cloudinary keys. The form asks for the photo as it should.
- Refunds through Razorpay: need the keys of the restaurant.

## Known limits

- The live server must be updated first. Until then the completed kitchen tickets, the delivery history and the QR scanner say that the website needs the newest version.
- New data comes by asking every 5 to 30 seconds, not at the same moment.
- Without internet only orders can be taken. Everything else needs a connection.
- Recipes, offers, party bookings, WhatsApp campaigns, enquiries, shifts, salaries, expenses and the activity log stay on the staff website. The app links to them.

## Found and fixed while testing

- Stock count stayed on "loading" and would have sent a wrong format.
- Sales card on the dashboard had white text on white.
- `expo-asset` was missing, which can crash an installed app.
