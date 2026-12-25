import { oneOf } from "../db/defineTable.js";
import { foods } from "../db/tables.js";
import { calculateBill } from "../erp/money.ts";
import { getLoyalty, happyHour, findCoupon } from "../erp/offers.ts";
import { getSettings, taxRate } from "../erp/settings.ts";
import { UserError } from "../utils/UserError.js";

export { getLoyalty };

const money = (value) => Math.round(value * 100) / 100;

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
 * Works out what a website order costs. Prices come from the menu, never from the browser.
 * A coupon that cannot be used throws, unless lenient is set: then it is left out and couponError says why.
 */
export async function priceOrder({ userId, items, couponCode, usePoints, lenient = false, delivery = false }) {
    const quantities = readItems(items);
    const dishes = await foods.find({ _id: oneOf([...quantities.keys()]) }, { orderBy: "created_at, id" });
    if (dishes.length !== quantities.size && !lenient) {
        throw new UserError("A dish in your cart is no longer on the menu. Please refresh the page.");
    }
    if (!lenient) {
        const soldOut = dishes.find((dish) => dish.status !== "available" || (dish.stock !== null && dish.stock < quantities.get(dish._id)));
        if (soldOut) throw new UserError(`${soldOut.name} is not available right now. Please remove it from your cart.`);
        const choices = dishes.find((dish) => dish.options.some((group) => group.required));
        if (choices) throw new UserError(`${choices.name} has choices to make. Please order it at your table or by phone.`);
    }

    const settings = await getSettings("main");
    const { loyalty: rules } = settings;
    const lines = dishes.map(({ _id, name, price, image }) => ({ _id, name, price, image, quantity: quantities.get(_id) }));
    const subtotal = money(lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
    const loyalty = userId ? await getLoyalty(userId) : null;

    let discount = 0;
    let discountLabel = "";
    let couponError = "";
    let appliedCode = "";
    const code = String(couponCode || "").trim().toUpperCase().slice(0, 30);
    if (code) {
        try {
            discount = (await findCoupon(code, subtotal, userId)).discount;
            appliedCode = code;
            discountLabel = `Coupon ${code}`;
        } catch (error) {
            if (!lenient || !(error instanceof UserError)) throw error;
            couponError = error.message;
        }
    }
    if (!appliedCode) {
        // The better of member discount and happy hour
        const offer = await happyHour(subtotal);
        const member = loyalty?.level.percent ? money(subtotal * loyalty.level.percent / 100) : 0;
        if (offer && offer.discount > member) {
            ({ discount, code: appliedCode, title: discountLabel } = offer);
        } else if (member) {
            discount = member;
            discountLabel = `${loyalty.level.name} member discount`;
        }
    }

    const mostPoints = Math.floor(Math.max(Math.min(subtotal * rules.maxShare, subtotal - discount), 0) / rules.pointValue);
    const possible = Math.min(loyalty?.points ?? 0, mostPoints);
    const usablePoints = possible >= rules.minPoints ? possible : 0;
    const pointsRedeemed = usePoints ? usablePoints : 0;
    const pointsDiscount = money(pointsRedeemed * rules.pointValue);

    const { charge, freeAbove } = settings.delivery;
    const deliveryCharge = delivery && subtotal > 0 && !(freeAbove > 0 && subtotal - discount >= freeAbove) ? charge : 0;
    const { tax, total } = calculateBill(
        dishes.map((dish) => ({ quantity: quantities.get(dish._id), unitPrice: dish.price, taxRate: taxRate(settings, dish.taxRate) })),
        {
            discountFlat: discount, pointsDiscount, deliveryCharge,
            chargesTaxRate: taxRate(settings), pricesIncludeTax: settings.tax.pricesIncludeTax
        }
    );

    return {
        lines, subtotal, discount, discountLabel, couponCode: appliedCode, couponError,
        points: loyalty?.points ?? 0, usablePoints, pointsRedeemed, pointsDiscount,
        deliveryCharge, tax, taxIncluded: settings.tax.pricesIncludeTax, total,
        pointsToEarn: Math.floor(total / 100 * rules.pointsPer100)
    };
}
