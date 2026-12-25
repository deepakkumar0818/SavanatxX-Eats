import express from "express";
import { allow } from "../middleware/adminAuth.js";
import { limit } from "../utils/rateLimit.js";
import {
    callWaiter, createDineOrder, finishCall, getDashboard, getKitchen, getQrTables, getReceipt,
    getTableMenu, payBill, payInCash, rateVisit, razorpayWebhook, resetQr, updateDineOrder,
    verifyBillPayment, verifyWhatsappWebhook, whatsappWebhook
} from "../controllers/dineController.js";

const dineRouter = express.Router();

// Guest's phone (the secret table token in the QR link is the access check)
dineRouter.get("/table/:token", getTableMenu);
dineRouter.post("/order", limit(300, 10), createDineOrder);
dineRouter.post("/call-waiter", limit(300, 10), callWaiter);
dineRouter.post("/pay", limit(300, 10), payBill);
dineRouter.post("/pay/verify", verifyBillPayment);
dineRouter.get("/receipt/:receiptToken", getReceipt);
dineRouter.post("/rate", limit(100, 10), rateVisit);

// Called by Razorpay and WhatsApp (checked by signature)
dineRouter.post("/webhook/razorpay", razorpayWebhook);
dineRouter.get("/webhook/whatsapp", verifyWhatsappWebhook);
dineRouter.post("/webhook/whatsapp", whatsappWebhook);

// Staff screens
dineRouter.get("/kitchen", allow("kitchen.view"), getKitchen);
dineRouter.post("/order/status", allow("kitchen.update", "tables.service", "orders.cancel"), updateDineOrder);
dineRouter.post("/call/done", allow("tables.service", "kitchen.update"), finishCall);
dineRouter.post("/bill/cash", allow("payments.take"), payInCash);
dineRouter.get("/dashboard", allow("dashboard.view"), getDashboard);
dineRouter.get("/qr", allow("tables.manage"), getQrTables);
dineRouter.post("/qr/reset", allow("tables.manage"), resetQr);

export default dineRouter;
