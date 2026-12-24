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

async function send(to, payload, label) {
    const phone = normalizePhone(to);
    if (!phone) return false;
    if (!isConfigured()) {
        console.log(`WhatsApp not configured - skipped "${label}"`);
        return false;
    }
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
        if (!response.ok) {
            console.error(`WhatsApp "${label}" failed:`, response.status, await response.text());
        }
        return response.ok;
    } catch (error) {
        console.error(`WhatsApp "${label}" failed:`, error.message);
        return false;
    }
}

// Template values may not be empty or contain line breaks
const templateValue = (value) => String(value ?? "").replace(/\s+/g, " ").trim() || "-";

const sendTemplate = (to, name, values = []) =>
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
    }, name);

export const sendText = (to, body) => send(to, { type: "text", text: { body } }, "reply");

export const notify = {
    orderReceived: (to, table, minutes) => sendTemplate(to, "order_received", [table, minutes]),
    tableNeedsHelp: (table) => sendTemplate(process.env.STAFF_PHONE, "table_needs_help", [table]),
    receipt: (to, amount, table, url) => sendTemplate(to, "payment_receipt", [amount, table, url]),
    askRating: (to) => sendTemplate(to, "meal_rating"),
    lowRating: (table, rating, comment) =>
        sendTemplate(process.env.OWNER_PHONE, "low_rating_alert", [table, rating, comment]),
    dailyReport: (orders, total) =>
        sendTemplate(process.env.OWNER_PHONE, "daily_report", [orders, total])
};
