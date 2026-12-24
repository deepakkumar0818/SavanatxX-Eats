const ALIASES = { desert: 'desserts', deserts: 'desserts', dessert: 'desserts', sandwich: 'sandwiches' };

// Dishes have been saved with different spellings of the same category
// ("Deserts" / "Desserts", "Pure Veg" / "Pure veg"), so compare a normalized key.
const categoryKey = (category) => {
  const key = String(category ?? '').trim().toLowerCase();
  return ALIASES[key] ?? key;
};

/** The categories shown with a picture, in this order. */
export const CATEGORIES = [
  'Breakfast', 'Salad', 'Rolls', 'Starters', 'Main Course', 'Pasta',
  'Pizza', 'Burgers', 'Desserts', 'Beverages', 'Sandwiches', 'Noodles',
].map((name) => ({ name, image: `/images/site/categories/${name.toLowerCase().replace(' ', '-')}.webp` }));

/** Every category staff can choose for a dish, as it is saved. */
export const DISH_CATEGORIES = [
  'Breakfast', 'Starters', 'Main Course', 'Pizza', 'Burgers', 'Beverages', 'Salad', 'Rolls',
  'Desserts', 'Sandwich', 'Cake', 'Pure Veg', 'Pasta', 'Noodles',
];

/** The spelling to save: "Deserts" becomes "Desserts". */
export const cleanCategory = (category) =>
  (categoryKey(category) === 'desserts' ? 'Desserts' : String(category ?? '').trim());

export const categoryLink = (name) => `/menu?category=${encodeURIComponent(name)}`;

export const isSameCategory = (a, b) => categoryKey(a) === categoryKey(b);

export const categoryLabel = (category) =>
  CATEGORIES.find(({ name }) => isSameCategory(name, category))?.name ?? String(category ?? '').trim();

/** Unique categories of the given dishes, treating spelling variants as one. */
export const uniqueCategories = (dishes) => {
  const seen = new Map();
  dishes.forEach(({ category }) => {
    const key = categoryKey(category);
    if (key && !seen.has(key)) seen.set(key, category);
  });
  return [...seen.values()];
};
