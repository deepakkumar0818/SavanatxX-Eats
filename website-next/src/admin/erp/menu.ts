import type { Permission } from '../../server/erp/permissions'

type Item = { path: string; label: string; icon: string; need: Permission[]; short?: string }
/** The staff menu. Everyone sees only what their role may open; the server checks it again. */
export const MENU: { title: string; items: Item[] }[] = [
  { title: 'Service', items: [
    { path: 'dashboard', label: 'Dashboard', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2', need: ['dashboard.view'] },
    { path: 'pos', label: 'New order (POS)', short: 'New order', icon: 'M4 3h16v18l-3-2-2.5 2L12 19l-2.5 2L7 19l-3 2zM8 8h8M8 12h8', need: ['orders.create'] },
    { path: 'orders', label: 'Orders and bills', short: 'Orders', icon: 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0', need: ['orders.view'] },
    { path: 'kitchen', label: 'Kitchen screen', short: 'Kitchen', icon: 'M6 14h12v6H6zM6 14a4 4 0 1 1 1-7.9 5 5 0 0 1 10 0A4 4 0 1 1 18 14', need: ['kitchen.view'] },
    { path: 'floor', label: 'Tables (floor)', short: 'Tables', icon: 'M3 8h18v4H3zM5 12v8M19 12v8', need: ['tables.view'] },
    { path: 'bookings', label: 'Reservations', short: 'Bookings', icon: 'M3 5h18v17H3zM3 10h18M8 2v5M16 2v5', need: ['reservations.view'] },
    { path: 'delivery', label: 'Deliveries', icon: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4', need: ['delivery.manage', 'delivery.own'] },
    { path: 'register', label: 'Cash register', short: 'Register', icon: 'M3 11h18v10H3zM6 11V4h9v7M10 15h4', need: ['register.use'] },
    { path: 'live', label: 'Live tables', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 3', need: ['dashboard.view'] },
  ] },
  { title: 'Menu and stock', items: [
    { path: 'list', label: 'Dishes', short: 'Menu', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', need: ['menu.manage'] },
    { path: 'add', label: 'Add a dish', icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 8v8M8 12h8', need: ['menu.manage'] },
    { path: 'recipes', label: 'Recipes and cost', icon: 'M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h3', need: ['recipes.view'] },
    { path: 'stock', label: 'Stock', icon: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', need: ['inventory.view'] },
    { path: 'purchase', label: 'Purchase', icon: 'M3 4h2l3 12h11l2-8H6M9 20h.01M18 20h.01', need: ['purchase.view'] },
  ] },
  { title: 'Guests', items: [
    { path: 'customers', label: 'Customers', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6', need: ['customers.view'] },
    { path: 'offers', label: 'Offers and coupons', icon: 'M3 12V3h9l9 9-9 9zM8 8h.01', need: ['offers.manage'] },
    { path: 'feedback', label: 'Feedback', icon: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z', need: ['customers.view'] },
    { path: 'parties', label: 'Party bookings', icon: 'M4 21h16M6 21V10l6-7 6 7v11M10 21v-5h4v5', need: ['events.manage'] },
    { path: 'messages', label: 'Enquiries', icon: 'M4 5h16v14H4zM4 6l8 7 8-7', need: ['messages.view'] },
    { path: 'campaigns', label: 'WhatsApp', icon: 'M21 12a9 9 0 0 1-13 8l-5 1 1-5a9 9 0 1 1 17-4z', need: ['messages.view'] },
  ] },
  { title: 'Team and money', items: [
    { path: 'team', label: 'Staff', icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0', need: ['staff.view'] },
    { path: 'expenses', label: 'Expenses', icon: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', need: ['expenses.view'] },
    { path: 'reports', label: 'Reports', icon: 'M4 3h16v18H4zM8 17v-5M12 17V8M16 17v-3', need: ['reports.view'] },
  ] },
  { title: 'Setup', items: [
    { path: 'tables', label: 'Manage tables', icon: 'M4 5h16v5H4zM6 10v9M18 10v9', need: ['tables.manage'] },
    { path: 'qr-codes', label: 'Table QR codes', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3M21 14v7h-7', need: ['tables.manage'] },
    { path: 'settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3', need: ['settings.manage', 'menu.manage', 'branches.manage'] },
    { path: 'activity', label: 'Activity log', icon: 'M4 4v6h6M4.5 10A8 8 0 1 1 4 14M12 8v5l3 2', need: ['audit.view'] },
  ] },
]
const OTHER: Record<string, string> = { me: 'My page', search: 'Search', help: 'Staff guide' }
/** Name of the open page, for the top bar on phones. */
export const titleOfPath = (pathname: string) => { const page = pageOfPath(pathname); return page ? page.short ?? page.label : OTHER[pathname.split('/')[2]] ?? 'Staff' }
/** The bottom bar shows the first four of these that the person may open. Everything else is under More. */
export const FIRST = ['dashboard', 'orders', 'kitchen', 'list', 'delivery', 'floor', 'pos', 'bookings', 'register', 'stock', 'purchase', 'customers', 'reports', 'team']
export const pageOfPath = (pathname: string) => MENU.flatMap((s) => s.items).find((i) => `/admin/${i.path}` === pathname)
