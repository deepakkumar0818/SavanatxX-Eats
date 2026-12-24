import crypto from "crypto";
import Razorpay from "razorpay";
import { UserError } from "./UserError.js";

/** Made when a payment starts, so the rest of the website works without Razorpay keys. */
export function getRazorpay() {
    const { RAZORPAY_KEY_ID: key_id, RAZORPAY_KEY_SECRET: key_secret } = process.env;
    if (!key_id || !key_secret) throw new UserError("Online payment is not available right now. Please pay in cash.");
    return new Razorpay({ key_id, key_secret });
}

/** True when Razorpay itself signed this payment for this Razorpay order. */
export function isSignedPayment({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret || !razorpay_order_id || !razorpay_payment_id) return false;
    const expected = Buffer.from(
        crypto.createHmac("sha256", secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex")
    );
    const received = Buffer.from(String(razorpay_signature || ""));
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}
