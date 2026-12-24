import express from "express";
import authMiddleware, { optionalAuth } from "../middleware/auth.js";
import adminAuth from "../middleware/adminAuth.js";

import { countUnseenOrders, getMyOrder, getOffers, listOrder, placeOrderCOD, quoteOrder, updateStatus, userOrder } from "../controllers/orderController.js";
import { createRazorpayOrder, verifyRazorpayPayment, getKey } from "../controllers/orderPaymentController.js";

const orderRouter = express.Router();

orderRouter.get("/offers", getOffers);
orderRouter.post("/quote", optionalAuth, quoteOrder);
orderRouter.post("/place-cod", authMiddleware, placeOrderCOD);

// Razorpay payment routes
orderRouter.get("/razorpay-key", getKey);
orderRouter.post("/create-razorpay", authMiddleware, createRazorpayOrder);
orderRouter.post("/verify-razorpay", verifyRazorpayPayment);

orderRouter.post("/userorders", authMiddleware, userOrder);
orderRouter.get("/mine/:orderId", authMiddleware, getMyOrder);
orderRouter.get("/list", adminAuth, listOrder);
orderRouter.get("/unseen", adminAuth, countUnseenOrders);
orderRouter.post("/status", adminAuth, updateStatus);

export default orderRouter;
