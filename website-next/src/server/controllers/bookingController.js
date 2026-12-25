import { query, whenSaved, withTransaction } from "../config/db.js";
import { between, not, oneOf } from "../db/defineTable.js";
import { bookings, diningTables } from "../db/tables.js";
import { audit } from "../erp/http.ts";
import { bookingTimes } from "../erp/reservations.ts";
import { customerByPhone } from "../erp/orders.ts";
import { notify } from "../services/whatsapp.js";
import { priceOrder } from "../services/pricing.js";
import { UserError } from "../utils/UserError.js";
import { createLimiter } from "../utils/rateLimit.js";
import { localDateKey, wholeDay } from "../utils/time.js";
import { TIME_SLOTS } from "../../utils/timeSlots.js";

const ACTIVE = oneOf(['Pending', 'Confirmed', 'Seated']);

/** Set the table free again unless someone else has it booked today. */
async function releaseTable(booking) {
    if (!booking.tableId) return;
    const others = await bookings.count({
        _id: not(booking._id), tableId: booking.tableId, date: between(...wholeDay()), status: ACTIVE
    });
    if (others === 0) await diningTables.update({ _id: booking.tableId, status: 'reserved' }, { status: 'available' });
}

const text = (value, max) => String(value ?? "").trim().slice(0, max);

/** The guest's own details, checked. */
function readBooking(body) {
    const details = {
        name: text(body.name, 100),
        email: text(body.email, 150),
        phone: text(body.phone, 30),
        time: text(body.time, 20),
        guests: text(body.guests, 5),
        occasion: text(body.occasion, 100),
        specialRequests: text(body.specialRequests, 1000)
    };
    const date = text(body.date, 10);
    if (!details.name || !details.email || !details.phone || !date || !details.time || !details.guests) {
        throw new UserError("Please fill all required fields");
    }
    if (!/^\S+@\S+\.\S+$/.test(details.email)) throw new UserError("Please check the email address.");
    if (details.phone.replace(/\D/g, "").length < 10) throw new UserError("Please check the phone number.");
    const day = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : NaN);
    // 31 February would quietly become 3 March
    if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date || date < localDateKey()) {
        throw new UserError("Please choose a date from today on.");
    }
    if (!TIME_SLOTS.includes(details.time)) throw new UserError("Please choose one of the booking times.");
    if (!/^([1-9]|10|10\+)$/.test(details.guests)) throw new UserError("Please check the number of guests.");
    return { ...details, date: day };
}

// Create a new booking
const createBooking = async (req, res) => {
    try {
        const details = readBooking(req.body);
        const { tableId, preOrderedItems } = req.body;
        const hasPreOrder = Array.isArray(preOrderedItems) && preOrderedItems.length > 0;
        // Prices always come from the menu, never from the browser
        const preOrder = hasPreOrder ? await priceOrder({ items: preOrderedItems }) : null;

        const booking = await withTransaction(async () => {
            let table = null;
            const times = await bookingTimes(req.body.date, details.time);
            if (tableId) {
                // Holds the table, so two guests booking it at the same moment take turns
                await query("select id from coterie.dining_tables where id = $1 for update", [String(tableId)]);
                table = await diningTables.findOne({ _id: String(tableId), isActive: true });
                if (!table) throw new UserError("This table is no longer available");
                if (table.capacity < parseInt(details.guests)) throw new UserError("This table is too small for your group.");
                // Only a booking for today changes how the table looks right now. The database refuses overlapping ones.
                if (req.body.date === localDateKey() && table.status === "available") {
                    await diningTables.updateById(table._id, { status: "reserved" });
                }
            }
            return bookings.create({
                ...details,
                ...times,
                branchId: table?.branchId ?? "main",
                customerId: (await customerByPhone(details.phone, details.name))?.id ?? null,
                tableId: table?._id ?? null,
                tableNumber: table?.tableNumber ?? "",
                tableName: table?.tableName ?? "",
                status: "Pending",
                preOrderedItems: preOrder?.lines ?? [],
                preOrderTotal: preOrder?.subtotal ?? 0,
                hasPreOrder
            });
        });

        res.json({
            success: true,
            message: hasPreOrder ? "Table booked with food pre-order!" : "Table booked successfully!",
            bookingId: booking._id,
            hasPreOrder,
            tableNumber: booking.tableNumber
        });
    } catch (error) {
        if (error instanceof UserError || error.code === "23P01") return res.json({ success: false, message: error.message });
        console.error("Error creating booking:", error);
        res.json({ success: false, message: "Could not book the table. Please try again." });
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

        if (!['Pending', 'Confirmed', 'Seated', 'Completed', 'Cancelled', 'No Show'].includes(status)) {
            return res.json({ success: false, message: "Invalid status" });
        }
        const updatedBooking = await bookings.updateById(bookingId, { status });
        if (status === 'Confirmed' && booking.status !== 'Confirmed') {
            whenSaved(() => notify.bookingConfirmed(booking.phone, booking.name, booking.date.toISOString().slice(0, 10), booking.time));
        }

        // Update table status based on booking status
        if (['Completed', 'Cancelled', 'No Show'].includes(status)) {
            await releaseTable(booking);
        } else if (status === 'Confirmed' && booking.tableId && booking.date.toISOString().slice(0, 10) === localDateKey()) {
            await diningTables.update({ _id: booking.tableId, status: 'available' }, { status: 'reserved' });
        }

        console.log("Booking status updated:", bookingId, "->", status);
        res.json({ success: true, message: "Booking status updated", data: updatedBooking });
    } catch (error) {
        console.error("Error updating booking status:", error);
        res.json({ success: false, message: error.code === "23P01" ? error.message : "Could not save. Please try again." });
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
        await audit(req.staff, "Deleted a booking", "booking", bookingId, { name: deletedBooking.name, date: deletedBooking.date, time: deletedBooking.time });

        console.log("Booking deleted:", bookingId);
        res.json({ success: true, message: "Booking deleted successfully" });
    } catch (error) {
        console.error("Error deleting booking:", error);
        res.json({ success: false, message: error.message });
    }
};

