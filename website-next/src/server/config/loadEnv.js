import dotenv from "dotenv";

// Next.js loads .env.local itself. This is for the npm run db:... scripts, which run without it,
// and it keeps values containing a $ as they are written. Import it before modules that read process.env.
dotenv.config({ path: ".env.local", override: true, quiet: true });
