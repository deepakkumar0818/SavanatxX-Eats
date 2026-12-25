# The Coterie House (Next.js)

One app: the customer website at `/`, the staff screens at `/admin` and the API at `/api`.

```
npm install
npm run dev      # http://localhost:5173 while working on it
npm run build    # then `npm start` for the live site
```

Settings go in `.env.local`; `.env.example` lists them. The database is Supabase, see `../docs/SUPABASE_SETUP.md`.

How to put it online, on Vercel or on a server, is in `../docs/DEPLOYMENT.md`.

- `src/app` – the addresses of the site. `(site)` has the normal header and footer, `(guest)` holds
  the table QR pages and receipts, `admin` holds the staff screens.
- `src/views` – what each page shows.
- `src/admin` – everything used only by the staff screens. The newer ones are in `admin/erp`.
- `src/server` – orders, payments, bookings, menu and database. `pages/api/[...path].js` passes every `/api` request to
  `server/app.js`. The business rules are in `server/erp`.
- `src/config/restaurant.js` – phone, address, opening hours, social links and the numbers on the home page.
- `src/content` – blog, questions, reviews, gallery and policy texts. See `../docs/WEBSITE_CONTENT.md`.
