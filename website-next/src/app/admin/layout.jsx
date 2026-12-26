import '../../admin/admin.css'
import AdminShell from '../../admin/components/AdminShell/AdminShell'
import { restaurant } from '../../config/restaurant'

export const metadata = {
  title: { absolute: `${restaurant.name} Admin` },
  robots: { index: false, follow: false },
  // Lets staff install these pages as an app. The website itself stays a normal website.
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'Coterie Staff', statusBarStyle: 'default' },
  icons: { icon: '/favicon.png', apple: '/app/apple-icon.png' },
}
export const viewport = { themeColor: '#8f1d1d', viewportFit: 'cover' }

/** Staff screens. They have their own styles, so link here from the website with <a>, not <Link>. */
export default function AdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>
}
