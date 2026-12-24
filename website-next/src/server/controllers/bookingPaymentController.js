import { bookings } from "../db/tables.js";
import { settlePreOrder } from "../services/payments.js";
import { UserError } from "../utils/UserError.js";
import { getRazorpay, isSignedPayment } from "../utils/razorpay.js";

// Create Razorpay order for pre-order payment
const createPreOrderPayment = async (req, res) => {
    try {
        let booking = await bookings.findById(req.body.bookingId);
        if (!booking || !booking.hasPreOrder || !(booking.preOrderTotal > 0) || booking.status === "Cancelled") {
            throw new UserError("There is nothing to pay for this booking.");
        }
        if (booking.preOrderPayment) throw new UserError("This booking is already paid.");

        // The amount is the total saved with the booking. Trying again uses the same Razorpay order.
        const amount = Math.round(booking.preOrderTotal * 100);
        if (!booking.razorpayOrderId) {
            const created = await getRazorpay().orders.create({
                amount, // in paise
                currency: "INR",
                receipt: `booking_${booking._id.slice(-8)}`,
                notes: { bookingId: booking._id, type: "pre_order_payment" }
            });
            // When two requests arrive together, the first one's Razorpay order is used by both
            await bookings.update({ _id: booking._id, razorpayOrderId: "" }, { razorpayOrderId: created.id });
            booking = await bookings.findById(booking._id);
        }
        res.json({
            success: true,
            order: { id: booking.razorpayOrderId, amount, currency: "INR" },
            key: process.env.RAZORPAY_KEY_ID
        });
    } catch (error) {
        if (error instanceof UserError) return res.json({ success: false, message: error.message });
        console.error("Error creating payment order:", error);
        res.json({ success: false, message: "Could not start the payment. Please try again." });
    }
};

// Verify payment after completion
const verifyPreOrderPayment = async (req, res) => {
    try {
        if (!isSignedPayment(req.body)) return res.json({ success: false, message: "Payment verification failed" });
        const booking = await settlePreOrder(String(req.body.razorpay_order_id), String(req.body.razorpay_payment_id));
        if (!booking) return res.json({ success: false, message: "Booking not found" });
        res.json({ success: true, message: "Payment successful", paymentId: booking.paymentId });
    } catch (error) {
        console.error("Error verifying payment:", error);
        res.json({ success: false, message: "Could not confirm the payment. Please contact us." });
    }
};

// Get Razorpay key (for frontend)
const getRazorpayKey = async (req, res) => {
    res.json({ 
        success: true, 
        key: process.env.RAZORPAY_KEY_ID 
    });
};

export { createPreOrderPayment, verifyPreOrderPayment, getRazorpayKey };

