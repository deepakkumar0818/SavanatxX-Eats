import crypto from "crypto";
import { forBranch, query, withTransaction } from "../config/db.js";
import { oneOf } from "../db/defineTable.js";
import { dineBills, dineOrders, dinePayments, diningTables } from "../db/tables.js";
import { happyHour } from "../erp/offers.ts";
import {
    addTicket, closeIfSettled, customerByPhone, lockBill, mustCoverPaid, openBill, readDishes, receiptUrl as receiptLink,
    refreshBill, setItemStatus, takePayments
} from "../erp/orders.ts";
import { UserError } from "../utils/UserError.js";
import { getRazorpay } from "../utils/razorpay.js";
import { normalizePhone, notify } from "./whatsapp.js";

const MAX_OPEN_ORDERS_PER_TABLE = 30;

export const randomToken = () => crypto.randomBytes(12).toString("base64url");

const roundMoney = (value) => Math.round(value * 100) / 100;

export async function findTable(token) {
    const table = await diningTables.findOne({ qrToken: String(token || "-"), isActive: true });
    if (!table) throw new UserError("This table link is not valid. Please ask our staff for help.");
    return table;
}

// ---------------------------------------------------------------- bills

const summarize = (bill, orders, payments, refunded) => {
    const paidPayments = payments.filter((p) => p.status === "paid");
    const paid = roundMoney(paidPayments.reduce((sum, p) => sum + p.amount, 0) - refunded);
    const tips = roundMoney(paidPayments.reduce((sum, p) => sum + p.tip, 0));
    return { ...bill, orders, payments, paid, tips, remaining: Math.max(roundMoney(bill.total - paid), 0) };
};

/** Orders, payments and totals for several bills, in the same order as the bills. */
export async function getBillSummaries(bills) {
    if (!bills.length) return [];
    const billId = oneOf(bills.map((bill) => bill._id));
    const orders = await dineOrders.find({ billId }, { orderBy: "created_at, id" });
    const payments = await dinePayments.find({ billId }, { orderBy: "created_at, id" });
    const { rows: totals } = await query(
        `select id, subtotal, discount, coupon_code as "couponCode", service_charge as "serviceCharge", delivery_charge as "deliveryCharge",
                tax, tax_lines as "taxLines", prices_include_tax as "pricesIncludeTax", round_off as "roundOff", total,
                invoice_number as "invoiceNumber", invoice_details as "invoiceDetails", order_number as "orderNumber",
                coalesce((select sum(amount) from coterie.refunds r where r.bill_id = b.id and r.status <> 'failed'), 0) as refunded
           from coterie.dine_bills b where id = any($1)`,
        [bills.map((bill) => bill._id)]
    );
    return bills.map(({ _id }) => {
        const { id: _, refunded, ...bill } = totals.find((t) => t.id === _id);
        return summarize(
            { ...bill, refunded }, orders.filter((o) => o.billId === _id), payments.filter((p) => p.billId === _id), refunded
        );
    });
}

export const getBillSummary = async (bill) => (await getBillSummaries([bill]))[0];

const lockTable = (tableId) => query("select id from coterie.dining_tables where id = $1 for update", [tableId]);

// ---------------------------------------------------------------- orders

function parseItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
        throw new UserError("Please add at least one dish.");
    }
    const quantities = new Map();
    const items = rawItems.map((raw) => {
        const id = String(raw?.id ?? "");
        const quantity = Number(raw?.quantity);
        if (!/^[a-f\d]{24}$/i.test(id) || !Number.isInteger(quantity) || quantity < 1) {
            throw new UserError("Your order could not be read. Please try again.");
        }
        quantities.set(id, (quantities.get(id) || 0) + quantity);
        const options = (Array.isArray(raw.options) ? raw.options : []).slice(0, 30)
            .map((o) => ({ group: String(o?.group ?? ""), choice: String(o?.choice ?? "") }));
        return { id, quantity, options, note: String(raw.note ?? "").slice(0, 200) };
    });
    if ([...quantities.values()].some((quantity) => quantity > 20)) {
        throw new UserError("For more than 20 of one dish, please ask our staff.");
    }
    return items;
}

export async function placeDineOrder(input) {
    const table = await findTable(input.token);
    return forBranch(table.branchId, () => placeAtTable(table, input));
}

async function placeAtTable(scanned, { items, note, phone, requestId }) {
    const request = String(requestId || "");
    if (!/^[\w-]{8,64}$/.test(request)) throw new UserError("Please refresh the page and try again.");
    // Tables pushed together share the bill of the first one
    const table = scanned.mergedInto ? (await diningTables.findById(scanned.mergedInto)) ?? scanned : scanned;
    const isRepeat = () => dineOrders.findOne({ requestId: request, tableId: table._id });

    const previous = await isRepeat();
    if (previous) return previous;

    if (String(phone || "").trim() && !normalizePhone(phone)) {
        throw new UserError("Please check the WhatsApp number.");
    }
    const guestPhone = normalizePhone(phone);
    const wanted = parseItems(items);

    const { order, billPhone, repeated } = await withTransaction(async () => {
        await lockTable(table._id);
        // The same tap may have arrived twice at the same moment
        const saved = await isRepeat();
        if (saved) return { order: saved, repeated: true };

        let bill = await openTableBill(table, guestPhone, "qr");
        if (await dineOrders.count({ billId: bill.id }) >= MAX_OPEN_ORDERS_PER_TABLE) {
            throw new UserError("Please ask our staff to add more to this table.");
        }
        const added = await addTicket(bill, await readDishes(wanted, table.branchId), { source: "qr", note, requestId: request });
        bill = added.bill;
        return { order: await dineOrders.findById(added.ticket.id), billPhone: bill.phone };
    });

    if (!repeated) notify.orderReceived(guestPhone || billPhone, table.tableNumber, order.readyInMinutes);
    return order;
}

