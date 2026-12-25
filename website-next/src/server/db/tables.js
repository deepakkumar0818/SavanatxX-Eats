/** Every table of the restaurant. Column types and rules are in schema.sql. */
import { defineTable } from "./defineTable.js";

export const foods = defineTable("foods", {
  columns: [
    "name", "description", "price", "image", "category", "status", "rating", "reviews", "deliveryTime",
    "isVeg", "isBestseller", "markedNew", "offer", "spice", "allergens", "prepMins", "stock", "createdAt", "branchId", "stationId", "taxRate", "hsnCode", "options",
  ],
  json: ["options"],
});

export const diningTables = defineTable("dining_tables", {
  columns: [
    "tableNumber", "tableName", "capacity", "location", "status", "features", "minBookingHours",
    "pricePerHour", "image", "description", "qrToken", "isActive", "createdAt", "branchId", "floor", "section",
    "tableType", "posX", "posY", "waiterId", "mergedInto",
  ],
  hidden: ["qrToken"], // anyone who knows it can order for that table
});

export const customers = defineTable("customers", {
  columns: ["name", "email", "password", "cartData", "birthday", "createdAt", "phone"],
  json: ["cartData"],
  hidden: ["password"],
});

export const orders = defineTable("orders", {
  columns: [
    "userId", "items", "subtotal", "discount", "couponCode", "pointsRedeemed", "amount", "note",
    "address", "status", "date", "payment", "paymentMethod", "paymentId", "razorpayOrderId", "branchId", "tax", "deliveryCharge",
  ],
  json: ["items", "address"],
});

export const bookings = defineTable("bookings", {
  columns: [
    "name", "email", "phone", "date", "time", "guests", "tableId", "tableNumber", "tableName", "occasion",
    "specialRequests", "status", "preOrderedItems", "preOrderTotal", "hasPreOrder", "preOrderPayment",
    "paymentId", "razorpayOrderId", "paymentStatus", "createdAt", "branchId", "customerId", "startsAt", "endsAt",
    "source", "advancePaid", "advanceMethod", "seatedAt", "billId",
  ],
  json: ["preOrderedItems"],
});

export const dineBills = defineTable("dine_bills", {
  columns: [
    "tableId", "tableNumber", "status", "phone", "receiptToken", "paidAt", "ratingDueAt", "ratingAskedAt",
    "rating", "comment", "ratedAt", "createdAt", "branchId", "orderNumber", "channel", "orderType", "stage",
    "total", "invoiceNumber", "webOrderId", "customerId",
  ],
});

export const dinePayments = defineTable("dine_payments", {
  columns: [
    "billId", "amount", "tip", "method", "status", "phone", "razorpayOrderId", "paymentId", "paidAt", "createdAt",
    "branchId", "reference",
  ],
});

export const dineOrders = defineTable("dine_orders", {
  columns: [
    "billId", "tableId", "tableNumber", "items", "note", "total", "status", "readyInMinutes", "requestId",
    "createdAt", "branchId", "kotNumber", "source",
  ],
  json: ["items"],
});

export const waiterCalls = defineTable("waiter_calls", {
  columns: ["tableId", "tableNumber", "status", "createdAt", "branchId", "reason"],
});

export const messages = defineTable("messages", {
  columns: ["type", "name", "phone", "email", "subject", "message", "eventDate", "guests", "status", "createdAt", "branchId"],
});

export const jobRuns = defineTable("job_runs", { columns: ["ranAt"] });
