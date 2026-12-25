import "./loadEnv.js";
import { AsyncLocalStorage } from "async_hooks";
import pg from "pg";
import supabaseCa from "../db/supabaseCa.js";

// Money and counts arrive as numbers instead of text
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
// Plain days stay "2027-01-31" instead of turning into a moment in some time zone
pg.types.setTypeParser(pg.types.builtins.DATE, String);

const currentTransaction = new AsyncLocalStorage();
/** The signed-in staff member of this request: { branch, staff, perms }. The database checks its rules against it. */
export const staffContext = new AsyncLocalStorage();
// Next.js loads this file once for pages and once for /api, so the connections are shared here
const shared = globalThis;

function getPool() {
  if (shared.coteriePool) return shared.coteriePool;
  let connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing. On this computer run: npm run db:setup. On a hosting service, add it to its settings.");
  }
  // Vercel runs many short-lived copies of the website. Port 6543 of Supabase shares its connections between them.
  if (process.env.VERCEL) connectionString = connectionString.replace(/(\.pooler\.supabase\.com):5432/, "$1:6543");
  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
  const pool = new pg.Pool({
    connectionString,
    max: process.env.VERCEL ? 3 : 8,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
    ssl: isLocal ? false : { ca: supabaseCa },
  });
  // Without this, a dropped idle connection would stop the whole website
  pool.on("error", (error) => console.error("Database connection lost:", error.message));
  shared.coteriePool = pool;
  return pool;
}

/** Run one SQL statement. Inside withTransaction it automatically joins that transaction. */
export async function query(sql, params = []) {
  const transaction = currentTransaction.getStore();
  if (transaction) return transaction.client.query(sql, params);
  // The database only knows who is asking inside a transaction
  if (staffContext.getStore()) return withTransaction(() => query(sql, params));
  return getPool().query(sql, params);
}

const setAll = (values) =>
  `select ${Object.entries(values).map(([key, value]) => `set_config('coterie.${key}', ${pg.escapeLiteral(value ?? "")}, true)`).join(", ")}`;

/** Everything `work` does is saved together, or not at all if it throws. */
export async function withTransaction(work) {
  if (currentTransaction.getStore()) return work();
  const client = await getPool().connect();
  const afterCommit = [];
  let committed = false;
  let broken;
  try {
    const staff = staffContext.getStore();
    await client.query(staff ? `begin; ${setAll(staff)}` : "begin");
    const result = await currentTransaction.run({ client, afterCommit }, work);
    await client.query("commit");
    committed = true;
    return result;
  } catch (error) {
    await client.query("rollback").catch((e) => { broken = e; });
    throw error;
  } finally {
    client.release(broken);
    if (committed) for (const job of afterCommit) Promise.resolve().then(job).catch((e) => console.error("After saving:", e.message));
  }
}

/** Messages and the like: only once everything is really saved. */
export function whenSaved(job) {
  const transaction = currentTransaction.getStore();
  if (transaction) transaction.afterCommit.push(job);
  else Promise.resolve().then(job).catch((e) => console.error("After saving:", e.message));
}

/**
 * For what follows by itself from an allowed action, such as ingredients used up when a cook starts a dish.
 * The branch still applies. Call it inside withTransaction.
 */
export async function asSystem(work) {
  const staff = staffContext.getStore();
  if (!staff || staff.perms === "*") return work();
  await query(setAll({ perms: "*" }));
  const result = await staffContext.run({ ...staff, perms: "*" }, work);
  await query(setAll({ perms: staff.perms }));
  return result;
}

/** Guests of a branch: the database then gives everything they add to that branch. Not needed for the first one. */
export const forBranch = (branch, work) =>
  !branch || branch === "main" ? work() : staffContext.run({ branch, staff: "", perms: "*" }, work);

export const isDuplicate = (error) => error?.code === "23505";

export const connectDB = async () => {
  try {
    await query("select 1 from coterie.foods limit 1");
    console.log("Supabase database connected");
  } catch (error) {
    console.error("Supabase database connection error:", error.message);
  }
};

export const closeDB = async () => {
  await shared.coteriePool?.end();
  shared.coteriePool = undefined;
};
