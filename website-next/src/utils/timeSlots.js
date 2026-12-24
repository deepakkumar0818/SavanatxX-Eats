import { restaurant } from '../config/restaurant.js';

const toMinutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));

const label = (minutes) => {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};

/** Every time from the first to the last booking of each sitting: "11:00 AM", "11:30 AM"... */
export const bookingSlots = ({ sittings, stepMinutes }) =>
  sittings.flatMap(([first, last]) => {
    const slots = [];
    for (let time = toMinutes(first); time <= toMinutes(last); time += stepMinutes) slots.push(label(time));
    return slots;
  });

/** Times guests can reserve a table for. Change them in config/restaurant.js. */
export const TIME_SLOTS = bookingSlots(restaurant.booking);

/** Today's date in the visitor's timezone, as a date field needs it. */
export const localToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
