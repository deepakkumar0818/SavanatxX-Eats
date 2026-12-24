import crypto from "crypto";
import { query, withTransaction } from "../config/db.js";
import { oneOf } from "../db/defineTable.js";
import { dineBills, dineOrders, dinePayments, diningTables, foods } from "../db/tables.js";
import { UserError } from "../utils/UserError.js";
import { getRazorpay } from "../utils/razorpay.js";
import { normalizePhone, notify } from "./whatsapp.js";

const RATING_DELAY_MS = 20 * 60 * 1000;
const MAX_OPEN_ORDERS_PER_TABLE = 30;

export const randomToken = () => crypto.randomBytes(12).toString("base64url");

const roundMoney = (value) => Math.round(value * 100) / 100;

export async function findTable(token) {
    const table = await diningTables.findOne({ qrToken: String(token || "-"), isActive: true });
    if (!table) throw new UserError("This table link is not valid. Please ask our staff for help.");
    return table;
}

// ---------------------------------------------------------------- bills

const summarize = (orders, payments) => {
    const total = roundMoney(
        orders.filter((o) => o.status !== "Cancelled").reduce((sum, o) => sum + o.total, 0)
    );
    const paidPayments = payments.filter((p) => p.status === "paid");
    const paid = roundMoney(paidPayments.reduce((sum, p) => sum + p.amount, 0));
    const tips = roundMoney(paidPayments.reduce((sum, p) => sum + p.tip, 0));
    return { orders, payments, total, paid, tips, remaining: Math.max(roundMoney(total - paid), 0) };
};

/** Orders, payments and totals for several bills, in the same order as the bills. */
export async function getBillSummaries(bills) {
    if (!bills.length) return [];
    const billId = oneOf(bills.map((bill) => bill._id));
    const orders = await dineOrders.find({ billId }, { orderBy: "created_at, id" });
    const payments = await dinePayments.find({ billId }, { orderBy: "created_at, id" });
    return bills.map(({ _id }) => summarize(
        orders.filter((o) => o.billId === _id),
        payments.filter((p) => p.billId === _id)
    ));
}

export const getBillSummary = async (bill) => (await getBillSummaries([bill]))[0];

/*
 * Everything that changes a bill first locks its table, so two phones or screens acting on the
 * same table take turns. Always lock in this order: table, bill, dishes.
 */
const lockTable = (tableId) => query("select id from coterie.dining_tables where id = $1 for update", [tableId]);

async function lockBill(billId) {
    const { tableId } = (await dineBills.findById(billId)) || {};
    if (tableId) await lockTable(tableId);
    await query("select id from coterie.dine_bills where id = $1 for update", [String(billId ?? "")]);
    return dineBills.findById(billId);
}

/** The table must be locked. */
async function openBillFor(table, phone) {
    const bill = await dineBills.findOne({ tableId: table._id, status: "open" });
    if (!bill) {
        return dineBills.create({
            tableId: table._id, tableNumber: table.tableNumber, receiptToken: randomToken(), phone
        });
    }
    return phone && !bill.phone ? dineBills.updateById(bill._id, { phone }) : bill;
}

/** Close the bill once nothing is left to pay. The bill must be locked. */
async function closeBillIfSettled(bill) {
    if (bill.status !== "open") return;
    const { total, paid, remaining } = await getBillSummary(bill);
    if (remaining > 0) return;

    const now = new Date();
    await dineBills.updateById(bill._id, total > 0 || paid > 0
        ? { status: "paid", paidAt: now, ratingDueAt: new Date(now.getTime() + RATING_DELAY_MS) }
        : { status: "void" });
    if (bill.tableId) {
        await diningTables.update({ _id: bill.tableId, status: "occupied" }, { status: "available" });
    }
}

// ---------------------------------------------------------------- orders

function parseItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
        throw new UserError("Please add at least one dish.");
    }
    const quantities = new Map();
    for (const raw of rawItems) {
        const id = String(raw?.id ?? "");
        const quantity = Number(raw?.quantity);
        if (!/^[a-f\d]{24}$/i.test(id) || !Number.isInteger(quantity) || quantity < 1) {
            throw new UserError("Your order could not be read. Please try again.");
        }
        quantities.set(id, (quantities.get(id) || 0) + quantity);
    }
    if ([...quantities.values()].some((quantity) => quantity > 20)) {
        throw new UserError("For more than 20 of one dish, please ask our staff.");
    }
    return quantities;
}

