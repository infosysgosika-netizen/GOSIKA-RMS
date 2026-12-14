/**
 * Permission catalog shared between the API and the UI navigation.
 * Names follow the `resource.action` convention.
 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',

  BRANCH_VIEW: 'branches.view',
  BRANCH_MANAGE: 'branches.manage',

  STAFF_VIEW: 'staff.view',
  STAFF_MANAGE: 'staff.manage',
  ROLES_VIEW: 'roles.view',
  ROLES_MANAGE: 'roles.manage',

  PRODUCT_VIEW: 'products.view',
  PRODUCT_MANAGE: 'products.manage',
  CATEGORY_VIEW: 'categories.view',
  CATEGORY_MANAGE: 'categories.manage',

  TABLE_VIEW: 'tables.view',
  TABLE_MANAGE: 'tables.manage',

  ORDER_VIEW: 'orders.view',
  ORDER_CREATE: 'orders.create',
  ORDER_UPDATE: 'orders.update',
  ORDER_CANCEL: 'orders.cancel',
  ORDER_DISCOUNT: 'orders.discount',

  KITCHEN_VIEW: 'kitchen.view',
  KITCHEN_MANAGE: 'kitchen.manage',

  CUSTOMER_VIEW: 'customers.view',
  CUSTOMER_MANAGE: 'customers.manage',

  INVENTORY_VIEW: 'inventory.view',
  INVENTORY_MANAGE: 'inventory.manage',
  SUPPLIER_VIEW: 'suppliers.view',
  SUPPLIER_MANAGE: 'suppliers.manage',
  PURCHASE_ORDER_VIEW: 'purchase-orders.view',
  PURCHASE_ORDER_MANAGE: 'purchase-orders.manage',

  PAYMENT_VIEW: 'payments.view',
  PAYMENT_PROCESS: 'payments.process',
  PAYMENT_REFUND: 'payments.refund',
  SHIFT_VIEW: 'shifts.view',
  SHIFT_MANAGE: 'shifts.manage',

  REPORT_VIEW: 'reports.view',
  REPORT_EXPORT: 'reports.export',
  REPORT_FINANCIAL: 'reports.financial',

  SETTINGS_VIEW: 'settings.view',
  SETTINGS_MANAGE: 'settings.manage',
  SUBSCRIPTION_VIEW: 'subscription.view',
  SUBSCRIPTION_MANAGE: 'subscription.manage',
  AUDIT_VIEW: 'audit.view',
} as const

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const PLATFORM_PERMISSIONS = {
  DASHBOARD_VIEW: 'platform.dashboard.view',
  RESTAURANTS_VIEW: 'platform.restaurants.view',
  RESTAURANTS_MANAGE: 'platform.restaurants.manage',
  BILLING_VIEW: 'platform.billing.view',
  BILLING_MANAGE: 'platform.billing.manage',
  SUBSCRIPTIONS_VIEW: 'platform.subscriptions.view',
  SUBSCRIPTIONS_MANAGE: 'platform.subscriptions.manage',
  PAYMENTS_VIEW: 'platform.payments.view',
  PAYMENTS_MANAGE: 'platform.payments.manage',
  ANALYTICS_VIEW: 'platform.analytics.view',
  SUPPORT_VIEW: 'platform.support.view',
  SUPPORT_MANAGE: 'platform.support.manage',
  SETTINGS_VIEW: 'platform.settings.view',
  SETTINGS_MANAGE: 'platform.settings.manage',
  AUDIT_VIEW: 'platform.audit.view',
  ROLES_VIEW: 'platform.roles.view',
  ROLES_MANAGE: 'platform.roles.manage',
  USERS_VIEW: 'platform.users.view',
  USERS_MANAGE: 'platform.users.manage',
} as const

export function getPlatformHomePath(permissions: string[]): string {
  if (permissions.includes('*') || permissions.includes(PLATFORM_PERMISSIONS.DASHBOARD_VIEW)) return '/platform'
  if (permissions.includes(PLATFORM_PERMISSIONS.RESTAURANTS_VIEW)) return '/platform/restaurants'
  if (permissions.includes(PLATFORM_PERMISSIONS.SUBSCRIPTIONS_VIEW)) return '/platform/subscriptions'
  if (permissions.includes(PLATFORM_PERMISSIONS.BILLING_VIEW)) return '/platform/billing'
  if (permissions.includes(PLATFORM_PERMISSIONS.PAYMENTS_VIEW)) return '/platform/payments'
  if (permissions.includes(PLATFORM_PERMISSIONS.SUPPORT_VIEW)) return '/platform/support'
  if (permissions.includes(PLATFORM_PERMISSIONS.ANALYTICS_VIEW)) return '/platform/analytics'
  if (permissions.includes(PLATFORM_PERMISSIONS.AUDIT_VIEW)) return '/platform/audit-logs'
  if (permissions.includes(PLATFORM_PERMISSIONS.ROLES_VIEW)) return '/platform/access'
  if (permissions.includes(PLATFORM_PERMISSIONS.SETTINGS_VIEW)) return '/platform/settings'

  return '/account'
}
