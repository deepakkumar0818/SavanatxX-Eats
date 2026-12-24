/**
 * Everything about the restaurant that visitors see, in one place.
 * Leave a value empty ('') and the website hides it.
 */
export const restaurant = {
  name: 'The Coterie House',
  phone: '+91 7705 050 571',
  email: 'deepakkumr2098@gmail.com',
  /** WhatsApp number with country code, digits only */
  whatsapp: '917705050571',
  /** For example: ['12 Main Road', 'City, State 560001']. Also used for the map. */
  address: ['3/2, Vikrant Khand, Near Mini Stadium', 'Gomti Nagar, Lucknow 226010'],
  /** Opening and closing hour (24-hour clock) for each day, starting with Sunday. 24 = midnight, null = closed. */
  hours: [[9, 24], [10, 23], [10, 23], [10, 23], [10, 23], [10, 23], [9, 24]],
  /** TODO: these open only the front page of each site. Put in your own pages, for example
   *  'https://www.instagram.com/yourpage'. Leave a value empty ('') to hide its icon. */
  social: {
    instagram: 'https://www.instagram.com/',
    facebook: 'https://www.facebook.com/',
    youtube: 'https://www.youtube.com/',
    linkedin: 'https://www.linkedin.com/',
  },
  /** Store links for the app. Without a link the badge says "Coming soon". */
  app: { googlePlay: '', appStore: '' },
  /** Shown in the white card on the home page. Keep these true. */
  stats: [
    { icon: 'star', value: '4.5', label: 'Rating' },
    { icon: 'message', value: '2,300+', label: 'Reviews' },
    { icon: 'clock', value: '25–30 min', label: 'Delivery' },
    { icon: 'smile', value: '15K+', label: 'Happy customers' },
    { icon: 'wallet', value: '₹500', label: 'For two' },
    { icon: 'calendar', value: '7 days', label: 'Open all week' },
  ],
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatHour = (hour) => {
  if (hour === 24 || hour === 0) return '12 AM';
  const suffix = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 || 12} ${suffix}`;
};

const formatRange = (range) => (range ? `${formatHour(range[0])} - ${formatHour(range[1])}` : 'Closed');

/** Opening hours as lines, with neighbouring days grouped: "Mon - Fri: 10 AM - 11 PM". */
export const openingHours = () => {
  const groups = [];
  for (const day of [1, 2, 3, 4, 5, 6, 0]) {
    const hours = formatRange(restaurant.hours[day]);
    const last = groups.at(-1);
    if (last?.hours === hours) last.to = day;
    else groups.push({ from: day, to: day, hours });
  }
  return groups.map(({ from, to, hours }) =>
    `${DAYS[from]}${from === to ? '' : ` - ${DAYS[to]}`}: ${hours}`);
};

/** "Open now, closes at 11 PM" or "Closed now", in Indian time wherever the visitor is. */
export const openStatus = (now = new Date()) => {
  const local = new Date(now.getTime() + 330 * 60000);
  const hour = local.getUTCHours() + local.getUTCMinutes() / 60;
  const range = restaurant.hours[local.getUTCDay()];
  if (range && hour >= range[0] && hour < range[1]) {
    return { open: true, text: `Open now • Closes at ${formatHour(range[1])}` };
  }
  if (range && hour < range[0]) return { open: false, text: `Closed now • Opens at ${formatHour(range[0])}` };
  return { open: false, text: 'Closed now' };
};

export const telLink = `tel:${restaurant.phone.replace(/[^\d+]/g, '')}`;

// The address only: with the name, Google shows a different business in Lucknow, "The Coterie Lawn and Stays"
export const mapUrl = restaurant.address.length
  ? `https://www.google.com/maps?q=${encodeURIComponent(restaurant.address.join(', '))}&output=embed`
  : '';

export const mapLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(restaurant.address.join(', '))}`;
