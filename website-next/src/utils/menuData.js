import { unstable_cache } from 'next/cache';
import { LOYALTY } from '../server/config/offers.js';
import { foods } from '../server/db/tables.js';
import { publicOffers } from '../server/erp/offers.ts';
import { onWebsite, publicDish } from '../server/services/menu.js';

// Kept for a minute, so the database is not asked again for every visitor
const loadMenu = unstable_cache(
  async () => JSON.parse(JSON.stringify((await foods.find({}, { orderBy: 'created_at, id' })).filter(onWebsite).map(publicDish))),
  ['menu-2'],
  { revalidate: 60 },
);

/** The menu for pages prepared on the server, so visitors and search engines get it at once. [] without a database. */
export async function getMenu() {
  try {
    return await loadMenu();
  } catch (error) {
    console.error('Could not load the menu:', error.message);
    return [];
  }
}

const loadOffers = unstable_cache(async () => JSON.parse(JSON.stringify(await publicOffers())), ['offers'], { revalidate: 60 });

/** Coupons and loyalty rules from the staff screens. No coupons without a database. */
export async function getOffers() {
  try {
    return await loadOffers();
  } catch (error) {
    console.error('Could not load the offers:', error.message);
    return { coupons: [], loyalty: LOYALTY };
  }
}
