import { query, withTransaction } from "../config/db.js";
import { customers, orders } from "../db/tables.js";
import { UserError } from "../utils/UserError.js";
import { priceOrder } from "./pricing.js";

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

/** Saves an order at the price the server works out. The cart is emptied unless payment is still to come. */
export async function createOrder(userId, body, { paymentMethod, status }) {
    const address = readAddress(body.address);
    return withTransaction(async () => {
        // One order at a time per customer, so a coupon or points are never used twice
        const { rowCount } = await query("select 1 from coterie.customers where id = $1 for update", [userId]);
        if (!rowCount) throw new UserError("Please log in again.");
        // Trying again after closing the payment window replaces the earlier attempt
        await orders.update({ userId, status: "Pending Payment" }, { status: "Payment Failed" });

        const price = await priceOrder({
            userId, items: body.items, couponCode: body.couponCode, usePoints: body.usePoints === true
        });
        const order = await orders.create({
            userId,
            items: price.lines,
            subtotal: price.subtotal,
            discount: price.discount + price.pointsDiscount,
            couponCode: price.couponCode,
            pointsRedeemed: price.pointsRedeemed,
            amount: price.total,
            note: String(body.note || "").trim().slice(0, 300),
            address,
            paymentMethod,
            status
        });
        if (status !== "Pending Payment") await customers.updateById(userId, { cartData: {} });
        return order;
    });
}
