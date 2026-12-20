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
import { getIndustryWorkspace } from '@/config/industry-workspaces'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  permission?: string
  module?: string
  excludeModule?: string
  badge?: 'orders' | 'kitchen' | 'inventory'
  isPos?: boolean
  end?: boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export function getBusinessNav(businessType?: string | null): NavGroup[] {
  const ws = getIndustryWorkspace(businessType)
  const isRestaurant = ws.code === 'restaurant'

  return [
    {
      label: 'Overview',
      items: [{ label: 'Dashboard', to: '/app', icon: LayoutDashboard, permission: PERMISSIONS.DASHBOARD_VIEW, end: true }],
    },
    {
      label: 'Operations',
      items: [
        { label: ws.posLabel, to: '/pos', icon: ShoppingCart, permission: PERMISSIONS.ORDER_CREATE, module: 'restaurant', isPos: true },
        { label: ws.posLabel, to: '/pos/retail', icon: Store, permission: PERMISSIONS.ORDER_CREATE, excludeModule: 'restaurant', isPos: true },
        { label: ws.salesLabel, to: '/app/sales', icon: ReceiptText, permission: PERMISSIONS.ORDER_VIEW },
        { label: 'Retail Operations', to: '/app/retail/operations', icon: ArrowLeftRight, permission: PERMISSIONS.ORDER_VIEW, excludeModule: 'restaurant' },
        { label: 'Devices & Repairs', to: '/app/electronics/devices', icon: ShieldCheck, permission: PERMISSIONS.ORDER_VIEW, module: 'electronics' },
        { label: 'Orders & Deliveries', to: '/app/trade/orders', icon: Truck, permission: PERMISSIONS.ORDER_VIEW, excludeModule: 'restaurant' },
        { label: 'Service Bookings', to: '/app/services/bookings', icon: Clock, permission: PERMISSIONS.ORDER_VIEW, module: 'services' },
        { label: 'Orders', to: '/app/orders', icon: ClipboardList, permission: PERMISSIONS.ORDER_VIEW, module: 'restaurant', badge: 'orders' },
        { label: 'Kitchen Display', to: '/kitchen', icon: ChefHat, permission: PERMISSIONS.KITCHEN_VIEW, module: 'restaurant', badge: 'kitchen' },
        { label: 'Tables & Floor', to: '/app/tables', icon: LayoutGrid, permission: PERMISSIONS.TABLE_VIEW, module: 'restaurant' },
      ],
    },
    {
      label: 'Catalog',
      items: [
        { label: ws.productsLabel, to: '/app/products', icon: UtensilsCrossed, permission: PERMISSIONS.PRODUCT_VIEW },
        { label: ws.categoriesLabel, to: '/app/categories', icon: Tags, permission: PERMISSIONS.CATEGORY_VIEW },
        { label: 'Barcode & QR Labels', to: '/app/products/barcodes', icon: ReceiptText, permission: PERMISSIONS.PRODUCT_VIEW },
        { label: 'Brands & Attributes', to: '/app/catalog/extensions', icon: Layers3, permission: PERMISSIONS.PRODUCT_VIEW },
      ],
    },
    {
      label: ws.inventoryGroupLabel,
      items: [
        { label: ws.stockLevelsLabel, to: '/app/inventory', icon: Boxes, permission: PERMISSIONS.INVENTORY_VIEW, module: isRestaurant ? undefined : 'inventory', badge: 'inventory' },
        { label: 'Warehouses & GRN', to: '/app/inventory/general-stock', icon: PackageCheck, permission: PERMISSIONS.INVENTORY_VIEW, module: isRestaurant ? undefined : 'inventory' },
        { label: 'Batch & Expiry', to: '/app/inventory/batches', icon: Clock, permission: PERMISSIONS.INVENTORY_VIEW, module: isRestaurant ? undefined : 'inventory' },
        { label: 'Recipes', to: '/app/inventory/recipes', icon: FlaskConical, permission: PERMISSIONS.INVENTORY_VIEW, module: 'restaurant' },
        { label: 'Suppliers', to: '/app/inventory/suppliers', icon: Truck, permission: PERMISSIONS.SUPPLIER_VIEW, module: isRestaurant ? undefined : 'purchasing' },
        { label: 'Purchase Orders', to: '/app/inventory/purchase-orders', icon: PackageCheck, permission: PERMISSIONS.PURCHASE_ORDER_VIEW, module: isRestaurant ? undefined : 'purchasing' },
        { label: 'Wastage', to: '/app/inventory/wastage', icon: Trash2, permission: PERMISSIONS.INVENTORY_VIEW, module: 'restaurant' },
        { label: 'Stock Movements', to: '/app/inventory/movements', icon: ArrowLeftRight, permission: PERMISSIONS.INVENTORY_VIEW, module: isRestaurant ? undefined : 'inventory' },
      ],
    },
    {
      label: ws.customersLabel,
      items: [{ label: ws.customersLabel, to: '/app/customers', icon: Users, permission: PERMISSIONS.CUSTOMER_VIEW }],
    },
    {
      label: 'Finance',
      items: [
        { label: 'Payments', to: '/app/payments', icon: Wallet, permission: PERMISSIONS.PAYMENT_VIEW },
        { label: 'Shifts', to: '/app/payments/shifts', icon: Clock, permission: PERMISSIONS.SHIFT_VIEW },
        { label: 'Expenses', to: '/app/finance/expenses', icon: ReceiptText, permission: PERMISSIONS.PAYMENT_VIEW },
        { label: 'Ledgers (AR/AP)', to: '/app/finance/ledgers', icon: ScrollText, permission: PERMISSIONS.CUSTOMER_VIEW },
        { label: 'Reports', to: '/app/reports', icon: BarChart3, permission: PERMISSIONS.REPORT_VIEW },
        { label: 'Tax & Fiscal', to: '/app/fiscal', icon: ReceiptText, permission: PERMISSIONS.SETTINGS_VIEW },
      ],
    },
    {
      label: 'Workspace',
      items: [
        { label: 'Branches', to: '/app/branches', icon: Building2, permission: PERMISSIONS.BRANCH_VIEW },
        { label: 'Plan Modules', to: '/app/modules', icon: Layers3, permission: PERMISSIONS.SETTINGS_VIEW },
        { label: 'Business Setup', to: '/app/onboarding', icon: Store, permission: PERMISSIONS.SETTINGS_MANAGE },
        { label: 'Staff', to: '/app/staff', icon: UserCog, permission: PERMISSIONS.STAFF_VIEW },
        { label: 'Roles & Permissions', to: '/app/staff/roles', icon: ShieldCheck, permission: PERMISSIONS.ROLES_VIEW },
        { label: 'Settings', to: '/app/settings', icon: Settings, permission: PERMISSIONS.SETTINGS_VIEW },
        { label: 'Subscription', to: '/app/billing', icon: CreditCard, permission: PERMISSIONS.SUBSCRIPTION_VIEW },
      ],
    },
  ]
}

export const restaurantNav: NavGroup[] = getBusinessNav('restaurant')

export const platformNav: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { label: 'Dashboard', to: '/platform', icon: LayoutDashboard, permission: PLATFORM_PERMISSIONS.DASHBOARD_VIEW, end: true },
      { label: 'Billing Overview', to: '/platform/billing', icon: Wallet, permission: PLATFORM_PERMISSIONS.BILLING_VIEW },
      { label: 'Businesses', to: '/platform/businesses', icon: Store, permission: PLATFORM_PERMISSIONS.RESTAURANTS_VIEW },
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
      { label: 'Business Categories', to: '/platform/business-categories', icon: Building2, permission: PLATFORM_PERMISSIONS.DASHBOARD_VIEW },
      { label: 'Module Registry', to: '/platform/modules', icon: Layers3, permission: PLATFORM_PERMISSIONS.DASHBOARD_VIEW },
      { label: 'System Health', to: '/platform/system-health', icon: BarChart3, permission: PLATFORM_PERMISSIONS.DASHBOARD_VIEW },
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
