# The Coterie House

Restaurant website with online ordering, table booking and QR table ordering, and the staff screens to run the restaurant: orders and bills, kitchen, tables, stock, purchase, customers, staff, expenses and reports.

Everything is one Next.js app in [website-next](website-next/README.md):

```
cd website-next
npm install
npm run dev
```

The app for customers and staff (Android and iOS) is in [mobile-app](mobile-app/README.md). It uses the same server and the same data, and it reads texts, settings and icons from `website-next/src`.

Documents: [architecture](docs/PROJECT_ARCHITECTURE.md), [modules](docs/MODULE_DOCUMENTATION.md), [database](docs/DATABASE_SCHEMA.md), [API](docs/API_DOCUMENTATION.md), [deployment](docs/DEPLOYMENT.md), [progress](docs/IMPLEMENTATION_PROGRESS.md).

Setup guides: [database](docs/SUPABASE_SETUP.md), [QR ordering and payments](docs/QR_ORDERING_SETUP.md), [website content](docs/WEBSITE_CONTENT.md), [staff app on phones and tablets](docs/STAFF_APP.md).
