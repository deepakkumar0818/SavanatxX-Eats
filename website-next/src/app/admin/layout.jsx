import '../../admin/admin.css'
import AdminShell from '../../admin/components/AdminShell/AdminShell'
import { restaurant } from '../../config/restaurant'

export const metadata = {
  title: { absolute: `${restaurant.name} Admin` },
  robots: { index: false, follow: false },
}

/** Staff screens. They have their own styles, so link here from the website with <a>, not <Link>. */
export default function AdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>
}
