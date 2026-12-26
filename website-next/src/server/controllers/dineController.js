import crypto from "crypto";
import { forBranch, query } from "../config/db.js";
import { gte, not, oneOf } from "../db/defineTable.js";
import { tellStaff } from "../erp/push.ts";
import { dineBills, dineOrders, diningTables, foods, waiterCalls } from "../db/tables.js";
import {
    findTable, getBillSummaries, getBillSummary, googleLinkFor, placeDineOrder, randomToken,
    rateBill, setOrderStatus, settleInCash, settleOnlinePayment, startPayment
} from "../services/dineIn.js";
import { settleAnyPayment } from "../services/payments.js";
import { getTodaySales } from "../services/scheduler.js";
import { notify, recordDelivery, sendText } from "../services/whatsapp.js";
import { startOfLocalDay } from "../utils/time.js";
import { UserError } from "../utils/UserError.js";

/** Wrap a handler: guests see friendly messages, never internal errors. */
const handle = (fn) => async (req, res) => {
    try {
        res.json({ success: true, ...(await fn(req)) });
    } catch (error) {
        if (error instanceof UserError) return res.json({ success: false, message: error.message });
        console.error(`${req.method} ${req.path}:`, error);
        res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
    }
};

const publicOrder = ({ _id, items, note, total, status, readyInMinutes, createdAt }) =>
    ({ _id, items, note, total, status, readyInMinutes, createdAt });

const menuDish = ({
    _id, name, description, price, image, category, isVeg, spice, allergens, prepMins, stock, options
}) => ({ _id, name, description, price, image, category, isVeg, spice, allergens, prepMins, stock, options });

const publicMoney = ({ subtotal, discount, couponCode, serviceCharge, deliveryCharge, tax, taxLines, pricesIncludeTax, roundOff, total }) =>
    ({ subtotal, discount, couponCode, serviceCharge, deliveryCharge, tax, taxLines, pricesIncludeTax, roundOff, total });

