import type { ComponentProps } from 'react'
import type Ionicons from '@expo/vector-icons/Ionicons'
import { allowed, type Me } from './session'

type Icon = ComponentProps<typeof Ionicons>['name']
export type Module = { key: string; label: string; short?: string; icon: Icon; need: string[]; group: string }
/** The same names and permissions as the menu of the staff website. The server checks every request again. */
export const MODULES: Module[] = [
  { key: 'dashboard', label: 'Dashboard', short: 'Home', icon: 'grid-outline', need: ['dashboard.view'], group: 'Service' },
  { key: 'pos', label: 'New order (POS)', short: 'POS', icon: 'calculator-outline', need: ['orders.create'], group: 'Service' },
  { key: 'orders', label: 'Orders', icon: 'receipt-outline', need: ['orders.view'], group: 'Service' },
  { key: 'kitchen', label: 'Kitchen display', short: 'Kitchen', icon: 'flame-outline', need: ['kitchen.view'], group: 'Service' },
  { key: 'floor', label: 'Tables', icon: 'restaurant-outline', need: ['tables.view'], group: 'Service' },
  { key: 'requests', label: 'Requests and ready dishes', short: 'Requests', icon: 'hand-left-outline', need: ['tables.service'], group: 'Service' },
  { key: 'payments', label: 'Payments', icon: 'card-outline', need: ['payments.take'], group: 'Service' },
  { key: 'register', label: 'Cash register', short: 'Register', icon: 'cash-outline', need: ['register.use'], group: 'Service' },
  { key: 'delivery', label: 'Deliveries', icon: 'bicycle-outline', need: ['delivery.manage', 'delivery.own'], group: 'Service' },
  { key: 'deliveries', label: 'Delivery history', short: 'History', icon: 'time-outline', need: ['delivery.manage', 'delivery.own'], group: 'Service' },
  { key: 'bookings', label: 'Reservations', short: 'Bookings', icon: 'calendar-outline', need: ['reservations.view'], group: 'Guests' },
  { key: 'customers', label: 'Customers', icon: 'people-outline', need: ['customers.view'], group: 'Guests' },
  { key: 'feedback', label: 'Feedback', icon: 'star-outline', need: ['customers.view'], group: 'Guests' },
  { key: 'menu', label: 'Menu', icon: 'fast-food-outline', need: ['menu.manage'], group: 'Menu and stock' },
  { key: 'stock', label: 'Inventory', short: 'Stock', icon: 'cube-outline', need: ['inventory.view'], group: 'Menu and stock' },
  { key: 'purchase', label: 'Purchase and suppliers', short: 'Purchase', icon: 'cart-outline', need: ['purchase.view'], group: 'Menu and stock' },
  { key: 'reports', label: 'Reports', icon: 'bar-chart-outline', need: ['reports.view'], group: 'Management' },
  { key: 'team', label: 'Staff logins', short: 'Staff', icon: 'person-circle-outline', need: ['staff.manage'], group: 'Management' },
  { key: 'settings', label: 'Restaurant settings', short: 'Settings', icon: 'settings-outline', need: ['settings.manage'], group: 'Management' },
]
export const mayOpen = (me: Me | null, key: string) => { const m = MODULES.find((x) => x.key === key); return Boolean(m && allowed(me, ...m.need)) }

/** The bottom bar follows from what the person may do, so a changed role changes the app by itself. */
export function tabsFor(me: Me | null): Module[] {
  const can = (...p: string[]) => allowed(me, ...p)
  const first = can('dashboard.view') && can('orders.create') ? ['dashboard', 'pos', 'orders', 'kitchen']
    : can('dashboard.view') ? ['dashboard', 'orders', 'reports', 'stock']
      : can('payments.take') ? ['pos', 'orders', 'payments', 'floor']
        : can('orders.create') ? ['floor', 'pos', 'orders', 'requests']
          : can('kitchen.view') ? ['kitchen', 'stock', 'purchase']
            : can('delivery.own') ? ['delivery', 'deliveries'] : []
  const keys = [...first, ...MODULES.map((m) => m.key)].filter((k, i, all) => all.indexOf(k) === i && mayOpen(me, k)).slice(0, 4)
  return keys.map((k) => MODULES.find((m) => m.key === k)!)
}
