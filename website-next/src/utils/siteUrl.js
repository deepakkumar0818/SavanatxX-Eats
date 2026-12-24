/** Live address of the website, for search engines and shared links. Also used for the table QR codes. */
export const SITE_URL = process.env.NEXT_PUBLIC_STORE_URL?.replace(/\/$/, '') || 'http://localhost:5173';
