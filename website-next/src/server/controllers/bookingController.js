import { between, not, oneOf } from "../db/defineTable.js";
import { bookings, diningTables } from "../db/tables.js";
import { wholeDay } from "../utils/time.js";

const ACTIVE = oneOf(['Pending', 'Confirmed']);

/** Set the table free again unless someone else has it booked today. */
async function releaseTable(booking) {
    if (!booking.tableId) return;
    const others = await bookings.count({
        _id: not(booking._id), tableId: booking.tableId, date: between(...wholeDay()), status: ACTIVE
    });
    if (others === 0) await diningTables.updateById(booking.tableId, { status: 'available' });
}

// Create a new booking
const createBooking = async (req, res) => {
    try {
        const { name, email, phone, date, time, guests, occasion, specialRequests, preOrderedItems, preOrderTotal, tableId, tableNumber, tableName } = req.body;

        // Validate required fields
        if (!name || !email || !phone || !date || !time || !guests) {
            return res.json({ success: false, message: "Please fill all required fields" });
        }

        // Check if table is already booked for this date/time
        if (tableId) {
            if (!(await diningTables.findById(tableId))) {
                return res.json({ success: false, message: "This table is no longer available" });
            }
            const existingBooking = await bookings.findOne({
                tableId: String(tableId), date: between(...wholeDay(date)), time: String(time), status: ACTIVE
            });

            if (existingBooking) {
                return res.json({ success: false, message: "This table is already booked for the selected date and time" });
            }
        }

        // Check if there are pre-ordered items
        const hasPreOrder = preOrderedItems && preOrderedItems.length > 0;

        // Create new booking
        const newBooking = await bookings.create({
            name,
            email,
            phone,
            date: new Date(date),
            time,
            guests,
            tableId: tableId || null,
            tableNumber: tableNumber || '',
            tableName: tableName || '',
            occasion: occasion || '',
            specialRequests: specialRequests || '',
            status: 'Pending',
            preOrderedItems: preOrderedItems || [],
            preOrderTotal: preOrderTotal || 0,
            hasPreOrder: hasPreOrder
        });

        // Update table status to reserved if table was selected
        if (tableId) {
            await diningTables.updateById(tableId, { status: 'reserved' });
            console.log(`Table ${tableNumber} marked as reserved`);
        }

        console.log("New booking created:", newBooking._id, tableNumber ? `Table: ${tableNumber}` : '', hasPreOrder ? `with ${preOrderedItems.length} pre-ordered items` : '');

        res.json({ 
            success: true, 
            message: hasPreOrder ? "Table booked with food pre-order!" : "Table booked successfully!", 
            bookingId: newBooking._id,
            hasPreOrder: hasPreOrder,
            tableNumber: tableNumber
        });
    } catch (error) {
        console.error("Error creating booking:", error);
        res.json({ success: false, message: error.message });
    }
};

// Get all bookings (for admin)
const listBookings = async (req, res) => {
    try {
        const all = await bookings.find({}, { orderBy: "created_at desc" });
        res.json({ success: true, data: all });
    } catch (error) {
        console.error("Error fetching bookings:", error);
        res.json({ success: false, message: error.message });
    }
};

// Update booking status (for admin)
const updateBookingStatus = async (req, res) => {
    try {
        const { bookingId, status } = req.body;

        if (!bookingId || !status) {
            return res.json({ success: false, message: "Booking ID and status are required" });
        }

        // Get the booking first to check for table
        const booking = await bookings.findById(bookingId);
        if (!booking) {
            return res.json({ success: false, message: "Booking not found" });
        }

        const updatedBooking = await bookings.updateById(bookingId, { status });

        // Update table status based on booking status
        if (status === 'Completed' || status === 'Cancelled') {
            await releaseTable(booking);
        } else if (status === 'Confirmed' && booking.tableId) {
            await diningTables.updateById(booking.tableId, { status: 'reserved' });
        }

        console.log("Booking status updated:", bookingId, "->", status);
        res.json({ success: true, message: "Booking status updated", data: updatedBooking });
    } catch (error) {
        console.error("Error updating booking status:", error);
        res.json({ success: false, message: error.message });
    }
};

// Delete a booking (for admin)
const deleteBooking = async (req, res) => {
    try {
        const { bookingId } = req.body;

        if (!bookingId) {
            return res.json({ success: false, message: "Booking ID is required" });
        }

        const deletedBooking = await bookings.removeById(bookingId);
        if (!deletedBooking) {
            return res.json({ success: false, message: "Booking not found" });
        }
        await releaseTable(deletedBooking);

        console.log("Booking deleted:", bookingId);
        res.json({ success: true, message: "Booking deleted successfully" });
    } catch (error) {
        console.error("Error deleting booking:", error);
        res.json({ success: false, message: error.message });
    }
};

// Get booking by ID
const getBooking = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await bookings.findById(bookingId);

        if (!booking) {
            return res.json({ success: false, message: "Booking not found" });
        }

        res.json({ success: true, data: booking });
    } catch (error) {
        console.error("Error fetching booking:", error);
        res.json({ success: false, message: error.message });
    }
};

// Get bookings by date (for checking availability)
const getBookingsByDate = async (req, res) => {
    try {
        const { date } = req.query;
        
        if (!date) {
            return res.json({ success: false, message: "Date is required" });
        }

        const sameDay = await bookings.find({ date: between(...wholeDay(date)), status: not('Cancelled') });
        res.json({ success: true, data: sameDay });
    } catch (error) {
        console.error("Error fetching bookings by date:", error);
        res.json({ success: false, message: error.message });
    }
};

// Get user's bookings by email or phone
const getUserBookings = async (req, res) => {
    try {
        const { email, phone } = req.body;
        
        if (!email && !phone) {
            return res.json({ success: false, message: "Email or phone is required" });
        }

        // Search by email OR phone
        const byEmail = email ? await bookings.find({ email: String(email) }) : [];
        const byPhone = phone ? await bookings.find({ phone: String(phone) }) : [];
        const found = [...new Map([...byEmail, ...byPhone].map((b) => [b._id, b])).values()];
        found.sort((a, b) => b.createdAt - a.createdAt);
        res.json({ success: true, data: found });
    } catch (error) {
        console.error("Error fetching user bookings:", error);
        res.json({ success: false, message: error.message });
    }
};

// Cancel booking by user
const cancelUserBooking = async (req, res) => {
    try {
        const { bookingId, email } = req.body;

        if (!bookingId || !email) {
            return res.json({ success: false, message: "Booking ID and email are required" });
        }

        // Find booking and verify it belongs to the user
        const booking = await bookings.findOne({ _id: String(bookingId), email: String(email) });

        if (!booking) {
            return res.json({ success: false, message: "Booking not found or unauthorized" });
        }

        // Only allow cancellation of pending or confirmed bookings
        if (booking.status === 'Completed' || booking.status === 'Cancelled') {
            return res.json({ success: false, message: `Cannot cancel a ${booking.status.toLowerCase()} booking` });
        }

        await bookings.updateById(booking._id, { status: 'Cancelled' });
        await releaseTable(booking);

        console.log("Booking cancelled by user:", bookingId);
        res.json({ success: true, message: "Booking cancelled successfully" });
    } catch (error) {
        console.error("Error cancelling booking:", error);
        res.json({ success: false, message: error.message });
    }
};

export { createBooking, listBookings, updateBookingStatus, deleteBooking, getBooking, getBookingsByDate, getUserBookings, cancelUserBooking };

