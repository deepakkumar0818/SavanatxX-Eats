import { messages } from "../db/tables.js";

const MAX_PER_WINDOW = 10;
const WINDOW_MS = 10 * 60 * 1000;
const recent = new Map();

/** Slow down anyone sending messages in bulk. */
function tooMany(ip) {
    const now = Date.now();
    for (const [key, entry] of recent) if (entry.resetAt < now) recent.delete(key);
    const entry = recent.get(ip) || { count: 0, resetAt: now + WINDOW_MS };
    entry.count += 1;
    recent.set(ip, entry);
    return entry.count > MAX_PER_WINDOW;
}

const text = (value, max) => String(value ?? "").trim().slice(0, max);

export const addMessage = async (req, res) => {
    try {
        const type = req.body.type === "event" ? "event" : "contact";
        const data = {
            type,
            name: text(req.body.name, 100),
            phone: text(req.body.phone, 30),
            email: text(req.body.email, 150),
            subject: text(req.body.subject, 100),
            message: text(req.body.message, 2000)
        };
        const fail = (message) => res.json({ success: false, message });

        if (!data.name) return fail("Please enter your name.");
        if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) return fail("Please check the email address.");
        if (data.phone && data.phone.replace(/\D/g, "").length < 10) return fail("Please check the phone number.");
        if (!data.email && !data.phone) return fail("Please give a phone number or email so we can reply.");

        if (type === "event") {
            data.eventDate = text(req.body.eventDate, 10);
            data.guests = Number(req.body.guests);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(data.eventDate) || Number.isNaN(Date.parse(data.eventDate))) {
                return fail("Please choose a date.");
            }
            if (!Number.isInteger(data.guests) || data.guests < 1 || data.guests > 1000) {
                return fail("Please check the number of guests.");
            }
        } else if (!data.message) {
            return fail("Please write a message.");
        }

        if (tooMany(req.ip)) return fail("Too many messages. Please call us instead.");
        await messages.create(data);
        res.json({ success: true });
    } catch (error) {
        console.error("Saving message:", error);
        res.status(500).json({ success: false, message: "Could not send. Please try again." });
    }
};

export const listMessages = async (_req, res) => {
    try {
        const latest = await messages.find({}, { orderBy: "created_at desc", limit: 200 });
        res.json({ success: true, messages: latest });
    } catch (error) {
        console.error("Loading messages:", error);
        res.status(500).json({ success: false, message: "Could not load messages." });
    }
};

export const countNewMessages = async (_req, res) => {
    try {
        res.json({ success: true, count: await messages.count({ status: "new" }) });
    } catch {
        res.status(500).json({ success: false });
    }
};

export const setMessageStatus = async (req, res) => {
    try {
        const status = req.body.status === "done" ? "done" : "new";
        const message = await messages.updateById(req.body.id, { status });
        res.json({ success: Boolean(message), message: message ? "" : "Message not found" });
    } catch {
        res.json({ success: false, message: "Could not update the message." });
    }
};
