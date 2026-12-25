/** Everything a role can be allowed to do. The database rules in 007_access_rules.sql use the same names. */
export const PERMISSIONS = {
  'dashboard.view': ['Dashboard', 'See the dashboard'],
  'orders.view': ['Orders', 'See orders and bills'],
  'orders.create': ['Orders', 'Take orders'],
  'orders.edit': ['Orders', 'Move orders between tables, merge and split'],
  'orders.cancel': ['Orders', 'Cancel dishes and orders'],
  'payments.take': ['Billing', 'Take payments and print invoices'],
  'payments.refund': ['Billing', 'Give refunds'],
  'discounts.give': ['Billing', 'Give discounts up to the limit in Settings'],
  'discounts.approve': ['Billing', 'Give any discount'],
  'register.use': ['Billing', 'Open and close a cash register'],
  'register.manage': ['Billing', 'See every cash register and closing'],
  'kitchen.view': ['Kitchen', 'See the kitchen screen'],
  'kitchen.update': ['Kitchen', 'Change cooking status'],
  'tables.view': ['Tables', 'See tables'],
  'tables.service': ['Tables', 'Mark tables clean, assign waiters, answer calls'],
  'tables.manage': ['Tables', 'Add and change tables, floor plan and QR codes'],
  'reservations.view': ['Reservations', 'See bookings'],
  'reservations.manage': ['Reservations', 'Add and change bookings'],
  'menu.view': ['Menu', 'See the menu'],
  'menu.manage': ['Menu', 'Change dishes, prices and kitchen stations'],
  'inventory.view': ['Inventory', 'See stock'],
  'inventory.manage': ['Inventory', 'Change stock'],
  'recipes.view': ['Inventory', 'See recipes and food cost'],
  'recipes.manage': ['Inventory', 'Change recipes'],
  'purchase.view': ['Purchasing', 'See purchases and suppliers'],
  'purchase.request': ['Purchasing', 'Ask for a purchase'],
  'purchase.order': ['Purchasing', 'Make purchase orders'],
  'purchase.approve': ['Purchasing', 'Approve requests and purchase orders'],
  'purchase.receive': ['Purchasing', 'Receive goods'],
  'suppliers.manage': ['Purchasing', 'Add and change suppliers'],
  'suppliers.pay': ['Purchasing', 'Record supplier invoices and payments'],
  'customers.view': ['Customers', 'See customers'],
  'customers.manage': ['Customers', 'Change customers, points and complaints'],
  'offers.manage': ['Customers', 'Change coupons and happy hours'],
  'staff.view': ['Staff', 'See staff, shifts and attendance'],
  'staff.manage': ['Staff', 'Change staff, salaries and logins'],
  'attendance.manage': ['Staff', 'Change shifts, attendance and leave'],
  'expenses.view': ['Finance', 'See expenses'],
  'expenses.manage': ['Finance', 'Add expenses'],
  'expenses.approve': ['Finance', 'Approve expenses'],
  'reports.view': ['Finance', 'See business and money reports'],
  'messages.view': ['Messages', 'See enquiries and the WhatsApp log'],
  'messages.send': ['Messages', 'Send campaigns'],
  'delivery.manage': ['Delivery', 'Assign delivery staff'],
  'delivery.own': ['Delivery', 'Deliver assigned orders'],
  'events.manage': ['Events', 'Party bookings, quotations and payments'],
  'branches.manage': ['Settings', 'Add and change branches'],
  'settings.manage': ['Settings', 'Change settings'],
  'roles.manage': ['Settings', 'Change what each role may do'],
  'audit.view': ['Settings', 'See the activity log'],
} as const

export type Permission = keyof typeof PERMISSIONS
export const ALL = Object.keys(PERMISSIONS) as Permission[]

const managerNot: Permission[] = ['roles.manage', 'branches.manage', 'settings.manage']
const floor: Permission[] = ['orders.view', 'orders.create', 'tables.view', 'tables.service', 'menu.view', 'reservations.view']

/** What the 11 roles start with. The owner can change it under Settings, Roles. */
export const DEFAULT_ROLES: Record<string, { name: string; permissions: Permission[] }> = {
  super_admin: { name: 'Super Admin', permissions: ALL },
  owner: { name: 'Restaurant Owner', permissions: ALL },
  manager: { name: 'Restaurant Manager', permissions: ALL.filter((p) => !managerNot.includes(p)) },
  branch_manager: { name: 'Branch Manager', permissions: ALL.filter((p) => !managerNot.includes(p) && p !== 'audit.view') },
  cashier: {
    name: 'Cashier',
    permissions: [...floor, 'orders.edit', 'payments.take', 'discounts.give', 'register.use', 'customers.view', 'reservations.manage'],
  },
  head_chef: {
    name: 'Head Chef',
    permissions: ['kitchen.view', 'kitchen.update', 'menu.view', 'inventory.view', 'recipes.view', 'recipes.manage', 'purchase.view', 'purchase.request'],
  },
  kitchen_staff: { name: 'Kitchen Staff', permissions: ['kitchen.view', 'kitchen.update'] },
  waiter: { name: 'Waiter', permissions: [...floor, 'kitchen.view'] },
  inventory_manager: {
    name: 'Inventory Manager',
    permissions: ['menu.view', 'inventory.view', 'inventory.manage', 'recipes.view', 'purchase.view', 'purchase.request', 'purchase.order',
      'purchase.receive', 'suppliers.manage'],
  },
  accountant: {
    name: 'Accountant',
    permissions: ['dashboard.view', 'orders.view', 'purchase.view', 'suppliers.pay', 'expenses.view', 'expenses.manage', 'reports.view',
      'register.use', 'register.manage', 'inventory.view'],
  },
  delivery: { name: 'Delivery Staff', permissions: ['delivery.own'] },
}
