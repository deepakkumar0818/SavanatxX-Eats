import crypto from "crypto";

/**
 * The key that signs every login.
 * Without JWT_SECRET it is worked out from DATABASE_URL, which is just as private and stays the same across
 * restarts, so a missing setting never blocks logins. Changing either one signs everybody out.
 */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("Set JWT_SECRET or DATABASE_URL in the website's settings.");
  return crypto.createHmac("sha256", databaseUrl).update("coterie login key").digest("hex");
}
