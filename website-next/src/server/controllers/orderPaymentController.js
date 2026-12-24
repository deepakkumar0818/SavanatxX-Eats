import { orders } from "../db/tables.js";
import { createOrder } from "../services/orders.js";
import { settleDeliveryOrder } from "../services/payments.js";
import { UserError } from "../utils/UserError.js";
import { getRazorpay, isSignedPayment } from "../utils/razorpay.js";

// Create Razorpay order for food order payment
const createRazorpayOrder = async (req, res) => {
    try {
        const paymentMethod = ["UPI", "CARD"].includes(req.body.paymentMethod) ? req.body.paymentMethod : "RAZORPAY";
        const razorpay = getRazorpay();
        const order = await createOrder(req.userId, req.body, { paymentMethod, status: "Pending Payment" });

        const razorpayOrder = await razorpay.orders.create({
            amount: Math.round(order.amount * 100), // Razorpay expects amount in paise
            currency: "INR",
            receipt: `order_${order._id.slice(-8)}`,
            notes: { orderId: order._id, type: "food_order" }
        });
        await orders.updateById(order._id, { razorpayOrderId: razorpayOrder.id });

        res.json({ success: true, order: razorpayOrder, orderId: order._id, key: process.env.RAZORPAY_KEY_ID });
    } catch (error) {
        if (error instanceof UserError) return res.json({ success: false, message: error.message });
        console.error("Error creating Razorpay order:", error);
        res.json({ success: false, message: "Could not start the payment. Please try again." });
    }
};

// Verify Razorpay payment and update order
const verifyRazorpayPayment = async (req, res) => {
    try {
        if (!isSignedPayment(req.body)) return res.json({ success: false, message: "Payment verification failed" });
        const paid = await settleDeliveryOrder(String(req.body.razorpay_order_id), String(req.body.razorpay_payment_id));
        if (!paid) return res.json({ success: false, message: "Order not found" });
        res.json({ success: true, message: "Payment successful", orderId: paid._id, paymentId: paid.paymentId });
    } catch (error) {
        console.error("Error verifying payment:", error);
        res.json({ success: false, message: "Could not confirm the payment. Please contact us." });
    }
};

// Get Razorpay key
const getKey = async (req, res) => {
    res.json({ 
        success: true, 
        key: process.env.RAZORPAY_KEY_ID 
    });
};

export { createRazorpayOrder, verifyRazorpayPayment, getKey };

