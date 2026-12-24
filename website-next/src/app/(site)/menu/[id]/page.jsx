import { cache } from 'react';
import { notFound } from 'next/navigation';
import Dish from '../../../../views/Dish/Dish';
import JsonLd from '../../../../components/JsonLd';
import { foods } from '../../../../server/db/tables.js';
import { publicDish } from '../../../../server/services/menu.js';

// Asked from the database each time, so a new dish or price shows at once. cache() shares it with the page title.
const loadDish = cache(async (id) => {
  const dish = await foods.findById(id);
  return dish && JSON.parse(JSON.stringify(publicDish(dish)));
});

const findDish = async (params) => (await loadDish((await params).id)) ?? notFound();

export async function generateMetadata({ params }) {
  const { _id, name, description, image } = await findDish(params);
  return { title: name, description, alternates: { canonical: `/menu/${_id}` }, openGraph: { images: [image] } };
}

export default async function Page({ params }) {
  const dish = await findDish(params);
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Product', name: dish.name, description: dish.description, image: dish.image,
        offers: { '@type': 'Offer', price: dish.price, priceCurrency: 'INR', availability: `https://schema.org/${dish.status === 'available' ? 'InStock' : 'OutOfStock'}` },
      }} />
      <Dish dish={dish} />
    </>
  );
}