/** Take the ordered portions from every dish that is counted. A dish that reaches 0 leaves the menu. */
const takeStock = (lines) => query(
    `update coterie.foods f
        set stock = f.stock - l.quantity,
            status = case when f.stock = l.quantity then 'out_of_stock' else f.status end
       from unnest($1::text[], $2::int[]) as l (id, quantity)
      where f.id = l.id and f.stock is not null`,
    [lines.map((line) => line.foodId), lines.map((line) => line.quantity)]
);

const returnStock = (lines) => query(
    `update coterie.foods f set stock = f.stock + l.quantity
       from unnest($1::text[], $2::int[]) as l (id, quantity)
      where f.id = l.id and f.stock is not null`,
    [lines.map((line) => line.foodId), lines.map((line) => line.quantity)]
);

export async function placeDineOrder({ token, items, note, phone, requestId }) {
    const table = await findTable(token);
    const request = String(requestId || "");
    if (!/^[\w-]{8,64}$/.test(request)) throw new UserError("Please refresh the page and try again.");
    const isRepeat = () => dineOrders.findOne({ requestId: request, tableId: table._id });

    const previous = await isRepeat();
    if (previous) return previous;

    if (String(phone || "").trim() && !normalizePhone(phone)) {
        throw new UserError("Please check the WhatsApp number.");
    }
    const guestPhone = normalizePhone(phone);
    const quantities = parseItems(items);
    const ids = [...quantities.keys()];

    const { order, billPhone, repeated } = await withTransaction(async () => {
        await lockTable(table._id);
        // The same tap may have arrived twice at the same moment
        const saved = await isRepeat();
        if (saved) return { order: saved, repeated: true };

        const bill = await openBillFor(table, guestPhone);
        if (await dineOrders.count({ billId: bill._id }) >= MAX_OPEN_ORDERS_PER_TABLE) {
            throw new UserError("Please ask our staff to add more to this table.");
        }

        // Held until the order is saved, so the last portion is never sold twice
        await query("select id from coterie.foods where id = any($1) order by id for update", [ids]);
        const dishes = await foods.find({ _id: oneOf(ids) });
        if (dishes.length !== quantities.size) {
            throw new UserError("A dish in your order is no longer on the menu. Please refresh.");
        }
        for (const dish of dishes) {
            const tooFew = dish.stock !== null && dish.stock < quantities.get(dish._id);
            if (dish.status !== "available" || tooFew) {
                throw new UserError(`Sorry, ${dish.name} just sold out or has too few left.`);
            }
        }

        // Prices always come from the menu, never from the phone
        const lines = dishes.map(({ _id, name, price }) => ({
            foodId: _id, name, price, quantity: quantities.get(_id)
        }));
        const created = await dineOrders.create({
            billId: bill._id,
            tableId: table._id,
            tableNumber: table.tableNumber,
            items: lines,
            note: String(note || "").trim().slice(0, 300),
            total: roundMoney(lines.reduce((sum, line) => sum + line.price * line.quantity, 0)),
            readyInMinutes: Math.max(...dishes.map((dish) => dish.prepMins)),
            requestId: request
        });
        await takeStock(lines);
        await diningTables.updateById(table._id, { status: "occupied" });
        return { order: created, billPhone: bill.phone };
    });

    if (!repeated) notify.orderReceived(guestPhone || billPhone, table.tableNumber, order.readyInMinutes);
    return order;
}

export async function setOrderStatus(orderId, status) {
    if (!["New", "Cooking", "Ready", "Served", "Cancelled"].includes(status)) {
        throw new UserError("Invalid status");
    }
    const found = await dineOrders.findById(orderId);
    if (!found) throw new UserError("Order not found");

    return withTransaction(async () => {
        const bill = await lockBill(found.billId);
        const order = await dineOrders.findById(orderId); // as it is now that nobody else can change it
        if (order.status === "Cancelled") throw new UserError("This order was cancelled");

        if (status === "Cancelled") {
            const { total, paid } = await getBillSummary(bill);
            if (total - order.total < paid) {
                throw new UserError("Already paid. Refund it in Razorpay or in cash instead of cancelling.");
            }
        }
        const updated = await dineOrders.updateById(order._id, { status });
        if (status === "Cancelled") {
            await closeBillIfSettled(bill);
            if (order.status === "New") await returnStock(order.items);
        }
        return updated;
    });
}

