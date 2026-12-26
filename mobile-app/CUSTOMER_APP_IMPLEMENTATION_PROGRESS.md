# Progress of the customer app

State: 26 December 2026. All customer screens are written and connected to the real server code. They were tested in Chrome against a private copy of the server with sample data. **No APK, AAB or iOS build exists yet, and the app has not run on a real phone.** Builds need the Expo account of the owner, and iOS also needs an Apple Developer account (see [BUILD.md](BUILD.md)).

## Modules

| Module | State |
|---|---|
| Splash screen, three-step introduction, permissions only when needed | Done |
| Sign up, sign in, sign out, browsing without a login | Done |
| Forgot password | Shows how to contact the restaurant. The server has no reset |
| Home, menu, dish, search, filters, favourites | Done |
| Scan a table, order with sizes, extras and wishes, call the waiter | Done |
| Cart, coupon, points, taxes, checkout | Done. All amounts come from the server |
| Cash on delivery, UPI and card with Razorpay | Written. The real payment window was not opened: no keys yet |
| Bill at the table: split, tip, pay, receipt, rating | Done, with the same note on Razorpay |
| Order tracking, history, order again, invoice | Done |
| Table booking with food in advance, my bookings, cancel | Done |
| Account, points, birthday | Done |
| Offers, events, contact, story, gallery, blog, questions, legal pages | Done, with the texts of the website |
| Notifications about the own order | Written. Needs Firebase, a build and migration 008 |

## Testing report

Chrome, 26 December 2026. Razorpay was replaced by a stand-in that signs payments like the real one; the server's own check of the signature was used.

| Journey | Checks | Result |
|---|---|---|
| Delivery: introduction, menu, cart, sign in, coupon, checkout, kitchen, live status, history, invoice, order again, online payment, account | 42 | passed |
| Table: wrong code, unknown table, order with choices, kitchen states live, waiter, split payment with tip, receipt, rating | 26 | passed |
| Booking with and without payment, cancel, contact, event, favourites, sign up, staff side, no internet | 28 | passed |
| All 23 addresses at widths of 320, 390 and 820 px: nothing wider than the screen, no errors | 72 | passed |
| Registering a phone for notifications, server side | 4 | passed |

The cases asked for by name:

| Case | What happens |
|---|---|
| Invalid QR code | The server refuses it; the app says so and stays on the scanner |
| Dish sold out while ordering | Disappears from the menu and the order, with a message |
| Payment cancelled | Nothing is paid, the cart stays |
| Payment with a false signature | Refused by the server, never shown or stored as paid |
| Answer lost while ordering | Sent again with the same number; exactly one order exists |
| No internet | The saved menu stays readable; the table page reconnects by itself |
| Order of another customer | Not found |

## Not tested

- Everything that needs a real phone: camera, encrypted storage, printing and sharing, vibration, position, back button, speed.
- The payment window of Razorpay and the UPI apps.
- Notifications arriving on a phone.
- Anything on an iPhone.

## Differences from the website

- "Dine In" on the home page opens the scanner. On the website it leads to booking a table; booking is still one tap away.
- The introduction, the scanner, "Scan table QR" and "Staff login" in the menu, and the switch for notifications are new.
- "Popular Areas" is left out, because it lists areas of Bangalore. The banner that advertises an app is left out too.
- Contact shows a button to the map instead of the map itself.
- The invoice prints the tax of the order. The website always prints ₹0.

## Proposed, not built

- **Deleting the account inside the app.** Apple and Google ask for this in apps with registration. It needs a decision about what happens to past orders and bills, which must be kept for tax. Needed before the app is handed in to a store.
- Password reset by email or WhatsApp.
- Address book on the server; the app remembers the last address.
- Sizes and extras for delivery orders; the delivery cart of the server knows only dish and number.
- Delivery orders without an account.
- Advertising by notification; needs the consent of the customer.

## Before it goes live

1. Publish the website of this repository (new routes, protection against double cash orders).
2. Run migration 008 in Supabase.
3. Put the keys of Razorpay on the server.
4. Build the app and try the list under "Not tested" on a phone.
