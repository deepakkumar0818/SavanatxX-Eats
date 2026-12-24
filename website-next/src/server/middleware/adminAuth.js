import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config/jwtSecret.js";

/** Only signed-in staff may continue. */
const adminAuth = (req, res, next) => {
    try {
        const payload = jwt.verify(String(req.headers.token || ""), getJwtSecret());
        if (payload.role === "admin") return next();
    } catch {
        /* handled below */
    }
    res.status(401).json({ success: false, message: "Please sign in to the admin panel." });
};

export default adminAuth;