// ---------------------------------------------------------------- payments

export async function startPayment({ token, ways, tip, phone }) {
    const table = await findTable(token);
    const bill = await dineBills.findOne({ tableId: table._id, status: "open" });
    if (!bill) throw new UserError("There is nothing to pay on this table.");
    const razorpay = getRazorpay();

    const { total, remaining } = await getBillSummary(bill);
    if (remaining <= 0) throw new UserError("There is nothing to pay on this table.");

    const shares = Number(ways) || 1;
    const tipAmount = Number(tip) || 0;
    if (!Number.isInteger(shares) || shares < 1 || shares > 20) throw new UserError("Split between 1 and 20 people.");
    if (tipAmount < 0 || tipAmount > Math.max(total, 1000)) throw new UserError("Please check the tip amount.");

    const amount = shares === 1 ? remaining : Math.min(Math.ceil(total / shares), remaining);
    const razorpayOrder = await razorpay.orders.create({
        amount: Math.round((amount + tipAmount) * 100),
        currency: "INR",
        receipt: `table_${bill._id.slice(-8)}`,
        notes: { type: "dine_in", billId: bill._id, table: table.tableNumber }
    });

    await dinePayments.create({
        billId: bill._id,
        amount,
        tip: roundMoney(tipAmount),
        phone: normalizePhone(phone),
        razorpayOrderId: razorpayOrder.id
    });
    return { order: razorpayOrder, key: process.env.RAZORPAY_KEY_ID, tableNumber: table.tableNumber };
}

export const receiptUrl = (bill) =>
    `${(process.env.PUBLIC_STORE_URL || "http://localhost:5173").replace(/\/$/, "")}/receipt/${bill.receiptToken}`;

/** Record a confirmed Razorpay payment. The page and the webhook both call this; only the first counts. */
export async function settleOnlinePayment(razorpayOrderId, paymentId) {
    const known = await dinePayments.findOne({ razorpayOrderId });
    if (!known) return null;

    const { bill, payment } = await withTransaction(async () => {
        const locked = await lockBill(known.billId);
        const [settled] = await dinePayments.update(
            { _id: known._id, status: "pending" },
            { status: "paid", paymentId, paidAt: new Date() }
        );
        if (settled) await closeBillIfSettled(locked);
        return { bill: locked, payment: settled };
    });
    if (payment) {
        notify.receipt(payment.phone || bill.phone, payment.amount + payment.tip, bill.tableNumber, receiptUrl(bill));
    }
    return bill;
}

export async function settleInCash(billId) {
    const { bill, remaining } = await withTransaction(async () => {
        const locked = await lockBill(billId);
        if (locked?.status !== "open") throw new UserError("This bill is already closed");
        const summary = await getBillSummary(locked);
        if (summary.remaining > 0) {
            await dinePayments.create({
                billId: locked._id, amount: summary.remaining, method: "cash", status: "paid", paidAt: new Date()
            });
        }
        await closeBillIfSettled(locked);
        return { bill: locked, remaining: summary.remaining };
    });
    if (remaining > 0) notify.receipt(bill.phone, remaining, bill.tableNumber, receiptUrl(bill));
}

// ---------------------------------------------------------------- ratings

/**
 * Ratings of 1-3 alert the owner. The Google link goes to 4-5 ratings, or to everyone when
 * REVIEW_LINK_FOR_ALL=true (Google's policy forbids asking only happy guests for reviews).
 */
export const googleLinkFor = (rating) =>
    rating >= 4 || process.env.REVIEW_LINK_FOR_ALL === "true" ? process.env.GOOGLE_REVIEW_URL || "" : "";

export async function rateBill(bill, rawRating, rawComment = "") {
    const rating = Number(rawRating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new UserError("Please choose 1 to 5 stars.");
    const comment = String(rawComment || "").trim().slice(0, 500);

    const [rated] = await dineBills.update(
        { _id: bill._id, status: "paid", rating: null },
        { rating, comment, ratedAt: new Date() }
    );
    if (!rated) throw new UserError("This visit has already been rated. Thank you!");
    if (rating <= 3) notify.lowRating(rated.tableNumber, rating, comment);
    return rated;
}
