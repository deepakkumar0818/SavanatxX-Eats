# The Coterie House app

One app for Android and iOS, made with React Native and Expo.

- **Customers** see the restaurant as on the website: menu, cart, delivery, payment, order tracking, ordering at the table, bookings, points. The app opens here.
- **Staff** sign in under Menu, Staff login, and get POS, kitchen, tables, stock and reports. A phone with a staff login opens there directly.

The two sides have separate logins and share no screens. Both use the server of the website.

```
cd mobile-app
npm install
npx expo start
```

- [BUILD.md](BUILD.md): environment, APK, stores, iOS, push notifications
- [CUSTOMER_APP_AUDIT.md](CUSTOMER_APP_AUDIT.md): what customers could do before the app, and proposals
- [CUSTOMER_APP_IMPLEMENTATION_PROGRESS.md](CUSTOMER_APP_IMPLEMENTATION_PROGRESS.md): customer side, done, tested and open
- [MOBILE_IMPLEMENTATION_PROGRESS.md](MOBILE_IMPLEMENTATION_PROGRESS.md): the same for the staff side
- [MOBILE_DATABASE_MAPPING.md](MOBILE_DATABASE_MAPPING.md): which screen uses which data, and why the app does not talk to Supabase directly

| Folder | Content |
|---|---|
| `app/(shop)` | Customer screens, same addresses as on the website |
| `app/staff` | Staff screens |
| `src/shop` | Parts and rules of the customer side: cart, checkout, payment, bill |
| `src/features`, `src/ui` | Parts of the staff side; the QR scanner is used by both |
| `src/lib` | Server, login, offline orders, notifications, printing |

`@site/...` means `website-next/src/...`. Restaurant details, opening hours, texts, categories and icons are read from there, so they are changed in one place. A change reaches the phones with the next build.

Prices, taxes, stock, permissions and payments are decided by the server only.
