const image = (file) => `/images/site/gallery/${file}.webp`;

export const EVENT_TYPES = [
  { name: 'Birthday party', text: 'Cake, decoration and a table long enough for everyone.', image: image('birthday') },
  { name: 'Anniversary', text: 'A quiet corner and a menu chosen for the two of you.', image: image('dining-room') },
  { name: 'Corporate meeting', text: 'Working lunches and team dinners, served on time.', image: image('meeting') },
  { name: 'Family gathering', text: 'Sharing plates that please grandparents and children.', image: image('family') },
  { name: 'Private dining', text: 'A table set apart from the main room, with its own menu.', image: image('private-dining') },
  { name: 'Special celebration', text: 'Engagements, farewells, promotions. Tell us the plan.', image: image('balloons') },
];
