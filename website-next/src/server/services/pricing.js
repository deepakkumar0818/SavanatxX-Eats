import { query } from "../config/db.js";
import { COUPONS, LOYALTY } from "../config/offers.js";
import { oneOf } from "../db/defineTable.js";
import { customers, foods } from "../db/tables.js";
import { localDateKey } from "../utils/time.js";
import { UserError } from "../utils/UserError.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const money = (value) => Math.round(value * 100) / 100;

/** Points of one customer. Earned on delivered orders, used up by every order that was not abandoned. */
export async function getLoyalty(userId) {
    const { rows: [row] } = await query(
        `select coalesce(sum(floor(amount / 100 * $2)) filter (where status = 'Delivered'), 0) as earned,
                coalesce(sum(points_redeemed) filter (where status <> 'Payment Failed'), 0) as used
           from coterie.orders where user_id = $1`,
        [String(userId), LOYALTY.pointsPer100]
    );
    const level = LOYALTY.levels.findLast(({ from }) => row.earned >= from);
    const next = LOYALTY.levels.find(({ from }) => row.earned < from) || null;
    return { points: Math.max(row.earned - row.used, 0), earned: row.earned, level, next };
}

function isBirthdayWeek(birthday) {
    if (!birthday) return false;
    const today = Date.parse(localDateKey());
    const year = new Date(today).getUTCFullYear();
    // Next and last year too, for birthdays around New Year
    return [year - 1, year, year + 1].some((y) => {
        const day = Date.parse(`${y}-${birthday.slice(5)}`) || Date.parse(`${y}-02-28`);
        return Math.abs(day - today) <= 3 * DAY_MS;
    });
}

async function couponDiscount(code, subtotal, userId) {
    const coupon = COUPONS.find((c) => c.code === code);
    if (!coupon) throw new UserError("This coupon code is not valid.");
    if (coupon.minSubtotal && subtotal < coupon.minSubtotal) {
        throw new UserError(`${code} needs an order of ₹${coupon.minSubtotal} or more.`);
    }
    if (coupon.weekendOnly && ![0, 6].includes(new Date(localDateKey()).getUTCDay())) {
        throw new UserError(`${code} works on Saturdays and Sundays.`);
    }
    if (coupon.firstOrderOnly && userId) {
        const { rows } = await query(
            "select 1 from coterie.orders where user_id = $1 and status not in ('Payment Failed', 'Pending Payment') limit 1",
            [userId]
        );
        if (rows.length) throw new UserError(`${code} is for your first order only.`);
    }
    if (coupon.birthdayOnly) {
        if (!userId) throw new UserError(`Please sign in to use ${code}.`);
        const customer = await customers.findById(userId);
        if (!customer?.birthday) throw new UserError("Add your birthday in My Account to use this coupon.");
        if (!isBirthdayWeek(customer.birthday)) throw new UserError(`${code} works around your birthday.`);
    }
    const discount = coupon.amount ?? subtotal * coupon.percent / 100;
    return money(Math.min(discount, coupon.maxDiscount ?? Infinity, subtotal));
}

function readItems(rawItems) {
    if (!Array.isArray(rawItems) || !rawItems.length || rawItems.length > 60) {
        throw new UserError("Your cart is empty.");
    }
    const quantities = new Map();
    for (const item of rawItems) {
        const quantity = Number(item?.quantity);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
            throw new UserError("Please check the quantities in your cart.");
        }
        const id = String(item._id ?? "");
        quantities.set(id, (quantities.get(id) || 0) + quantity);
    }
    return quantities;
}

/**
 * Works out what an order costs. Prices come from the menu, never from the browser.
 * A coupon that cannot be used throws, unless lenient is set: then it is left out and couponError says why.
 */
export async function priceOrder({ userId, items, couponCode, usePoints, lenient = false }) {
    const quantities = readItems(items);
    const dishes = await foods.find({ _id: oneOf([...quantities.keys()]) }, { orderBy: "created_at, id" });
    if (dishes.length !== quantities.size && !lenient) {
        throw new UserError("A dish in your cart is no longer on the menu. Please refresh the page.");
    }
    const soldOut = dishes.find((dish) => dish.status !== "available");
    if (soldOut && !lenient) throw new UserError(`${soldOut.name} is not available right now. Please remove it from your cart.`);

    const lines = dishes.map(({ _id, name, price, image }) => ({ _id, name, price, image, quantity: quantities.get(_id) }));
    const subtotal = money(lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
    const loyalty = userId ? await getLoyalty(userId) : null;

    let discount = 0;
    let discountLabel = "";
    let couponError = "";
    const code = String(couponCode || "").trim().toUpperCase().slice(0, 30);
    let appliedCode = "";
    if (code) {
        try {
            discount = await couponDiscount(code, subtotal, userId);
            appliedCode = code;
            discountLabel = `Coupon ${code}`;
        } catch (error) {
            if (!lenient || !(error instanceof UserError)) throw error;
            couponError = error.message;
        }
    }
    if (!appliedCode && loyalty?.level.percent) {
        discount = money(subtotal * loyalty.level.percent / 100);
        discountLabel = `${loyalty.level.name} member discount`;
    }

    const mostPoints = Math.floor(Math.max(Math.min(subtotal * LOYALTY.maxShare, subtotal - discount), 0) / LOYALTY.pointValue);
    const usablePoints = Math.min(loyalty?.points ?? 0, mostPoints);
    const pointsRedeemed = usePoints ? usablePoints : 0;
    const pointsDiscount = money(pointsRedeemed * LOYALTY.pointValue);
    const total = money(subtotal - discount - pointsDiscount);

    return {
        lines, subtotal, discount, discountLabel, couponCode: appliedCode, couponError,
        points: loyalty?.points ?? 0, usablePoints, pointsRedeemed, pointsDiscount, total,
        pointsToEarn: Math.floor(total / 100 * LOYALTY.pointsPer100)
    };
}
