import crypto from "crypto";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config/jwtSecret.js";

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();

const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

export const adminLogin = (req, res) => {
    const expected = process.env.ADMIN_PASSWORD?.trim();
    if (!expected || expected.length < 8) {
        return res.json({
            success: false,
            message: "Set ADMIN_PASSWORD (8 or more characters) in website-next/.env.local, or in the settings of your hosting service, and restart the website."
        });
    }

    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.resetAt < now) attempts.delete(ip);
    const entry = attempts.get(req.ip) || { count: 0, resetAt: now + WINDOW_MS };
    if (entry.count >= MAX_ATTEMPTS) {
        return res.json({ success: false, message: "Too many attempts. Try again in 15 minutes." });
    }

    if (!crypto.timingSafeEqual(sha256(String(req.body.password || "")), sha256(expected))) {
        entry.count += 1;
        attempts.set(req.ip, entry);
        return res.json({ success: false, message: "Wrong password" });
    }

    attempts.delete(req.ip);
    // Long-lived so the kitchen tablet stays signed in
    res.json({ success: true, token: jwt.sign({ role: "admin" }, getJwtSecret(), { expiresIn: "30d" }) });
};
