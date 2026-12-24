import Menu from '../../../views/Menu/Menu';

export const metadata = {
  title: 'Menu',
  description: 'See every dish with its price, and order online.',
  alternates: { canonical: '/menu' },
};

const single = (value) => (Array.isArray(value) ? value[0] : value) || '';

export default async function Page({ searchParams }) {
  const { q, category, focus } = await searchParams;
  return <Menu query={single(q)} category={single(category) || 'all'} focusSearch={single(focus) === 'search'} />;
}
