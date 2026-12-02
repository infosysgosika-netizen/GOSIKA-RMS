import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('frontend/src')

const pages = [
  ['modules/platform/pages/PlatformDashboardPage.tsx', 'PlatformDashboardPage', 'Platform overview', '/platform'],
  ['modules/platform/pages/RestaurantsPage.tsx', 'RestaurantsPage', 'Restaurants', '/platform'],
  ['modules/platform/pages/RestaurantDetailPage.tsx', 'RestaurantDetailPage', 'Restaurant details', '/platform'],
  ['modules/platform/pages/SubscriptionsPage.tsx', 'SubscriptionsPage', 'Subscriptions', '/platform'],
  ['modules/platform/pages/PlansPage.tsx', 'PlansPage', 'Subscription plans', '/platform'],
  ['modules/platform/pages/PlatformPaymentsPage.tsx', 'PlatformPaymentsPage', 'Platform payments', '/platform'],
  ['modules/platform/pages/PlatformAnalyticsPage.tsx', 'PlatformAnalyticsPage', 'Platform analytics', '/platform'],
  ['modules/platform/pages/SupportPage.tsx', 'SupportPage', 'Support tickets', '/platform'],
  ['modules/platform/pages/PlatformSettingsPage.tsx', 'PlatformSettingsPage', 'Platform settings', '/platform'],
  ['modules/platform/pages/AuditLogsPage.tsx', 'AuditLogsPage', 'Audit logs', '/platform'],
  ['modules/dashboard/pages/DashboardPage.tsx', 'DashboardPage', 'Restaurant dashboard', '/app'],
  ['modules/branches/pages/BranchesPage.tsx', 'BranchesPage', 'Branches', '/app'],
  ['modules/staff/pages/StaffPage.tsx', 'StaffPage', 'Staff', '/app'],
  ['modules/staff/pages/RolesPage.tsx', 'RolesPage', 'Roles & permissions', '/app'],
  ['modules/products/pages/ProductsPage.tsx', 'ProductsPage', 'Products', '/app'],
  ['modules/categories/pages/CategoriesPage.tsx', 'CategoriesPage', 'Categories', '/app'],
  ['modules/tables/pages/TablesPage.tsx', 'TablesPage', 'Tables & floor', '/app'],
  ['modules/orders/pages/OrdersPage.tsx', 'OrdersPage', 'Orders', '/app'],
  ['modules/orders/pages/OrderDetailPage.tsx', 'OrderDetailPage', 'Order details', '/app'],
  ['modules/customers/pages/CustomersPage.tsx', 'CustomersPage', 'Customers', '/app'],
  ['modules/inventory/pages/InventoryPage.tsx', 'InventoryPage', 'Stock levels', '/app'],
  ['modules/inventory/pages/RecipesPage.tsx', 'RecipesPage', 'Recipes', '/app'],
  ['modules/inventory/pages/SuppliersPage.tsx', 'SuppliersPage', 'Suppliers', '/app'],
  ['modules/inventory/pages/PurchaseOrdersPage.tsx', 'PurchaseOrdersPage', 'Purchase orders', '/app'],
  ['modules/inventory/pages/StockMovementsPage.tsx', 'StockMovementsPage', 'Stock movements', '/app'],
  ['modules/inventory/pages/WastagePage.tsx', 'WastagePage', 'Wastage records', '/app'],
  ['modules/payments/pages/PaymentsPage.tsx', 'PaymentsPage', 'Payments', '/app'],
  ['modules/payments/pages/ShiftsPage.tsx', 'ShiftsPage', 'Cashier shifts', '/app'],
  ['modules/reports/pages/ReportsPage.tsx', 'ReportsPage', 'Reports & analytics', '/app'],
  ['modules/settings/pages/SettingsPage.tsx', 'SettingsPage', 'Restaurant settings', '/app'],
  ['modules/subscriptions/pages/BillingPage.tsx', 'BillingPage', 'Subscription & billing', '/app'],
  ['modules/notifications/pages/NotificationsPage.tsx', 'NotificationsPage', 'Notifications', '/app'],
  ['modules/pos/pages/PosPage.tsx', 'PosPage', 'Point of sale', '/pos'],
  ['modules/kitchen/pages/KitchenPage.tsx', 'KitchenPage', 'Kitchen display', '/kitchen'],
  ['modules/menu/pages/PublicMenuPage.tsx', 'PublicMenuPage', 'Menu', '/menu'],
  ['modules/menu/pages/OrderTrackingPage.tsx', 'OrderTrackingPage', 'Order tracking', '/track'],
]

for (const [file, component, title] of pages) {
  const full = path.join(root, file)
  if (fs.existsSync(full)) {
    console.log('skip existing', file)
    continue
  }
  fs.mkdirSync(path.dirname(full), { recursive: true })
  const content = `import { PageHeader } from '@/components/ui'

/**
 * Placeholder screen — wired to the GOSIKA RMS API by the module implementation agent.
 */
export default function ${component}() {
  return (
    <div className="page-container">
      <PageHeader title="${title}" description="This module is being connected to the GOSIKA RMS API." />
    </div>
  )
}
`
  fs.writeFileSync(full, content)
  console.log('created', file)
}