/** Email and phone must both belong to the booking, so knowing only one of them shows nothing. */
async function findGuestBookings({ email, phone }) {
    const digits = String(phone ?? "").replace(/\D/g, "").slice(-10);
    if (!String(email ?? "").trim() || digits.length < 10) {
        throw new UserError("Please enter the email and the phone number you booked with.");
    }
    const { rows } = await query(
        `select id from coterie.bookings
          where lower(email) = lower($1) and right(regexp_replace(phone, '\\D', '', 'g'), 10) = $2`,
        [String(email).trim(), digits]
    );
    return rows.length ? bookings.find({ _id: oneOf(rows.map(({ id }) => id)) }, { orderBy: "created_at desc" }) : [];
}

const tooMany = createLimiter(30, 10 * 60 * 1000);

// Get a guest's own bookings
const getUserBookings = async (req, res) => {
    try {
        if (tooMany(req.ip)) throw new UserError("Too many tries. Please wait 10 minutes or call us.");
        res.json({ success: true, data: await findGuestBookings(req.body) });
    } catch (error) {
        if (error instanceof UserError) return res.json({ success: false, message: error.message });
        console.error("Error fetching user bookings:", error);
        res.json({ success: false, message: "Could not load your bookings. Please try again." });
    }
};

// Cancel booking by user
const cancelUserBooking = async (req, res) => {
    try {
        if (tooMany(req.ip)) throw new UserError("Too many tries. Please wait 10 minutes or call us.");
        const bookingId = String(req.body.bookingId ?? "");
        const booking = (await findGuestBookings(req.body)).find(({ _id }) => _id === bookingId);
        if (!booking) throw new UserError("Booking not found");

        // Only allow cancellation of pending or confirmed bookings
        if (booking.status === 'Completed' || booking.status === 'Cancelled') {
            return res.json({ success: false, message: `Cannot cancel a ${booking.status.toLowerCase()} booking` });
        }

        await bookings.updateById(booking._id, { status: 'Cancelled' });
        await releaseTable(booking);

        console.log("Booking cancelled by user:", bookingId);
        res.json({ success: true, message: "Booking cancelled successfully" });
    } catch (error) {
        if (error instanceof UserError) return res.json({ success: false, message: error.message });
        console.error("Error cancelling booking:", error);
        res.json({ success: false, message: "Could not cancel the booking. Please try again." });
    }
};

export { createBooking, listBookings, updateBookingStatus, deleteBooking, getUserBookings, cancelUserBooking };

