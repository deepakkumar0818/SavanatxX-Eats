import express from "express";
import { 
    createBooking, 
    listBookings, 
    updateBookingStatus, 
    deleteBooking, 
    getUserBookings,
    cancelUserBooking
} from "../controllers/bookingController.js";
import {
    createPreOrderPayment,
    verifyPreOrderPayment,
    getRazorpayKey
} from "../controllers/bookingPaymentController.js";

import adminAuth from "../middleware/adminAuth.js";

const bookingRouter = express.Router();

// Create a new booking (public)
bookingRouter.post("/create", createBooking);

// Get all bookings (admin)
bookingRouter.get("/list", adminAuth, listBookings);

// Update booking status (admin)
bookingRouter.post("/status", adminAuth, updateBookingStatus);

// Delete a booking (admin)
bookingRouter.post("/delete", adminAuth, deleteBooking);

// A guest's own bookings, by email and phone together
bookingRouter.post("/user-bookings", getUserBookings);

// Cancel booking by user
bookingRouter.post("/cancel", cancelUserBooking);

// Payment routes
bookingRouter.get("/payment/key", getRazorpayKey);
bookingRouter.post("/payment/create", createPreOrderPayment);
bookingRouter.post("/payment/verify", verifyPreOrderPayment);

export default bookingRouter;

