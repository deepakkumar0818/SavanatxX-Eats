import { SITE_URL } from '../utils/siteUrl';

export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api', '/admin', '/account', '/cart', '/order', '/myorders', '/my-bookings', '/t/', '/receipt/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
