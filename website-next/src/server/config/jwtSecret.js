/**
 * Single normalized secret for jwt.sign / jwt.verify.
 * Trims whitespace so .env formatting cannot cause invalid signature mismatches.
 */
export function getJwtSecret() {
  const raw = process.env.JWT_SECRET;
  const secret =
    typeof raw === "string" ? raw.trim() : raw != null ? String(raw).trim() : "";

  if (!secret) {
    throw new Error(
      "JWT_SECRET is missing or empty in website-next/.env.local — add JWT_SECRET=your_secret_string (no spaces around =)"
    );
  }

  return secret;
}
