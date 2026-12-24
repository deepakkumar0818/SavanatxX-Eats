import { POSTS } from '../content/posts';
import { getMenu } from '../utils/menuData';
import { SITE_URL } from '../utils/siteUrl';

export const revalidate = 3600;

const PAGES = ['', '/menu', '/book-table', '/events', '/our-story', '/gallery', '/blog', '/contact', '/faq', '/offers', '/privacy', '/terms', '/refund-policy'];

export default async function sitemap() {
  const menu = await getMenu();
  return [
    ...PAGES.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...POSTS.map(({ slug, date }) => ({ url: `${SITE_URL}/blog/${slug}`, lastModified: date })),
    ...menu.map(({ _id }) => ({ url: `${SITE_URL}/menu/${_id}` })),
  ];
}
