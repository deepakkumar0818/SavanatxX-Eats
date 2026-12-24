/**
 * Every price rule for website orders, in one place. The website shows these, and the server applies them.
 * Restart the website after changing anything here.
 */

/**
 * percent or amount: the discount. maxDiscount: the most it can take off, in rupees (leave out for no limit).
 * minSubtotal: smallest order. firstOrderOnly, weekendOnly, birthdayOnly: who can use it and when.
 */
export const COUPONS = [
    { code: "WELCOME50", title: "50% off your first order", text: "For new customers", percent: 50, firstOrderOnly: true },
    { code: "WEEKEND10", title: "Weekend special: 10% off", text: "Every Saturday and Sunday", percent: 10, weekendOnly: true },
    { code: "COMBO100", title: "₹100 off combo orders", text: "On orders of ₹799 or more", amount: 100, minSubtotal: 799 },
    { code: "BIRTHDAY20", title: "20% off for your birthday", text: "For members, 3 days before to 3 days after", percent: 20, birthdayOnly: true }
];

export const LOYALTY = {
    /** Points for every ₹100 paid. Added when the order is delivered. */
    pointsPer100: 10,
    /** What one point is worth in rupees. */
    pointValue: 0.5,
    /** Points can pay for at most this part of the dishes. */
    maxShare: 0.5,
    /** Reached by the points earned in total. The discount applies by itself when no coupon is used. */
    levels: [
        { name: "Silver", from: 0, percent: 0 },
        { name: "Gold", from: 1000, percent: 5 },
        { name: "Platinum", from: 3000, percent: 10 }
    ]
};

/** What the website shows. The rules above stay on the server. */
export const OFFERS = {
    coupons: COUPONS.map(({ code, title, text }) => ({ code, title, text })),
    loyalty: LOYALTY
};
