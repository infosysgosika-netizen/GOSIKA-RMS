import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  ShoppingCart,
  ClipboardList,
  ChefHat,
  LayoutGrid,
  UtensilsCrossed,
  Tags,
  Boxes,
  FlaskConical,
  Truck,
  PackageCheck,
  Trash2,
  ArrowLeftRight,
  Users,
  Wallet,
  Clock,
  BarChart3,
  Building2,
  UserCog,
  ShieldCheck,
  Settings,
  CreditCard,
  Store,
  BadgeDollarSign,
  ChartNoAxesCombined,
  LifeBuoy,
  ScrollText,
  Layers3,
  ReceiptText,
} from 'lucide-react'
import { PERMISSIONS, PLATFORM_PERMISSIONS } from '@/lib/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  permission?: string
  badge?: 'orders' | 'kitchen' | 'inventory'
  end?: boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const restaurantNav: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/app', icon: LayoutDashboard, permission: PERMISSIONS.DASHBOARD_VIEW, end: true }],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Point of Sale', to: '/pos', icon: ShoppingCart, permission: PERMISSIONS.ORDER_CREATE },
      { label: 'Orders', to: '/app/orders', icon: ClipboardList, permission: PERMISSIONS.ORDER_VIEW, badge: 'orders' },
      { label: 'Kitchen Display', to: '/kitchen', icon: ChefHat, permission: PERMISSIONS.KITCHEN_VIEW, badge: 'kitchen' },
      { label: 'Tables & Floor', to: '/app/tables', icon: LayoutGrid, permission: PERMISSIONS.TABLE_VIEW },
    ],
  },
  {
    label: 'Catalog',
    items: [
      { label: 'Products', to: '/app/products', icon: UtensilsCrossed, permission: PERMISSIONS.PRODUCT_VIEW },
      { label: 'Categories', to: '/app/categories', icon: Tags, permission: PERMISSIONS.CATEGORY_VIEW },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Stock Levels', to: '/app/inventory', icon: Boxes, permission: PERMISSIONS.INVENTORY_VIEW, badge: 'inventory' },
      { label: 'Recipes', to: '/app/inventory/recipes', icon: FlaskConical, permission: PERMISSIONS.INVENTORY_VIEW },
      { label: 'Suppliers', to: '/app/inventory/suppliers', icon: Truck, permission: PERMISSIONS.SUPPLIER_VIEW },
      { label: 'Purchase Orders', to: '/app/inventory/purchase-orders', icon: PackageCheck, permission: PERMISSIONS.PURCHASE_ORDER_VIEW },
      { label: 'Wastage', to: '/app/inventory/wastage', icon: Trash2, permission: PERMISSIONS.INVENTORY_VIEW },
      { label: 'Stock Movements', to: '/app/inventory/movements', icon: ArrowLeftRight, permission: PERMISSIONS.INVENTORY_VIEW },
    ],
  },
  {
    label: 'Customers',
    items: [{ label: 'Customers', to: '/app/customers', icon: Users, permission: PERMISSIONS.CUSTOMER_VIEW }],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Payments', to: '/app/payments', icon: Wallet, permission: PERMISSIONS.PAYMENT_VIEW },
      { label: 'Shifts', to: '/app/payments/shifts', icon: Clock, permission: PERMISSIONS.SHIFT_VIEW },
      { label: 'Reports', to: '/app/reports', icon: BarChart3, permission: PERMISSIONS.REPORT_VIEW },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'Branches', to: '/app/branches', icon: Building2, permission: PERMISSIONS.BRANCH_VIEW },
      { label: 'Staff', to: '/app/staff', icon: UserCog, permission: PERMISSIONS.STAFF_VIEW },
      { label: 'Roles & Permissions', to: '/app/staff/roles', icon: ShieldCheck, permission: PERMISSIONS.ROLES_VIEW },
      { label: 'Settings', to: '/app/settings', icon: Settings, permission: PERMISSIONS.SETTINGS_VIEW },
      { label: 'Subscription', to: '/app/billing', icon: CreditCard, permission: PERMISSIONS.SUBSCRIPTION_VIEW },
    ],
  },
]

export const platformNav: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { label: 'Dashboard', to: '/platform', icon: LayoutDashboard, permission: PLATFORM_PERMISSIONS.DASHBOARD_VIEW, end: true },
      { label: 'Billing Overview', to: '/platform/billing', icon: Wallet, permission: PLATFORM_PERMISSIONS.BILLING_VIEW },
      { label: 'Restaurants', to: '/platform/restaurants', icon: Store, permission: PLATFORM_PERMISSIONS.RESTAURANTS_VIEW },
      { label: 'Subscriptions', to: '/platform/subscriptions', icon: CreditCard, permission: PLATFORM_PERMISSIONS.SUBSCRIPTIONS_VIEW },
      { label: 'Invoices', to: '/platform/invoices', icon: ReceiptText, permission: PLATFORM_PERMISSIONS.BILLING_VIEW },
      { label: 'Plans', to: '/platform/plans', icon: Layers3, permission: PLATFORM_PERMISSIONS.BILLING_VIEW },
      { label: 'Payments', to: '/platform/payments', icon: BadgeDollarSign, permission: PLATFORM_PERMISSIONS.PAYMENTS_VIEW },
      { label: 'Billing Reports', to: '/platform/billing/reports', icon: BarChart3, permission: PLATFORM_PERMISSIONS.BILLING_VIEW },
      { label: 'Analytics', to: '/platform/analytics', icon: ChartNoAxesCombined, permission: PLATFORM_PERMISSIONS.ANALYTICS_VIEW },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Support Tickets', to: '/platform/support', icon: LifeBuoy, permission: PLATFORM_PERMISSIONS.SUPPORT_VIEW },
      { label: 'Audit Logs', to: '/platform/audit-logs', icon: ScrollText, permission: PLATFORM_PERMISSIONS.AUDIT_VIEW },
      { label: 'Users & Roles', to: '/platform/access', icon: ShieldCheck, permission: PLATFORM_PERMISSIONS.ROLES_VIEW },
      { label: 'Platform Settings', to: '/platform/settings', icon: Settings, permission: PLATFORM_PERMISSIONS.SETTINGS_VIEW },
    ],
  },
]

export const quickLinks = {
  notifications: '/app/notifications',
  profile: '/app/settings',
  orders: '/app/orders',
  receipts: '/app/payments',
  reports: '/app/reports',
  newOrder: '/pos',
  kitchen: '/kitchen',
  platformRestaurants: '/platform/restaurants',
  platformPayments: '/platform/payments',
  platformSupport: '/platform/support',
  platformReceipts: '/platform/payments',
  billing: '/app/billing',
}

export type { LucideIcon }
export { ReceiptText }
