import "./loadEnv.js";
import { AsyncLocalStorage } from "async_hooks";
import pg from "pg";
import supabaseCa from "../db/supabaseCa.js";

// Money and counts arrive as numbers instead of text
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const currentTransaction = new AsyncLocalStorage();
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
  return (currentTransaction.getStore() ?? getPool()).query(sql, params);
}

/** Everything `work` does is saved together, or not at all if it throws. */
export async function withTransaction(work) {
  if (currentTransaction.getStore()) return work();
  const client = await getPool().connect();
  let broken;
  try {
    await client.query("begin");
    const result = await currentTransaction.run(client, work);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch((e) => { broken = e; });
    throw error;
  } finally {
    client.release(broken);
  }
}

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