/** The open bill of a table, started when there is none. The table must be locked. */
export async function openTableBill(table, phone, channel, extra = {}) {
    const { rows: [open] } = await query("select * from coterie.dine_bills where table_id = $1 and status = 'open' for update", [table._id]);
    if (open && open.phone) return open;
    const customer = phone ? await customerByPhone(phone, extra.customerName) : null;
    if (open) {
        if (!phone) return open;
        return (await query(
            `update coterie.dine_bills set phone = $2, customer_id = coalesce(customer_id, $3),
                customer_name = case when customer_name = '' and $4 <> 'Guest' then $4 else customer_name end where id = $1 returning *`,
            [open.id, phone, customer?.id ?? null, customer?.name ?? "Guest"]
        )).rows[0];
    }
    const bill = await openBill({
        branchId: table.branchId, channel, orderType: "dine_in", table: { id: table._id, number: table.tableNumber },
        phone, customerId: customer?.id, customerName: customer && customer.name !== "Guest" ? customer.name : "",
        waiterId: table.waiterId, ...extra
    });
    const offer = await happyHour();
    if (!offer) return bill;
    return (await query("update coterie.dine_bills set coupon_id = $2, coupon_code = $3 where id = $1 returning *", [bill.id, offer.id, offer.code])).rows[0];
}

/** Moves a whole kitchen ticket. Dishes that are already further on stay where they are. */
export async function setOrderStatus(orderId, status, who = null) {
    const RANK = ["New", "Accepted", "Cooking", "Ready", "Served", "Cancelled"];
    if (!RANK.includes(status)) throw new UserError("Invalid status");
    const found = await dineOrders.findById(orderId);
    if (!found) throw new UserError("Order not found");

    return withTransaction(async () => {
        const bill = await lockBill(found.billId);
        const { rows: items } = await query(
            "select * from coterie.order_items where ticket_id = $1 and status <> 'Cancelled' order by created_at, id", [found._id]
        );
        if (!items.length) throw new UserError("This order was cancelled");
        const behind = items.filter((item) => RANK.indexOf(item.status) < RANK.indexOf(status));
        const fresh = await setItemStatus(bill, behind.length ? behind : items, status, who, status === "Cancelled" ? "Cancelled by staff" : "");
        if (status === "Cancelled") {
            await mustCoverPaid(fresh);
            await closeIfSettled(fresh);
        }
        return dineOrders.findById(orderId);
    });
}

// ---------------------------------------------------------------- payments

export async function startPayment(input) {
    const table = await findTable(input.token);
    return forBranch(table.branchId, () => payAtTable(table, input));
}

async function payAtTable(scanned, { ways, tip, phone }) {
    const table = scanned.mergedInto ? (await diningTables.findById(scanned.mergedInto)) ?? scanned : scanned;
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

export const receiptUrl = (bill) => receiptLink(bill.receiptToken);

/** Record a confirmed Razorpay payment. The page and the webhook both call this; only the first counts. */
export async function settleOnlinePayment(razorpayOrderId, paymentId) {
    const known = await dinePayments.findOne({ razorpayOrderId });
    if (!known) return null;

    return forBranch(known.branchId, async () => {
        const payment = await withTransaction(async () => {
            const locked = await lockBill(known.billId);
            const [settled] = await dinePayments.update(
                { _id: known._id, status: "pending" },
                { status: "paid", paymentId, paidAt: new Date() }
            );
            if (settled) await closeIfSettled(await refreshBill(locked.id));
            return settled;
        });
        const bill = await dineBills.findById(known.billId);
        if (payment) {
            notify.receipt(payment.phone || bill.phone, payment.amount + payment.tip, bill.tableNumber || bill.orderNumber, receiptUrl(bill));
        }
        return bill;
    });
}

export async function settleInCash(billId, who = null) {
    await withTransaction(async () => {
        const locked = await lockBill(billId);
        if (locked.status !== "open") throw new UserError("This bill is already closed");
        const { remaining } = await getBillSummary({ _id: locked.id });
        if (remaining > 0) await takePayments(locked.id, [{ method: "cash", amount: remaining }], who);
        else await closeIfSettled(await refreshBill(locked.id));
    });
}

// ---------------------------------------------------------------- ratings

/** Every guest who rated gets the same Google link. Ratings of 1-3 also alert the owner. */
export const googleLinkFor = () => process.env.GOOGLE_REVIEW_URL || "";

export async function rateBill(bill, rawRating, rawComment = "", parts = {}) {
    const rating = Number(rawRating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new UserError("Please choose 1 to 5 stars.");
    const comment = String(rawComment || "").trim().slice(0, 500);

    const [rated] = await dineBills.update(
        { _id: bill._id, status: "paid", rating: null },
        { rating, comment, ratedAt: new Date() }
    );
    if (!rated) throw new UserError("This visit has already been rated. Thank you!");
    const part = (value) => (Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 5 ? Number(value) : null);
    await query(
        `insert into coterie.feedback (branch_id, bill_id, customer_id, customer_name, phone, rating, food_rating, service_rating, comment, status)
         select branch_id, id, customer_id, customer_name, phone, $2::int, $3, $4, $5, case when $2::int <= 3 then 'new' else 'resolved' end
           from coterie.dine_bills where id = $1 on conflict (bill_id) do nothing`,
        [bill._id, rating, part(parts.food), part(parts.service), comment]
    );
    if (rating <= 3) notify.lowRating(rated.tableNumber, rating, comment);
    return rated;
}
