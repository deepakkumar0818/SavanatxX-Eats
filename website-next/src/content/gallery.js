// Sample photos. Put the restaurant's own pictures in public/images/site/gallery and list them here.
const photo = (file, group, alt) => ({ src: `/images/site/gallery/${file}.webp`, group, alt });

export const GALLERY = [
  photo('dining-room', 'Interior', 'Dining room with booths and hanging plants'),
  photo('chef-flame', 'Kitchen', 'Chef cooking over an open flame'),
  photo('terrace', 'Outdoor seating', 'Terrace tables by the water at dusk'),
  photo('curries', 'Food', 'Two curries with fresh coriander'),
  photo('birthday', 'Celebrations', 'Birthday cake with bright layers'),
  photo('private-dining', 'Private dining', 'Long table set with flowers for a private dinner'),
  photo('chef-plating', 'Kitchen', 'Chef finishing a plate under warm lamps'),
  photo('evening-hall', 'Interior', 'Main hall in the evening'),
  photo('pizza', 'Food', 'Margherita pizza with fresh basil'),
  photo('balloons', 'Celebrations', 'Balloons ready for a birthday party'),
  photo('open-kitchen', 'Interior', 'Dining hall with an open kitchen'),
  photo('fine-plate', 'Private dining', 'Plated dish served at a formal dinner'),
];
