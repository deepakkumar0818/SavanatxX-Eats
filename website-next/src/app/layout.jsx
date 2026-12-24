import { Outfit, Playfair_Display } from 'next/font/google';
import 'react-toastify/dist/ReactToastify.css';
import { restaurant } from '../config/restaurant';
import { SITE_URL } from '../utils/siteUrl';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' });

export const metadata = {
  title: { default: restaurant.name, template: `%s | ${restaurant.name}` },
  description: `Order online, book a table or plan a party at ${restaurant.name}.`,
  metadataBase: new URL(SITE_URL),
  openGraph: { siteName: restaurant.name, type: 'website', images: ['/images/site/share.jpg'] },
  icons: { icon: '/favicon.png' },
};

export default function RootLayout({ children }) {
  return (
    <html lang='en' className={`${outfit.variable} ${playfair.variable}`} data-scroll-behavior='smooth'>
      <body>{children}</body>
    </html>
  );
}
