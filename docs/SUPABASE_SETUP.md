# Supabase database: setup

The website keeps its data in Supabase, in a separate area (schema) called `coterie`. Other tables
in the same project are not read or changed: the website uses its own login, `coterie_app`, which can
only reach `coterie`.

## First time

Run these in the `website-next` folder.

1. `npm install`
2. `npm run db:setup`
   Makes the login's password, saves it in `website-next/.env.local` as `DATABASE_URL`, and writes
   `website-next/src/server/db/setup.generated.sql`. Nothing is sent to Supabase yet.
3. Open the project in Supabase, then **SQL Editor**. Paste everything from `setup.generated.sql`
   and press **Run**. It only creates new things, and stops if `coterie` already exists.
4. `npm run db:import`
   Adds the dishes and tables from `website-next/src/server/data/menu.json` and `tables.json`. Running it again
   does not add them twice.
5. Check that `ADMIN_PASSWORD` is set in `website-next/.env.local`, then `npm run dev`.
   It should say **Supabase database connected**.

To see the data in Supabase, open **Table Editor** and change the schema from `public` to `coterie`.

## Good to know

- A database that is already in use is upgraded differently: see [DEPLOYMENT.md](DEPLOYMENT.md).
- Do not add `coterie` to **Exposed schemas** in the Supabase API settings. Only the website's server should
  reach this data.
- `npm run db:export` saves the current dishes and tables back to the two JSON files.
- `npm run db:import -- --replace` and `npm run seed:admin:force` delete existing restaurant data
  first. Do not use them on the live restaurant.
- Customers of the old MongoDB database need to register again.
- To move to another Supabase project, remove `DATABASE_URL` from `website-next/.env.local`, set
  `SUPABASE_PROJECT_REF` and `SUPABASE_POOLER` (the session pooler's `host:5432`) in the terminal,
  and start again from step 2.
