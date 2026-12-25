import { query } from "../config/db.js";
import { getSettings } from "../erp/settings.ts";

/**
 * WhatsApp Cloud API messages.
 *
 * A guest who typed a number on the menu page has not messaged the restaurant first, so
 * WhatsApp only delivers messages to them as Meta-approved templates. The names and
 * wording to register are listed in docs/QR_ORDERING_SETUP.md. Replies to a guest who
 * just wrote to us (within 24 hours) can be plain text.
 */
const GRAPH_URL = "https://graph.facebook.com/v21.0";

/** Digits with country code; 10-digit numbers are treated as Indian. "" when invalid. */
export function normalizePhone(raw) {
    let digits = String(raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (digits.length === 10) digits = `91${digits}`;
    return digits.length >= 11 && digits.length <= 15 ? digits : "";
}

const isConfigured = () => Boolean(process.env.WA_PHONE_ID && process.env.WA_TOKEN);

const RETRY_MINUTES = [2, 15, 60];

/** Hands one message to WhatsApp. Returns { ok, waId, error, final } - final errors are not worth trying again. */
async function deliver(phone, payload) {
    try {
        const response = await fetch(`${GRAPH_URL}/${process.env.WA_PHONE_ID}/messages`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${process.env.WA_TOKEN}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ messaging_product: "whatsapp", to: phone, ...payload }),
            signal: AbortSignal.timeout(10000)
        });
        const answer = await response.json().catch(() => ({}));
        if (response.ok) return { ok: true, waId: answer.messages?.[0]?.id ?? null };
        const { status } = response;
        return { ok: false, error: `${status} ${answer.error?.message ?? ""}`.trim().slice(0, 300), final: status >= 400 && status < 500 && status !== 429 };
    } catch (error) {
        return { ok: false, error: String(error.message).slice(0, 300), final: false };
    }
}

async function saveResult(id, attempts, { ok, waId = null, error = "", final }) {
    const wait = !ok && !final ? RETRY_MINUTES[attempts - 1] : undefined;
    await query(
        `update coterie.message_logs set status = $2, wa_id = $3, error = $4, attempts = $5, updated_at = clock_timestamp(),
            retry_at = case when $6::int is null then null else clock_timestamp() + make_interval(mins => $6::int) end where id = $1`,
        [id, ok ? "sent" : "failed", waId, error, attempts, wait ?? null]
    );
}

/** Sends a message and keeps a record of it, also when it could not be sent. */
export async function send(to, payload, label, campaignId = null) {
    const phone = normalizePhone(to);
    if (!phone) return false;
    try {
        const { rows: [log] } = await query(
            `insert into coterie.message_logs (phone, kind, payload, campaign_id, status) values ($1, $2, $3, $4, $5) on conflict do nothing returning id`,
            [phone, label, JSON.stringify(payload), campaignId, isConfigured() ? "queued" : "skipped"]
        );
        if (!log) return false; // this campaign already reached this number
        if (!isConfigured()) {
            console.log(`WhatsApp not configured - skipped "${label}"`);
            return false;
        }
        const result = await deliver(phone, payload);
        await saveResult(log.id, 1, result);
        if (!result.ok) console.error(`WhatsApp "${label}" failed:`, result.error);
        return result.ok;
    } catch (error) {
        console.error(`WhatsApp "${label}" failed:`, error.message);
        return false;
    }
}

/** Tries messages again that failed for a passing reason. */
export async function retryMessages(limit = 20) {
    if (!isConfigured()) return;
    const { rows } = await query(
        `update coterie.message_logs set retry_at = null where id in (
            select id from coterie.message_logs where retry_at <= clock_timestamp() order by retry_at limit $1 for update skip locked)
         returning id, phone, payload, attempts`, [limit]
    );
    for (const { id, phone, payload, attempts } of rows) await saveResult(id, attempts + 1, await deliver(phone, payload));
}

/** WhatsApp reports later whether a message arrived and was read. */
export const recordDelivery = ({ id, status, errors }) =>
    ["delivered", "read", "failed"].includes(status) && query(
        `update coterie.message_logs set status = $2, error = $3, updated_at = clock_timestamp()
          where wa_id = $1 and not (status = 'read' and $2 = 'delivered')`,
        [String(id), status, String(errors?.[0]?.title ?? "").slice(0, 300)]
    );

// Template values may not be empty or contain line breaks
const templateValue = (value) => String(value ?? "").replace(/\s+/g, " ").trim() || "-";

const wants = async (key) => (await getSettings("main")).messages[key];

export const sendTemplate = (to, name, values = [], campaignId = null) =>
    send(to, {
        type: "template",
        template: {
            name,
            language: { code: process.env.WA_TEMPLATE_LANG || "en" },
            ...(values.length && {
                components: [{
                    type: "body",
                    parameters: values.map((value) => ({ type: "text", text: templateValue(value) }))
                }]
            })
        }
    }, name, campaignId);

export const sendText = (to, body) => send(to, { type: "text", text: { body } }, "reply");

export const notify = {
    orderReceived: (to, table, minutes) => sendTemplate(to, "order_received", [table, minutes]),
    tableNeedsHelp: (table) => sendTemplate(process.env.STAFF_PHONE, "table_needs_help", [table]),
    receipt: (to, amount, table, url) => sendTemplate(to, "payment_receipt", [amount, table, url]),
    askRating: (to) => sendTemplate(to, "meal_rating"),
    lowRating: (table, rating, comment) =>
        sendTemplate(process.env.OWNER_PHONE, "low_rating_alert", [table, rating, comment]),
    orderAccepted: async (to, number) => (await wants("orderAccepted")) && sendTemplate(to, "order_accepted", [number]),
    orderReady: async (to, number) => (await wants("orderReady")) && sendTemplate(to, "order_ready", [number]),
    bookingConfirmed: async (to, name, day, time) =>
        (await wants("bookingConfirmed")) && sendTemplate(to, "booking_confirmed", [name, day, time]),
    bookingReminder: async (to, name, day, time) =>
        (await wants("bookingReminder")) && sendTemplate(to, "booking_reminder", [name, day, time]),
    paymentDue: (to, amount, what) => sendTemplate(to, "payment_reminder", [amount, what]),
    lowStock: async (items) => (await wants("lowStock")) && sendTemplate(process.env.STAFF_PHONE, "low_stock_alert", [items]),
    dailyReport: (orders, total) =>
        sendTemplate(process.env.OWNER_PHONE, "daily_report", [orders, total])
};
