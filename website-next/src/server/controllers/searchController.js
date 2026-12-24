import { query } from "../config/db.js";

const LIMIT = 10;

/** Staff search over dishes, delivery orders, table orders, tables and bookings. */
export const search = async (req, res) => {
    try {
        const text = String(req.query.q ?? "").trim().replace(/^#/, "").slice(0, 60);
        if (!text) return res.json({ success: false, message: "Type something to search for." });

        // % and _ mean "anything" to the database, so they are searched for as plain characters
        const like = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
        // "+91 98765 43210" finds 9876543210; short numbers are not treated as part of a phone number
        const digits = /^[\d\s()+-]+$/.test(text) ? text.replace(/\D/g, "").slice(-10) : "";
        const phone = digits.length >= 4 ? `%${digits}%` : null;
        const table = text.replace(/^table\s*/i, "") || text;

        const [dishes, orders, tableOrders, tables, bookings] = await Promise.all([
            query(
                `select id as "_id", name, category, price, status from coterie.foods
                  where name ilike $1 or category ilike $1 or description ilike $1
                  order by (name ilike $1) desc, name limit ${LIMIT}`, [like]),
            query(
                `select id as "_id", concat_ws(' ', address ->> 'firstName', address ->> 'lastName') as name,
                        address ->> 'phone' as phone, amount, status, date
                   from coterie.orders
                  where id ilike $1 or address ->> 'email' ilike $1
                     or concat_ws(' ', address ->> 'firstName', address ->> 'lastName') ilike $1
                     or regexp_replace(address ->> 'phone', '\\D', '', 'g') like $2
                  order by date desc limit ${LIMIT}`, [like, phone]),
            query(
                `select id as "_id", table_number as "tableNumber", total, status, created_at as date
                   from coterie.dine_orders where id ilike $1 or lower(table_number) = lower($2)
                  order by created_at desc limit ${LIMIT}`, [like, table]),
            query(
                `select id as "_id", table_number as "tableNumber", table_name as "tableName", capacity, status
                   from coterie.dining_tables
                  where table_name ilike $1 or location ilike $1 or lower(table_number) = lower($2)
                  order by length(table_number), table_number limit ${LIMIT}`, [like, table]),
            query(
                `select id as "_id", name, phone, date, time, guests, table_number as "tableNumber", status
                   from coterie.bookings
                  where id ilike $1 or name ilike $1 or email ilike $1
                     or regexp_replace(phone, '\\D', '', 'g') like $2
                  order by date desc limit ${LIMIT}`, [like, phone])
        ]);
        res.json({
            success: true,
            dishes: dishes.rows, orders: orders.rows, tableOrders: tableOrders.rows,
            tables: tables.rows, bookings: bookings.rows
        });
    } catch (error) {
        console.error("Search:", error);
        res.status(500).json({ success: false, message: "Search did not work. Please try again." });
    }
};
