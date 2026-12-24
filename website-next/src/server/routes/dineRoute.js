import express from "express";
import adminAuth from "../middleware/adminAuth.js";
import {
    callWaiter, createDineOrder, finishCall, getDashboard, getKitchen, getQrTables, getReceipt,
    getTableMenu, payBill, payInCash, rateVisit, razorpayWebhook, resetQr, updateDineOrder,
    verifyBillPayment, verifyWhatsappWebhook, whatsappWebhook
} from "../controllers/dineController.js";

const dineRouter = express.Router();

// Guest's phone (the secret table token in the QR link is the access check)
dineRouter.get("/table/:token", getTableMenu);
dineRouter.post("/order", createDineOrder);
dineRouter.post("/call-waiter", callWaiter);
dineRouter.post("/pay", payBill);
dineRouter.post("/pay/verify", verifyBillPayment);
dineRouter.get("/receipt/:receiptToken", getReceipt);
dineRouter.post("/rate", rateVisit);

// Called by Razorpay and WhatsApp (checked by signature)
dineRouter.post("/webhook/razorpay", razorpayWebhook);
dineRouter.get("/webhook/whatsapp", verifyWhatsappWebhook);
dineRouter.post("/webhook/whatsapp", whatsappWebhook);

// Staff screens
dineRouter.get("/kitchen", adminAuth, getKitchen);
dineRouter.post("/order/status", adminAuth, updateDineOrder);
dineRouter.post("/call/done", adminAuth, finishCall);
dineRouter.post("/bill/cash", adminAuth, payInCash);
dineRouter.get("/dashboard", adminAuth, getDashboard);
dineRouter.get("/qr", adminAuth, getQrTables);
dineRouter.post("/qr/reset", adminAuth, resetQr);

export default dineRouter;
