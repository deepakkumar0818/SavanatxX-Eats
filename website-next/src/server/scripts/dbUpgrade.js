/**
 * Prepares the ERP upgrade for a database that is already in use:  npm run db:upgrade
 *
 * Writes two files to paste into the Supabase SQL Editor. Nothing is sent to Supabase from here.
 *   upgrade.generated.sql    adds the ERP tables and columns. It stops without changing anything when it already ran.
 *   downgrade.generated.sql  takes them away again. Everything entered in the new modules is lost then.
 */
import fs from "fs";
import { readMigrations } from "./migrations.js";

const db = new URL("../db/", import.meta.url);
const write = (file, rollback) => {
  const parts = readMigrations({ rollback, from: rollback ? "002" : "" }).map(({ name, sql }) => `-- ${name}\n${sql}`);
  fs.writeFileSync(new URL(file, db), `begin;\n\n${parts.join("\n")}\ncommit;\n`);
};
write("upgrade.generated.sql", false);
write("downgrade.generated.sql", true);
console.log(`Take a backup first (npm run db:export). Then paste
  website-next/src/server/db/upgrade.generated.sql
into the Supabase SQL Editor and press Run.`);
