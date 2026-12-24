const image = (file) => `/images/site/gallery/${file}.webp`;

/** Blog posts, newest first. Each section has a heading (optional) and paragraphs. */
export const POSTS = [
  {
    slug: 'must-try-dishes',
    title: '5 Must-Try Dishes at The Coterie House',
    date: '2026-12-20',
    image: image('curries'),
    imageAlt: 'Two curries with fresh coriander',
    summary: 'First visit? Start with these five plates, from a crisp samosa to a slow, buttery curry.',
    sections: [
      { text: ['A long menu is a nice problem to have, but it can make a first visit slow. If you would rather eat than decide, begin here.'] },
      { heading: '1. Punjabi Samosa', text: ['Crisp outside, soft and spiced inside. Order it for the table while you read the rest of the menu.'] },
      { heading: '2. Butter Chicken', text: ['Tomato, butter and patience. Ask for extra bread, because you will want the last of the gravy.'] },
      { heading: '3. Margherita Pizza', text: ['Three toppings leave nowhere to hide. The base is thin with a blistered edge, and the basil goes on at the end.'] },
      { heading: '4. The Coterie Burger', text: ['Two patties, cheddar and our house sauce. It is a two-hand job, so put your phone away first.'] },
      { heading: '5. Iced Coffee', text: ['Brewed slowly and poured over ice. It works as dessert, or as a reason to stay a little longer.'] },
    ],
    link: { href: '/menu', label: 'See the full menu' },
  },
  {
    slug: 'art-of-perfect-coffee',
    title: 'The Art of Perfect Coffee',
    date: '2026-12-12',
    image: image('coffee'),
    imageAlt: 'Two cappuccinos with latte art',
    summary: 'Fresh beans, the right grind and a little restraint. How to get a better cup, here or at home.',
    sections: [
      { text: ['Good coffee is mostly about not getting in its way. Four small things make most of the difference.'] },
      { heading: 'Buy fresh, buy less', text: ['Coffee loses its aroma within weeks of roasting. Look for a roast date on the bag and buy only what you will finish this month.'] },
      { heading: 'Grind just before you brew', text: ['Ground coffee goes stale in minutes. Use a coarse grind for a French press, medium for a filter and fine for espresso. If the cup tastes bitter, go coarser. If it tastes sour, go finer.'] },
      { heading: 'Let the kettle rest', text: ['Water just off the boil, at around 93°C, brings out sweetness without scorching the grounds. Thirty seconds of waiting is enough.'] },
      { heading: 'Steam milk gently', text: ['Stop when the jug is almost too hot to hold. Milk tastes sweetest at that point, and it pours like wet paint.'] },
    ],
    link: { href: '/menu?category=Beverages', label: 'See our beverages' },
  },
  {
    slug: 'plan-your-next-event',
    title: 'Plan Your Next Event With Us',
    date: '2026-12-05',
    image: image('private-dining'),
    imageAlt: 'Long table set with flowers for a private dinner',
    summary: 'A simple checklist for birthdays, anniversaries and office dinners, so you can enjoy the evening too.',
    sections: [
      { text: ['The best parties look effortless because someone made a few decisions early. Here is the order we suggest.'] },
      { heading: 'Two to three weeks before', text: ['Fix the date and a rough number of guests. A guess is fine. It tells us which tables to hold and how many hands we need in the kitchen.'] },
      { heading: 'One week before', text: ['Choose the menu. For a group, a few sharing plates and two or three main dishes work better than everyone ordering separately. Tell us about allergies and guests who eat only vegetarian food.'] },
      { heading: 'Two days before', text: ['Confirm the final number, the cake and any decoration. If you want music or a short speech, tell us when, so that nobody is clearing plates in the middle of it.'] },
      { heading: 'On the day', text: ['Come ten minutes early, see the table, and then leave the rest to us.'] },
    ],
    link: { href: '/events#enquiry', label: 'Send an event enquiry' },
  },
  {
    slug: 'behind-the-scenes-with-our-chef',
    title: 'Behind the Scenes With Our Chef',
    date: '2026-11-28',
    image: image('chef-flame'),
    imageAlt: 'Chef cooking over an open flame',
    summary: 'What happens in the kitchen between the first delivery in the morning and the last plate at night.',
    sections: [
      { text: ['Guests see a plate for a few minutes. Behind it is a day of quiet work that starts long before the doors open.'] },
      { heading: 'Morning: the prep', text: ['Vegetables are washed and cut, doughs are left to rise and gravies go on a low flame. A curry that has had hours to come together cannot be rushed at dinner time.'] },
      { heading: 'Afternoon: the tasting', text: ['Before service, every sauce is tasted. Tomatoes are sweeter one week and sharper the next, so a recipe is a starting point and the spoon has the final word.'] },
      { heading: 'Evening: the pass', text: ['During service each plate stops at one counter, the pass, where it is checked and wiped before it leaves. Most mistakes are caught there, which is why the kitchen is calmer than you might expect.'] },
      { heading: 'Night: the reset', text: ['When the last order is out, the kitchen is scrubbed down and tomorrow’s list is written. Then it starts again.'] },
    ],
    link: { href: '/our-story', label: 'Read our story' },
  },
];

export const formatPostDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
