import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { query } from "../config/db.js";
import { getJwtSecret } from "../config/jwtSecret.js";
import { ownerHasLogin } from "../erp/staff.ts";

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();

const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

const NOBODY = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);

/** Own login of a staff member, or the shared password until the first owner has one. */
async function check({ username, password }) {
    const name = String(username ?? "").trim().toLowerCase();
    if (name) {
        const { rows: [person] } = await query(
            "select id, password, session_version from coterie.employees where username = $1 and status <> 'left' and role_id is not null", [name]
        );
        // Takes the same time whether the name exists or not
        const right = await bcrypt.compare(String(password ?? ""), person?.password || NOBODY);
        if (!person?.password || !right) return { message: "Wrong user name or password" };
        await query("update coterie.employees set last_login_at = clock_timestamp() where id = $1", [person.id]);
        return { claims: { role: "staff", sid: person.id, v: person.session_version } };
    }
    if (await ownerHasLogin()) return { message: "Please sign in with your own user name." };
    const expected = process.env.ADMIN_PASSWORD?.trim();
    if (!expected || expected.length < 8) {
        return {
            message: "Set ADMIN_PASSWORD (8 or more characters) in website-next/.env.local, or in the settings of your hosting service, and restart the website."
        };
    }
    if (!crypto.timingSafeEqual(sha256(String(password || "")), sha256(expected))) return { message: "Wrong password" };
    return { claims: { role: "admin" } };
}

export const adminLogin = async (req, res) => {
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.resetAt < now) attempts.delete(ip);
    const entry = attempts.get(req.ip) || { count: 0, resetAt: now + WINDOW_MS };
    if (entry.count >= MAX_ATTEMPTS) {
        return res.json({ success: false, message: "Too many attempts. Try again in 15 minutes." });
    }
    try {
        const { claims, message } = await check(req.body);
        if (!claims) {
            entry.count += 1;
            attempts.set(req.ip, entry);
            return res.json({ success: false, message });
        }
        attempts.delete(req.ip);
        // Long-lived so the kitchen tablet stays signed in
        res.json({ success: true, token: jwt.sign(claims, getJwtSecret(), { expiresIn: "30d" }) });
    } catch (error) {
        console.error("Staff login:", error);
        res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
    }
};
