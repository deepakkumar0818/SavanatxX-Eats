/**
 * What visitors may see of a dish.
 * Ratings, review counts, bestseller marks and offer labels came with the demo menu: nobody gave those ratings and
 * no price is lowered by the labels. So they stay on the server until they are worked out from real orders.
 * The website shows each of them again by itself as soon as it is sent.
 */
export function publicDish(dish) {
    const shown = { ...dish };
    for (const field of ["rating", "reviews", "isBestseller", "offer"]) delete shown[field];
    return shown;
}

/** Dishes of another branch are only on the menu of that branch. */
export const onWebsite = (dish) => !dish.branchId || dish.branchId === "main";
