import crypto from "crypto";
import { query, whenSaved, withTransaction } from "../config/db.js";
import { customers, orders } from "../db/tables.js";
import { addTicket, openBill } from "../erp/orders.ts";
import { tellCustomer } from "../erp/push.ts";
import { getSettings, taxRate } from "../erp/settings.ts";
import { UserError } from "../utils/UserError.js";
import { priceOrder } from "./pricing.js";
import { normalizePhone } from "./whatsapp.js";

const ADDRESS_FIELDS = ["firstName", "lastName", "email", "street", "city", "state", "zipCode", "country", "phone"];

function readAddress(raw) {
    const address = Object.fromEntries(
        ADDRESS_FIELDS.map((field) => [field, String(raw?.[field] ?? "").trim().slice(0, 200)])
    );
    if (!address.firstName || !address.street || !address.phone) {
        throw new UserError("Please fill in your name, address and phone number.");
    }
    return address;
}

/** The app sends a key with each order. The same key always gives the same id, so an order sent twice is saved once. */
const idFor = (userId, requestId) => (/^[\w-]{16,64}$/.test(String(requestId ?? ""))
    ? crypto.createHash("sha256").update(`${userId}:${requestId}`).digest("hex").slice(0, 24) : undefined);

/** Saves an order at the price the server works out. The cart is emptied unless payment is still to come. */
export async function createOrder(userId, body, { paymentMethod, status }) {
    const address = readAddress(body.address);
    return withTransaction(async () => {
        // One order at a time per customer, so a coupon or points are never used twice
        const { rowCount } = await query("select 1 from coterie.customers where id = $1 for update", [userId]);
        if (!rowCount) throw new UserError("Please log in again.");
        const _id = idFor(userId, body.requestId);
        const known = _id && await orders.findOne({ _id, userId });
        if (known) return known;
        // Trying again after closing the payment window replaces the earlier attempt
        await orders.update({ userId, status: "Pending Payment" }, { status: "Payment Failed" });

        const price = await priceOrder({
            userId, items: body.items, couponCode: body.couponCode, usePoints: body.usePoints === true, delivery: true
        });
        const order = await orders.create({
            _id,
            userId,
            items: price.lines,
            subtotal: price.subtotal,
            discount: price.discount + price.pointsDiscount,
            couponCode: price.couponCode,
            pointsRedeemed: price.pointsRedeemed,
            amount: price.total,
            tax: price.tax,
            deliveryCharge: price.deliveryCharge,
            note: String(body.note || "").trim().slice(0, 300),
            address,
            paymentMethod,
            status
        });
        if (status !== "Pending Payment") {
            await customers.updateById(userId, { cartData: {} });
            await sendToKitchen(order);
        }
        return order;
    });
}

/**
 * Hands a confirmed website order to the same order system as every other channel: it gets an order number,
 * a kitchen ticket and a bill. Prices are the ones the customer agreed to.
 */
export async function sendToKitchen(order) {
    const known = await query("select * from coterie.dine_bills where web_order_id = $1", [order._id]);
    if (known.rows.length) return known.rows[0];
    const settings = await getSettings(order.branchId);
    const { rows: dishes } = await query(
        `select f.id, f.category, f.tax_rate, f.prep_mins, coalesce(f.station_id, (select s.id from coterie.kitchen_stations s
                  where s.branch_id = $2 and s.is_active and f.category = any(s.categories) order by s.sort, s.name limit 1)) as station
           from coterie.foods f where f.id = any($1)`,
        [order.items.map((item) => item._id), order.branchId]
    );
    const customer = await customers.findById(order.userId);
    const phone = normalizePhone(order.address.phone);
    if (customer && !customer.phone && phone) {
        // The number may already belong to a guest who ate here before
        await query(
            `update coterie.customers set phone = $2 where id = $1 and not exists (select 1 from coterie.customers where phone = $2)`,
            [customer._id, phone]
        );
    }
    // Coupon, member level and points are already agreed, so they are kept as plain amounts
    const pointsDiscount = Math.min(Math.round(order.pointsRedeemed * settings.loyalty.pointValue * 100) / 100, order.discount);
    const bill = await openBill({
        branchId: order.branchId, channel: "website", orderType: "delivery", phone,
        customerId: customer?._id ?? null, customerName: `${order.address.firstName} ${order.address.lastName}`.trim(),
        note: order.note, webOrderId: order._id, address: order.address, deliveryCharge: order.deliveryCharge,
        couponCode: order.couponCode, couponDiscount: order.discount - pointsDiscount, pointsRedeemed: order.pointsRedeemed, pointsDiscount
    });
    const lines = order.items.map((item) => {
        const dish = dishes.find(({ id }) => id === item._id);
        return {
            foodId: item._id, name: item.name, category: dish?.category ?? "", stationId: dish?.station ?? null, quantity: item.quantity,
            unitPrice: item.price, options: [], note: "", taxRate: taxRate(settings, dish?.tax_rate), prepMins: dish?.prep_mins ?? 15
        };
    });
    const added = await addTicket(bill, lines, { source: "website", note: order.note, requestId: `web-${order._id}` });
    whenSaved(() => tellCustomer(order.userId, { title: "We have your order", body: "Tap to follow it.", path: `/order/${order._id}` }));
    return added.bill;
}
