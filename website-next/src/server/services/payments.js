import { bookings, customers, orders } from "../db/tables.js";
import { settleOnlinePayment } from "./dineIn.js";

/*
 * A payment is always matched by the Razorpay order it was made for, never by an id from the browser.
 * The page and the webhook may both report it, in any order: only the first one changes anything.
 */

/** Returns the paid delivery order, or null when this payment is not for one. */
export async function settleDeliveryOrder(razorpayOrderId, paymentId) {
    if (!razorpayOrderId) return null;
    const [order] = await orders.update(
        { razorpayOrderId, payment: false },
        { payment: true, paymentId, status: "Food Processing" }
    );
    if (order) await customers.updateById(order.userId, { cartData: {} });
    return order || orders.findOne({ razorpayOrderId });
}

/** Returns the booking whose pre-order is paid, or null when this payment is not for one. */
export async function settlePreOrder(razorpayOrderId, paymentId) {
    if (!razorpayOrderId) return null;
    const [booking] = await bookings.update(
        { razorpayOrderId, preOrderPayment: false },
        { preOrderPayment: true, paymentId, paymentStatus: "paid" }
    );
    return booking || bookings.findOne({ razorpayOrderId });
}

/** Whatever the payment was for: a table bill, a delivery order or a booking pre-order. */
export const settleAnyPayment = async (razorpayOrderId, paymentId) =>
    (await settleOnlinePayment(razorpayOrderId, paymentId)) ||
    (await settleDeliveryOrder(razorpayOrderId, paymentId)) ||
    (await settlePreOrder(razorpayOrderId, paymentId));
