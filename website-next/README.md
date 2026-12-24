# The Coterie House (Next.js)

One app: the customer website at `/`, the staff screens at `/admin` and the API at `/api`.

```
npm install
npm run dev      # http://localhost:5173 while working on it
npm run build    # then `npm start` for the live site
```

Settings go in `.env.local`; `.env.example` lists them. The database is Supabase, see `../docs/SUPABASE_SETUP.md`.

The server also sends rating requests and the daily report, and may store dish photos in `uploads`. So host it where
`npm start` runs all day and files are kept, not on serverless hosting.

- `src/app` – the addresses of the site. `(site)` has the normal header and footer, `(guest)` holds
  the table QR pages and receipts, `admin` holds the staff screens.
- `src/views` – what each page shows.
- `src/admin` – everything used only by the staff screens, with its own styles in `admin.css`.
- `src/server` – orders, payments, bookings, menu and database. `pages/api/[...path].js` passes every `/api` request to
  `server/app.js`. Prices and coupons are in `server/config/offers.js`.
- `src/config/restaurant.js` – phone, address, opening hours, social links and the numbers on the home page.
- `src/content` – blog, questions, reviews, gallery and policy texts. See `../docs/WEBSITE_CONTENT.md`.
