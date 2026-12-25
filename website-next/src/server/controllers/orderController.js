import { query } from "../config/db.js";
import { orders } from "../db/tables.js";
import { moveDelivery } from "../erp/delivery.ts";
import { publicOffers } from "../erp/offers.ts";
import { createOrder } from "../services/orders.js";
import { priceOrder } from "../services/pricing.js";
import { UserError } from "../utils/UserError.js";

const fail = (res, error, fallback) => {
    if (error instanceof UserError) return res.json({ success: false, message: error.message });
    console.error(fallback, error);
    res.json({ success: false, message: fallback });
};

/** Coupons and loyalty rules for the website to show. */
const getOffers = async (_req, res) => {
    try {
        res.json({ success: true, offers: await publicOffers() });
    } catch (error) {
        fail(res, error, "Could not load the offers.");
    }
};

/** What the cart costs right now. Works for visitors who are not signed in too. */
const quoteOrder = async (req, res) => {
    try {
        const { items, couponCode, usePoints } = req.body;
        const { lines, ...quote } = await priceOrder({ userId: req.userId, items, couponCode, usePoints, lenient: true, delivery: true });
        res.json({ success: true, quote });
    } catch (error) {
        fail(res, error, "Could not work out the total. Please try again.");
    }
};

/** One order of the signed-in customer, for the confirmation and tracking pages. */
const getMyOrder = async (req, res) => {
    try {
        const order = await orders.findOne({ _id: String(req.params.orderId), userId: req.userId });
        if (!order) return res.json({ success: false, message: "Order not found" });
        res.json({ success: true, order });
    } catch (error) {
        fail(res, error, "Could not load the order.");
    }
};

// Place order with Cash on Delivery
const placeOrderCOD = async (req, res) => {
    try {
        const order = await createOrder(req.userId, req.body, { paymentMethod: "COD", status: "Food Processing" });
        res.json({
            success: true,
            message: "Order placed successfully! Pay on delivery.",
            orderId: order._id,
            amount: order.amount
        });
    } catch (error) {
        fail(res, error, "Could not place the order. Please try again.");
    }
};

const userOrder = async (req, res) => {
  try {
    const userId = String(req.userId || req.body.userId || "");
    if (!userId) {
      return res.json({ success: false, message: "Not authenticated", data: [] });
    }
    const mine = await orders.find({ userId }, { orderBy: "date desc" });
    res.json({ success: true, data: mine });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message, data: [] });
  }
};

//Lisiting order for admin panel: 

const listOrder = async (req, res) => {
    try {
        const all = await orders.find({}, { orderBy: "date, id" });
        res.json({success: true, data: all});
        
    } catch (error) {
        console.log(error);
        res.json({success: false, message: error.message});
    }
}


/** Orders waiting to be started that came in after `since`, the newest order this screen has already shown. */
const countUnseenOrders = async (req, res) => {
    try {
        const since = new Date(String(req.query.since || 0));
        const { rows } = await query(
            // Browsers keep whole milliseconds, the database keeps more
            `select count(*) from coterie.orders
              where status = 'Food Processing' and date_trunc('milliseconds', date) > $1`,
            [Number.isNaN(since.getTime()) ? new Date(0) : since]
        );
        res.json({ success: true, count: rows[0].count });
    } catch (error) {
        console.error("Counting new orders:", error);
        res.status(500).json({ success: false });
    }
};

const updateStatus = async (req, res) => {
  try {
    const { orderId, status } = req.body;
    if (!['Food Processing', 'Out for delivery', 'Delivered'].includes(status)) {
      return res.json({ success: false, message: "Invalid status" });
    }
    const order = await orders.findById(orderId);
    if (!order) return res.json({ success: false, message: "Order not found" });
    if (order.status === 'Cancelled') return res.json({ success: false, message: "This order was cancelled" });

    const { rows: [bill] } = await query("select id from coterie.dine_bills where web_order_id = $1", [order._id]);
    if (bill) await moveDelivery(bill.id, status, req.staff);
    // Cash on delivery is paid when it is handed over
    await orders.updateById(orderId, { status, ...(order.paymentMethod === 'COD' && status === 'Delivered' && { payment: true }) });
    res.json({ success: true, message: "Status updated" });
  } catch (error) {
    fail(res, error, "Could not save the status. Please try again.");
  }
};


export { getOffers, quoteOrder, getMyOrder, placeOrderCOD, userOrder, listOrder, countUnseenOrders, updateStatus };
