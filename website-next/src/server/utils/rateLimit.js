/**
 * Slows down anyone who tries something again and again.
 * The counts live in memory, so on Vercel every copy of the server keeps its own.
 */
export function createLimiter(max, windowMs) {
    const recent = new Map();
    return (key) => {
        const now = Date.now();
        for (const [k, entry] of recent) if (entry.resetAt < now) recent.delete(k);
        const entry = recent.get(key) || { count: 0, resetAt: now + windowMs };
        entry.count += 1;
        recent.set(key, entry);
        return entry.count > max;
    };
}

/** The same for a public address. Guests on the restaurant's Wi-Fi share one address, so leave room for a full house. */
export function limit(max, minutes) {
    const tooMany = createLimiter(max, minutes * 60 * 1000);
    return (req, res, next) =>
        tooMany(req.ip) ? res.json({ success: false, message: "Too many tries. Please wait a few minutes." }) : next();
}
