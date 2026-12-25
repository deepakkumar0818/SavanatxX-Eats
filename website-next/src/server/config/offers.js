/**
 * Starting rules of the loyalty programme. The owner changes them under Settings in the staff screens.
 * Coupons are kept in the database: staff screens, Offers.
 */
export const LOYALTY = {
    /** Points for every ₹100 paid. Added when the order is delivered. */
    pointsPer100: 10,
    /** What one point is worth in rupees. */
    pointValue: 0.5,
    /** Points can pay for at most this part of the dishes. */
    maxShare: 0.5,
    /** A guest needs at least this many points to use them. 0: any number. */
    minPoints: 0,
    /** For the customer who invited somebody, when that guest pays the first bill. 0: no reward. */
    referralPoints: 0,
    /** Reached by the points earned in total. The discount applies by itself when no coupon is used. */
    levels: [
        { name: "Silver", from: 0, percent: 0 },
        { name: "Gold", from: 1000, percent: 5 },
        { name: "Platinum", from: 3000, percent: 10 }
    ]
};
