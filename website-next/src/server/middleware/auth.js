import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config/jwtSecret.js";

function normalizeTokenHeader(raw) {
    if (raw == null) return "";
    let v = Array.isArray(raw) ? raw[0] : raw;
    if (typeof v !== "string") return "";
    v = v.trim();
    if (v.startsWith("Bearer ")) v = v.slice(7).trim();
    return v;
}

const authMiddleware = async (req, res, next) => {
    const token = normalizeTokenHeader(req.headers.token);

    // Check if token exists
    if (!token) {
        console.log("No token provided");
        return res.json({ success: false, message: "Not authorized. Please log in again." });
    }

    let jwtSecret;
    try {
        jwtSecret = getJwtSecret();
    } catch (e) {
        console.error(e.message);
        return res.json({ success: false, message: "Server configuration error" });
    }

    try {
        // Verify the token (must use same secret as jwt.sign in userController)
        const token_decode = jwt.verify(token, jwtSecret);

        // Check if token has valid id
        if (!token_decode._id && !token_decode.id) {
            console.log("Token missing user ID");
            return res.json({ success: false, message: "Invalid token. Please log in again." });
        }

        const userId = String(token_decode._id || token_decode.id || "");
        if (!userId) {
            return res.json({ success: false, message: "Invalid token. Please log in again." });
        }
        req.userId = userId;
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            req.body = {};
        }
        req.body.userId = userId;
        next();

    } catch (error) {
        if (error.name === "JsonWebTokenError" && error.message === "invalid signature") {
            console.warn(
                "Auth: invalid JWT signature (stale token or JWT_SECRET changed — sign out and sign in again)"
            );
        } else {
            console.log("Auth error:", error.name, error.message);
        }
        if (error.name === 'TokenExpiredError') {
            return res.json({ success: false, message: "Session expired. Please log in again." });
        } else if (error.name === 'JsonWebTokenError') {
            return res.json({ success: false, message: "Invalid token. Please log in again." });
        }
        return res.json({ success: false, message: "Authentication failed. Please log in again." });
    }
};

/** Knows who is signed in, but lets visitors through as well. */
export const optionalAuth = (req, _res, next) => {
    try {
        const { _id, id } = jwt.verify(normalizeTokenHeader(req.headers.token), getJwtSecret());
        req.userId = String(_id || id || "");
    } catch {
        req.userId = "";
    }
    next();
};

export default authMiddleware;
