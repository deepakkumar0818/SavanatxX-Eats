import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restaurant } from '../src/config/restaurant.js';
import { LOYALTY } from '../src/server/config/offers.js';
import { calculateBill } from '../src/server/erp/money.ts';
import { publicDish } from '../src/server/services/menu.js';
import { DISH_CATEGORIES, categoryLabel, cleanCategory, isSameCategory } from '../src/utils/category.js';
import { TIME_SLOTS, bookingSlots } from '../src/utils/timeSlots.js';

test('booking times come from the settings, and the last one is 9:30 PM', () => {
  assert.equal(TIME_SLOTS[0], '11:00 AM');
  assert.equal(TIME_SLOTS.at(-1), '9:30 PM');
  assert.equal(TIME_SLOTS.length, 18);
  assert.deepEqual(bookingSlots({ sittings: [['12:00', '13:00']], stepMinutes: 60 }), ['12:00 PM', '1:00 PM']);
});

test('no booking time is after closing', () => {
  const last = Number(restaurant.booking.sittings.at(-1)[1].slice(0, 2));
  for (const day of restaurant.hours) if (day) assert.ok(last < day[1]);
});

test('every spelling of desserts is one category', () => {
  for (const name of ['Deserts', 'deserts ', 'Desert', 'Desserts']) {
    assert.equal(cleanCategory(name), 'Desserts');
    assert.equal(categoryLabel(name), 'Desserts');
    assert.ok(isSameCategory(name, 'Desserts'));
  }
  assert.equal(cleanCategory(' Pure Veg '), 'Pure Veg');
  assert.ok(DISH_CATEGORIES.every((name) => cleanCategory(name) === name));
});

test('visitors never get ratings, bestseller marks or offer labels that are not real', () => {
  const dish = { _id: '1', name: 'Dosa', price: 90, rating: 4.8, reviews: 200, isBestseller: true, offer: '15% OFF' };
  assert.deepEqual(publicDish(dish), { _id: '1', name: 'Dosa', price: 90 });
  assert.equal(dish.rating, 4.8);
});

test('loyalty levels start at 0 and go up', () => {
  assert.equal(LOYALTY.levels[0].from, 0);
  for (let n = 1; n < LOYALTY.levels.length; n++) assert.ok(LOYALTY.levels[n].from > LOYALTY.levels[n - 1].from);
});

test('a bill adds up: discount first, then GST, for prices without and with GST', () => {
  const items = [{ quantity: 2, unitPrice: 100, taxRate: 5 }];
  const plain = calculateBill(items, { discountFlat: 20 });
  assert.deepEqual([plain.subtotal, plain.discount, plain.tax, plain.total], [200, 20, 9, 189]);
  const included = calculateBill([{ quantity: 1, unitPrice: 105, taxRate: 5 }], { pricesIncludeTax: true });
  assert.deepEqual([included.tax, included.total], [5, 105]);
});

test('social links are empty or a real page, never only the front page', () => {
  for (const link of Object.values(restaurant.social)) {
    if (link) assert.ok(new URL(link).pathname.length > 1, link);
  }
});
