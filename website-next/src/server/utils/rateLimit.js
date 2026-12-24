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