const signaturesMatch = (expected, received) => {
    const a = Buffer.from(expected);
    const b = Buffer.from(String(received || ""));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");

// ---------------------------------------------------------------- guest

export const getTableMenu = handle(async (req) => {
    const table = await findTable(req.params.token);
    const [menu, bill, call] = await Promise.all([
        foods.find({ status: "available", stock: not(0) }, { orderBy: "created_at, id" }),
        dineBills.findOne({ tableId: table.mergedInto || table._id, status: "open" }),
        waiterCalls.findOne({ tableId: table._id, status: "open" })
    ]);
    let openBill = null;
    if (bill) {
        const { orders, paid, remaining, ...money } = await getBillSummary(bill);
        openBill = { ...publicMoney(money), orders: orders.map(publicOrder), paid, remaining, receiptToken: bill.receiptToken };
    }
    return {
        table: { number: table.tableNumber, name: table.tableName },
        menu: menu.filter((dish) => !dish.branchId || dish.branchId === table.branchId).map(menuDish),
        bill: openBill,
        waiterCalled: Boolean(call)
    };
});

export const createDineOrder = handle(async (req) => ({ order: publicOrder(await placeDineOrder(req.body)) }));

export const callWaiter = handle(async (req) => {
    const table = await findTable(req.body.token);
    const wantsBill = req.body.reason === "bill";
    const call = await forBranch(table.branchId, () => waiterCalls.create(
        { tableId: table._id, tableNumber: table.tableNumber, reason: wantsBill ? "bill" : "help" },
        { skipDuplicate: true } // already called: staff know
    ));
    if (call) {
        tellStaff({
            branchId: table.branchId, to: table.waiterId ? { employeeId: table.waiterId } : { may: ["tables.service"] },
            title: `Table ${table.tableNumber} ${wantsBill ? "wants the bill" : "needs help"}`, body: "Tap to see all requests", path: "/requests"
        });
        notify.tableNeedsHelp(wantsBill ? `${table.tableNumber} (bill)` : table.tableNumber);
    }
    return {};
});

export const payBill = handle((req) => startPayment(req.body));

export const verifyBillPayment = handle(async (req) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const expected = hmac(process.env.RAZORPAY_KEY_SECRET || "", `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!process.env.RAZORPAY_KEY_SECRET || !signaturesMatch(expected, razorpay_signature)) {
        throw new UserError("Payment could not be verified. Please show this screen to our staff.");
    }
    const bill = await settleOnlinePayment(String(razorpay_order_id), String(razorpay_payment_id));
    if (!bill) throw new UserError("Payment could not be matched. Please show this screen to our staff.");
    return { receiptToken: bill.receiptToken };
});

const findReceipt = async (receiptToken) => {
    const bill = await dineBills.findOne({ receiptToken: String(receiptToken || "-") });
    if (!bill) throw new UserError("Receipt not found");
    return bill;
};

export const getReceipt = handle(async (req) => {
    const bill = await findReceipt(req.params.receiptToken);
    const { orders, payments, paid, tips, remaining, refunded, invoiceNumber, invoiceDetails, orderNumber, ...money } = await getBillSummary(bill);
    return {
        receipt: {
            tableNumber: bill.tableNumber,
            status: bill.status,
            paidAt: bill.paidAt,
            orders: orders.filter((o) => o.status !== "Cancelled").map(publicOrder),
            payments: payments.filter((p) => p.status === "paid")
                .map(({ amount, tip, method, paidAt }) => ({ amount, tip, method, paidAt })),
            ...publicMoney(money), paid, tips, remaining, refunded, orderNumber, invoiceNumber, invoiceDetails,
            rating: bill.rating,
            googleReviewUrl: bill.rating ? googleLinkFor() : ""
        }
    };
});

export const rateVisit = handle(async (req) => {
    const bill = await findReceipt(req.body.receiptToken);
    await rateBill(bill, req.body.rating, req.body.comment, { food: req.body.foodRating, service: req.body.serviceRating });
    return { googleReviewUrl: googleLinkFor() };
});

// ---------------------------------------------------------------- webhooks

/** Confirms payments even when the guest closes the page right after paying. */
export const razorpayWebhook = async (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !req.rawBody || !signaturesMatch(hmac(secret, req.rawBody), req.headers["x-razorpay-signature"])) {
        return res.sendStatus(401);
    }
    try {
        const payment = req.body.payload?.payment?.entity;
        if (["payment.captured", "order.paid"].includes(req.body.event) && payment?.order_id) {
            await settleAnyPayment(String(payment.order_id), String(payment.id));
        }
        res.sendStatus(200);
    } catch (error) {
        console.error("Razorpay webhook:", error);
        res.sendStatus(500); // Razorpay will retry
    }
};

export const verifyWhatsappWebhook = (req, res) => {
    const token = process.env.WA_VERIFY_TOKEN;
    if (token && req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === token) {
        return res.type("text/plain").send(String(req.query["hub.challenge"]));
    }
    res.sendStatus(403);
};

/** A guest replied on WhatsApp: a 1-5 rating, or a comment after a low rating. */
async function handleGuestReply(phone, text) {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const reply = text.trim();
    const match = reply.match(/^([1-5])(?:\s*\/\s*5)?(?:$|[\s.,!-]+(.*)$)/s);

    if (match) {
        const [bill] = await dineBills.find(
            { phone, status: "paid", rating: null, paidAt: gte(dayAgo) },
            { orderBy: "paid_at desc", limit: 1 }
        );
        if (!bill) return;
        const { rating, comment } = await rateBill(bill, match[1], match[2]);
        const link = googleLinkFor();
        const lines = [rating >= 4
            ? "Thank you!"
            : `Sorry your meal was not perfect. The owner has been told.${comment ? "" : " Reply to tell us what went wrong."}`];
        if (link) lines.push(`Share it on Google: ${link}`);
        await sendText(phone, lines.join(" "));
        return;
    }

    const { rows: [lowRated] } = await query(
        `update coterie.dine_bills set comment = $1
          where comment = '' and id = (
              select id from coterie.dine_bills
               where phone = $2 and rating <= 3 and comment = '' and rated_at >= $3
               order by rated_at desc limit 1)
         returning table_number as "tableNumber", rating, comment`,
        [reply.slice(0, 500), phone, dayAgo]
    );
    if (lowRated) {
        await notify.lowRating(lowRated.tableNumber, lowRated.rating, lowRated.comment);
        await sendText(phone, "Thank you for telling us. We will look into it.");
    }
}

export const whatsappWebhook = async (req, res) => {
    const secret = process.env.WA_APP_SECRET;
    if (!secret || !req.rawBody || !signaturesMatch(`sha256=${hmac(secret, req.rawBody)}`, req.headers["x-hub-signature-256"])) {
        return res.sendStatus(401);
    }
    res.sendStatus(200);
    try {
        const changes = (req.body.entry || []).flatMap((entry) => entry.changes || []);
        for (const status of changes.flatMap((change) => change.value?.statuses || [])) await recordDelivery(status);
        const messages = changes
            .flatMap((change) => change.value?.messages || []);
        for (const message of messages) {
            if (message.type === "text") await handleGuestReply(String(message.from), String(message.text?.body || ""));
        }
    } catch (error) {
        console.error("WhatsApp webhook:", error.message);
    }
};

// ---------------------------------------------------------------- staff

export const getKitchen = handle(async () => {
    const [orders, calls] = await Promise.all([
        dineOrders.find({ status: oneOf(["New", "Cooking", "Ready"]) }, { orderBy: "created_at, id" }),
        waiterCalls.find({ status: "open" }, { orderBy: "created_at" })
    ]);
    return { orders: orders.map((o) => ({ ...publicOrder(o), tableNumber: o.tableNumber })), calls, now: new Date() };
});

export const updateDineOrder = handle(async (req) => {
    const { staff } = req;
    const has = (permission) => staff.permissions === "*" || staff.permissions.has(permission);
    if (req.body.status === "Cancelled" ? !has("orders.cancel") : !has("kitchen.update") && !(req.body.status === "Served" && has("tables.service"))) {
        throw new UserError("Your role does not allow this. Ask the owner or manager.");
    }
    await setOrderStatus(req.body.orderId, req.body.status, staff);
    return {};
});

export const finishCall = handle(async (req) => {
    await waiterCalls.updateById(req.body.callId, { status: "done" });
    return {};
});

export const payInCash = handle(async (req) => {
    await settleInCash(req.body.billId, req.staff);
    return {};
});

export const getDashboard = handle(async () => {
    const since = startOfLocalDay();
    const [openBills, calls, today, delivery, stock, ratings, tables] = await Promise.all([
        dineBills.find({ status: "open", tableId: not(null) }, { orderBy: "created_at" }),
        waiterCalls.find({ status: "open" }, { orderBy: "created_at" }),
        getTodaySales(),
        query(
            `select count(*) as orders, coalesce(sum(amount) filter (where payment), 0) as total
               from coterie.orders
              where date >= $1 and status not in ('Pending Payment', 'Payment Failed')`,
            [since]
        ),
        foods.find({}, { orderBy: "name" }),
        query(
            `select id as "_id", table_number as "tableNumber", rating, comment, rated_at as "ratedAt"
               from coterie.dine_bills where rating <= 3 order by rated_at desc limit 10`
        ),
        diningTables.count({ isActive: true })
    ]);
    const summaries = await getBillSummaries(openBills);
    const liveTables = openBills.map((bill, i) => {
        const { orders, total, paid, remaining } = summaries[i];
        return {
            billId: bill._id, tableNumber: bill.tableNumber, since: bill.createdAt,
            orders: orders.map(publicOrder), total, paid, remaining
        };
    });
    return {
        liveTables,
        tableCount: tables,
        calls,
        today: {
            ...today,
            deliveryOrders: delivery.rows[0].orders,
            deliveryTotal: delivery.rows[0].total
        },
        stock: stock.map(({ _id, name, image, status, stock: left }) => ({ _id, name, image, status, stock: left })),
        lowRatings: ratings.rows
    };
});

export const getQrTables = handle(async () => {
    const missing = await diningTables.find({ qrToken: null });
    for (const { _id } of missing) await diningTables.updateById(_id, { qrToken: randomToken() });
    const active = await diningTables.find({ isActive: true }, { withHidden: true });
    const tables = active.map(({ _id, tableNumber, tableName, qrToken }) => ({ _id, tableNumber, tableName, qrToken }));
    tables.sort((a, b) => a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true }));
    return { tables };
});

/** Gives a table a new QR, making any old printed or shared link stop working. */
export const resetQr = handle(async (req) => {
    const table = await diningTables.updateById(req.body.tableId, { qrToken: randomToken() });
    if (!table) throw new UserError("Table not found");
    return {};
});
