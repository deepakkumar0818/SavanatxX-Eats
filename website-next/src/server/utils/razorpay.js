import Razorpay from "razorpay";
import { UserError } from "./UserError.js";

/** Made when a payment starts, so the rest of the website works without Razorpay keys. */
export function getRazorpay() {
    const { RAZORPAY_KEY_ID: key_id, RAZORPAY_KEY_SECRET: key_secret } = process.env;
    if (!key_id || !key_secret) throw new UserError("Online payment is not available right now. Please pay in cash.");
    return new Razorpay({ key_id, key_secret });
}
