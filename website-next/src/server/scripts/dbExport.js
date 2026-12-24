/**
 * Export the current + tables to JSON so you can edit and re-import.
 *
 *   npm run db:export
 *
 * Writes: website-next/src/server/data/menu.json, website-next/src/server/data/tables.json
 */
import "../config/loadEnv.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { closeDB } from "../config/db.js";
import { diningTables, foods } from "../db/tables.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "..", "data");

async function run() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const menu = await foods.find({}, { orderBy: "created_at, id" });
  const tables = await diningTables.find({}, { orderBy: "created_at, id" });

  fs.writeFileSync(
    path.join(dataDir, "menu.json"),
    JSON.stringify(menu, null, 2),
    "utf8"
  );
  fs.writeFileSync(
    path.join(dataDir, "tables.json"),
    JSON.stringify(tables, null, 2),
    "utf8"
  );

  await closeDB();
  console.log(
    `Exported ${menu.length} food row(s) → data/menu.json\n` +
      `Exported ${tables.length} table row(s) → data/tables.json`
  );
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
