/**
 * Prepares the Supabase database. Run once:  npm run db:setup
 *
 * 1. Makes a random password for the website's own database login and saves it in website-next/.env.local (DATABASE_URL).
 * 2. Writes website-next/src/server/db/setup.generated.sql, to paste into the Supabase SQL Editor.
 *
 * The SQL file holds only a scrambled (SCRAM) form of the password, not the password itself.
 * Nothing is sent to Supabase from here.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { readMigrations } from "./migrations.js";

const LOGIN = "coterie_app";
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "gdxdqnsesmrbdqfazisx";
const POOLER = process.env.SUPABASE_POOLER || "aws-1-eu-west-1.pooler.supabase.com:5432";

const envFile = path.resolve(".env.local");
const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
if (/^DATABASE_URL=./m.test(env)) {
  console.error("website-next/.env.local already has a DATABASE_URL, so nothing was changed.");
  process.exit(1);
}

/** The form in which Postgres itself stores passwords. */
function scram(password) {
  const salt = crypto.randomBytes(16);
  const iterations = 4096;
  const salted = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const hmac = (text) => crypto.createHmac("sha256", salted).update(text).digest();
  const storedKey = crypto.createHash("sha256").update(hmac("Client Key")).digest("base64");
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey}:${hmac("Server Key").toString("base64")}`;
}

const password = crypto.randomBytes(24).toString("base64url");
const schema = fs.readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
const login = `
-- The website's own login. It can only read and write data inside "coterie".
create role ${LOGIN} login password '${scram(password)}';
grant usage on schema coterie to ${LOGIN};
grant select, insert, update, delete on all tables in schema coterie to ${LOGIN};
grant execute on function coterie.new_id() to ${LOGIN};
`;
// Supabase can turn row level security on by itself, which blocks every login without a rule. So it is always on,
// with one rule per table that lets in only the website's own login.
const rules = [...schema.matchAll(/^create table (coterie\.\w+)/gm)].map(([, table]) => `
alter table ${table} enable row level security;
create policy website on ${table} to ${LOGIN} using (true) with check (true);`).join("");
const upgrades = readMigrations().map(({ name, sql }) => `\n-- ${name}\n${sql}`).join("");
const output = new URL("../db/setup.generated.sql", import.meta.url);
fs.writeFileSync(process.env.SETUP_SQL_OUT || output, `begin;\n\n${schema}${login}${rules}\n${upgrades}\n\ncommit;\n`);
fs.writeFileSync(
  envFile,
  `${env}${env && !env.endsWith("\n") ? "\n" : ""}\n# Supabase database (made by npm run db:setup)\n` +
    `DATABASE_URL=postgresql://${LOGIN}.${PROJECT_REF}:${password}@${POOLER}/postgres\n`
);

console.log(`Saved DATABASE_URL in website-next/.env.local.

Now:
  1. Open https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new
  2. Paste everything from website-next/src/server/db/setup.generated.sql and press Run.
  3. Come back and run: npm run db:import`);
