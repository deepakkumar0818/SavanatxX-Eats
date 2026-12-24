# Website content: what to change and where

The files are in `website-next/src` unless another folder is named.

## Before going live

- [ ] `config/restaurant.js`, `social`: put in the restaurant's own Instagram, Facebook, YouTube and LinkedIn pages. Icons without a link are hidden.
- [ ] `config/restaurant.js`, `stats`: check the delivery time and the price for two.
- [ ] `config/restaurant.js`, `hours` and `booking`: check the opening hours and the last time guests can book.
- [ ] `content/testimonials.js`: replace the three sample reviews with real ones, then remove `sample: true`. Until then the section is hidden.
- [ ] `public/images/site/gallery`: replace the stock photos of the rooms, chef and events with your own. The list is in `content/gallery.js`.
- [ ] `content/policies.js`: the privacy, terms and refund pages are drafts. Have the owner check them.
- [ ] `server/config/offers.js`: confirm every coupon, the points and the member discounts. They cost real money.
- [ ] `views/BookTable/BookTable.jsx`: the booking page mentions free parking, wheelchair access and private dining. Keep only what is true.
- [ ] `website-next/.env.local`: set `NEXT_PUBLIC_STORE_URL` to the live address, so search engines and shared links use it.

## Later

| To change | Edit |
| --- | --- |
| Dishes, prices, photos, sold out | Staff screens: `/admin/list` and `/admin/add` |
| Coupons, points, member levels | `server/config/offers.js`, then `npm run build` and restart |
| Blog posts | `content/posts.js` |
| Questions and answers | `content/faq.js` |
| Kinds of events | `content/events.js` |
| Category pictures | `public/images/site/categories` |
| App store links | `config/restaurant.js`, `app`. Without a link the badge says "Coming soon" |
| Colours | The first lines of `app/globals.css` |

The website reads new dishes and offers within a minute. Changes to files need `npm run build` again.

## How discounts work

The server works out every price from the menu, so a price can never be changed in the browser.
A coupon replaces the member discount, and points can be used with either.
Points are added when staff mark an order as **Delivered**.
