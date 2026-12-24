/**
 * Load YOUR menu and tables from JSON into the Supabase database (no generated dummy data).
 *
 *   Edit:     website-next/src/server/data/menu.json
 *   Optional: website-next/src/server/data/tables.json
 *
 *   npm run db:import              — add dishes and tables that are not there yet
 *   npm run db:import -- --replace — clear foods + tables, then import both files
 */
import "../config/loadEnv.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { closeDB, withTransaction } from "../config/db.js";
import { diningTables, foods } from "../db/tables.js";
import { cleanCategory } from "../../utils/category.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "..", "data");

const replace = process.argv.includes("--replace");

function readJson(file) {
  const p = path.join(dataDir, file);
  if (!fs.existsSync(p)) return null;
  const raw = fs.readFileSync(p, "utf8").trim();
  if (!raw) return null;
  return JSON.parse(raw);
}

// Keeping the id means running the import twice adds nothing twice
const keepId = (row) => (/^[a-f\d]{24}$/i.test(row._id) ? { _id: row._id } : {});

function normalizeFood(row, i) {
  const missing = ["name", "description", "price", "image", "category"].filter(
    (k) => row[k] == null || row[k] === ""
  );
  if (missing.length) {
    throw new Error(`menu.json row ${i + 1}: missing ${missing.join(", ")}`);
  }
  return {
    ...keepId(row),
    name: String(row.name),
    description: String(row.description),
    price: Number(row.price),
    image: String(row.image),
    category: cleanCategory(row.category),
    status: row.status || "available",
    rating: row.rating != null ? Number(row.rating) : 4.2,
    reviews: row.reviews != null ? Number(row.reviews) : 0,
    deliveryTime: row.deliveryTime || "25-30 min",
    isVeg: row.isVeg !== false,
    isBestseller: Boolean(row.isBestseller),
    markedNew: Boolean(row.markedNew),
    offer: row.offer != null ? String(row.offer) : "",
    spice: row.spice || "",
    allergens: Array.isArray(row.allergens) ? row.allergens.map(String) : [],
    prepMins: row.prepMins != null ? Number(row.prepMins) : 15,
    stock: row.stock != null ? Number(row.stock) : null,
  };
}

function normalizeTable(row, i) {
  if (row.tableNumber == null || row.capacity == null) {
    throw new Error(`tables.json row ${i + 1}: need tableNumber and capacity`);
  }
  return {
    ...keepId(row),
    tableNumber: String(row.tableNumber),
    tableName: row.tableName != null ? String(row.tableName) : "",
    capacity: Number(row.capacity),
    location: row.location || "indoor",
    status: row.status || "available",
    features: Array.isArray(row.features) ? row.features : [],
    minBookingHours: row.minBookingHours != null ? Number(row.minBookingHours) : 1,
    pricePerHour: row.pricePerHour != null ? Number(row.pricePerHour) : 0,
    image: row.image != null ? String(row.image) : "",
    description: row.description != null ? String(row.description) : "",
    isActive: row.isActive !== false,
  };
}

async function run() {
  const menuRaw = readJson("menu.json");
  const tablesRaw = readJson("tables.json");

  if (!menuRaw && !tablesRaw) {
    console.error(
      "Nothing to import. Create website-next/src/server/data/menu.json (and optionally tables.json).\n" +
        "Copy menu.example.json → menu.json and fill with your real dishes.\n" +
        "Or run: npm run db:export (if the database already has data)."
    );
    process.exit(1);
  }

  if (menuRaw != null && !Array.isArray(menuRaw)) {
    console.error("menu.json must be a JSON array.");
    process.exit(1);
  }
  if (tablesRaw != null && !Array.isArray(tablesRaw)) {
    console.error("tables.json must be a JSON array.");
    process.exit(1);
  }

  if (replace) {
    await foods.remove({});
    await diningTables.remove({});
    console.log("Cleared dishes and tables (--replace).");
  }

  let foodN = 0;
  let tableN = 0;

  if (menuRaw && menuRaw.length > 0) {
    for (const row of menuRaw.map(normalizeFood)) {
      if (await foods.create(row, { skipDuplicate: true })) foodN++;
    }
    console.log(`Imported ${foodN} food item(s) from data/menu.json, ${menuRaw.length - foodN} already there`);
  } else if (menuRaw) {
    console.log("menu.json is empty — skipped food import.");
  }

  if (tablesRaw && tablesRaw.length > 0) {
    for (const row of tablesRaw.map(normalizeTable)) {
      if (await diningTables.create(row, { skipDuplicate: true })) tableN++;
    }
    console.log(`Imported ${tableN} table(s) from data/tables.json, ${tablesRaw.length - tableN} already there`);
  } else if (tablesRaw) {
    console.log("tables.json is empty — skipped tables import.");
  }

  if (!menuRaw?.length && !tablesRaw?.length) {
    console.log(
      "Nothing was imported. Add rows to data/menu.json (copy from menu.example.json), then run again."
    );
  } else {
    console.log("Done.");
  }
}

// All or nothing: a mistake in the files leaves the database as it was
withTransaction(run)
  .catch((e) => {
    console.error(e.message || e);
    process.exitCode = 1;
  })
  .finally(closeDB);
