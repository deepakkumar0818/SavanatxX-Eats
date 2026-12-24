import { unstable_cache } from 'next/cache';
import { foods } from '../server/db/tables.js';
import { publicDish } from '../server/services/menu.js';

// Kept for a minute, so the database is not asked again for every visitor
const loadMenu = unstable_cache(
  async () => JSON.parse(JSON.stringify((await foods.find({}, { orderBy: 'created_at, id' })).map(publicDish))),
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
