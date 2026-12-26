# Staff screens on phones and tablets

The staff screens (`/admin`) are one application for every device. There is no separate phone version, login or database.

## Sizes

| Width | What changes |
| --- | --- |
| up to 374 px | Dishes stand in one column |
| 375 to 700 px | Two dishes next to each other. Every table row is a card. Tabs and number cards are one row to swipe |
| 701 to 1023 px | Tables with columns again. Kitchen shows one status at a time up to 800 px, then three columns |
| up to 1023 px | Bar at the bottom, page name in the top bar, dialogs come up from the bottom |
| 1024 px and more | Side menu, as before |

The bar at the bottom shows Dashboard, Orders, Kitchen and Menu. Whoever may not open one of these gets the next page they may open. Everything else is under **More**. The order is `FIRST` in `src/admin/erp/menu.ts`.

## Shared parts

| Part | Where |
| --- | --- |
| Bar at the bottom and More | `src/admin/components/MobileNav` |
| Page, dialogs, question before deleting, tables, tabs, number cards that filter (`Counters`), loading, empty and error states | `src/admin/erp/ui.tsx`, `erp.css` |
| Colours and sizes | top of `src/admin/admin.css` |
| Smaller dish photos (`smallPhoto`) | `src/admin/photo.js` |
| Installing, service worker, online or offline | `src/admin/pwa.ts` |

## Installing the app

Needs the published website (https). Every person signs in once on their own device.

- **Android (Chrome):** open `/admin`, sign in, tap **More**, then **Install the app**. Or use the menu ⋮ and **Add to Home screen**.
- **iPhone and iPad (Safari):** open `/admin`, tap the Share button, then **Add to Home Screen**. Apple has no install button for websites.
- **Computer (Chrome or Edge):** open `/admin` and click the install icon in the address bar.

A new version is loaded by itself the next time a page is opened with internet.

## What is kept on the device

`public/admin-sw.js` works only below `/admin`. It keeps program files (`/_next/static`), the app icon and the offline page. It never keeps pages or anything from `/api`, so no order, customer or payment is stored by it. Without internet the app says so and saves nothing. Orders cannot be taken offline.

## Updates on screen

The kitchen asks for news every 5 seconds, tables every 8, orders and deliveries every 10, bookings, the dashboard and the bell every 30, messages every 60. Sound in the kitchen has to be turned on with one tap each time the page is opened, because browsers require it.
