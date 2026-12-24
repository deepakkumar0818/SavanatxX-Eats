import { query, withTransaction } from "../config/db.js";
import { customers } from "../db/tables.js";

/** Changes the count of one dish in a single step, so quick taps are never lost. */
async function changeCart(req, res, change, message) {
    try {
        const itemId = String(req.body.itemId ?? "");
        if (!itemId) return res.json({ success: false, message: "Dish not found" });

        const { rowCount } = await query(
            `update coterie.customers
                set cart_data = jsonb_set(
                    cart_data, array[$2], to_jsonb(greatest(coalesce((cart_data ->> $2)::int, 0) + $3, 0)))
              where id = $1`,
            [req.body.userId, itemId, change]
        );
        if (!rowCount) return res.json({ success: false, message: "Please log in again." });
        res.json({ success: true, message });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
}

const addToCart = (req, res) => changeCart(req, res, 1, "Item added to cart successfully");

const removeFromCart = (req, res) => changeCart(req, res, -1, "Item removed from the cart successfully");

//get cart items
const getCart = async (req, res) => {
    try {
        const customer = await customers.findById(req.body.userId);
        if (!customer) return res.json({ success: false, message: "Please log in again." });
        res.json({ success: true, cartData: customer.cartData });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

/** Adds what a visitor picked before signing in to the cart saved in their account. */
const mergeCart = async (req, res) => {
    try {
        const picked = Object.entries(req.body.items ?? {})
            .filter(([, quantity]) => Number.isInteger(quantity) && quantity > 0 && quantity <= 50)
            .slice(0, 60);
        const cartData = await withTransaction(async () => {
            await query("select 1 from coterie.customers where id = $1 for update", [req.userId]);
            const customer = await customers.findById(req.userId);
            if (!customer) return null;
            const cart = { ...customer.cartData };
            for (const [id, quantity] of picked) cart[id] = Math.min((cart[id] || 0) + quantity, 50);
            await customers.updateById(req.userId, { cartData: cart });
            return cart;
        });
        if (!cartData) return res.json({ success: false, message: "Please log in again." });
        res.json({ success: true, cartData });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Could not save your cart." });
    }
};

/** Takes a dish out of the cart, whatever its quantity. */
const deleteFromCart = async (req, res) => {
    try {
        await query("update coterie.customers set cart_data = cart_data - $2::text where id = $1", [req.userId, String(req.body.itemId ?? "")]);
        res.json({ success: true, message: "Item removed from the cart successfully" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Could not update your cart." });
    }
};

export { addToCart, removeFromCart, getCart, mergeCart, deleteFromCart };
