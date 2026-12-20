import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PlatformLayout } from '@/components/layout/PlatformLayout'
import { PosLayout } from '@/components/layout/PosLayout'
import { KitchenLayout } from '@/components/layout/KitchenLayout'
import { MenuLayout } from '@/components/layout/MenuLayout'
import { ThemeLayout } from '@/components/layout/ThemeLayout'
import { RequireAuth, RequirePlatformAdmin, RequireTenantUser } from '@/app/router/guards'
import { useAuthStore } from '@/stores/auth-store'
import { AccountPortalLayout } from '@/app/router/AccountPortalLayout'
import NotFoundPage from '@/app/router/NotFoundPage'

import LoginPage from '@/modules/auth/pages/LoginPage'
import ForgotPasswordPage from '@/modules/auth/pages/ForgotPasswordPage'
import ResetPasswordPage from '@/modules/auth/pages/ResetPasswordPage'

// Platform portal
import PlatformDashboardPage from '@/modules/platform/pages/PlatformDashboardPage'
import PlatformBillingDashboardPage from '@/modules/platform/pages/PlatformBillingDashboardPage'
import PlatformBillingReportsPage from '@/modules/platform/pages/PlatformBillingReportsPage'
import PlatformBillingSettingsPage from '@/modules/platform/pages/PlatformBillingSettingsPage'
import PlatformPaymentGatewaysPage from '@/modules/platform/pages/PlatformPaymentGatewaysPage'
import RestaurantsPage from '@/modules/platform/pages/RestaurantsPage'
import RestaurantDetailPage from '@/modules/platform/pages/RestaurantDetailPage'
import SubscriptionsPage from '@/modules/platform/pages/SubscriptionsPage'
import SubscriptionDetailPage from '@/modules/platform/pages/SubscriptionDetailPage'
import PlatformInvoicesPage from '@/modules/platform/pages/PlatformInvoicesPage'
import PlatformInvoiceDetailPage from '@/modules/platform/pages/PlatformInvoiceDetailPage'
import PlansPage from '@/modules/platform/pages/PlansPage'
import PlatformPaymentsPage from '@/modules/platform/pages/PlatformPaymentsPage'
import PlatformPaymentDetailPage from '@/modules/platform/pages/PlatformPaymentDetailPage'
import PlatformAnalyticsPage from '@/modules/platform/pages/PlatformAnalyticsPage'
import SupportPage from '@/modules/platform/pages/SupportPage'
import PlatformSettingsPage from '@/modules/platform/pages/PlatformSettingsPage'
import AuditLogsPage from '@/modules/platform/pages/AuditLogsPage'
import PlatformAccessPage from '@/modules/platform/pages/PlatformAccessPage'
import AccountSecurityPage from '@/modules/auth/pages/AccountSecurityPage'

// Restaurant portal
import DashboardPage from '@/modules/dashboard/pages/DashboardPage'
import BranchesPage from '@/modules/branches/pages/BranchesPage'
import StaffPage from '@/modules/staff/pages/StaffPage'
import RolesPage from '@/modules/staff/pages/RolesPage'
import ProductsPage from '@/modules/products/pages/ProductsPage'
import CategoriesPage from '@/modules/categories/pages/CategoriesPage'
import TablesPage from '@/modules/tables/pages/TablesPage'
import OrdersPage from '@/modules/orders/pages/OrdersPage'
import OrderDetailPage from '@/modules/orders/pages/OrderDetailPage'
import CustomersPage from '@/modules/customers/pages/CustomersPage'
import InventoryPage from '@/modules/inventory/pages/InventoryPage'
import RecipesPage from '@/modules/inventory/pages/RecipesPage'
import SuppliersPage from '@/modules/inventory/pages/SuppliersPage'
import PurchaseOrdersPage from '@/modules/inventory/pages/PurchaseOrdersPage'
import StockMovementsPage from '@/modules/inventory/pages/StockMovementsPage'
import WastagePage from '@/modules/inventory/pages/WastagePage'
import PaymentsPage from '@/modules/payments/pages/PaymentsPage'
import ShiftsPage from '@/modules/payments/pages/ShiftsPage'
import ReportsPage from '@/modules/reports/pages/ReportsPage'
import SettingsPage from '@/modules/settings/pages/SettingsPage'
import BusinessOnboardingPage from '@/modules/business/pages/BusinessOnboardingPage'
import ActiveModulesPage from '@/modules/business/pages/ActiveModulesPage'
import RetailPosPage from '@/modules/retail/pages/RetailPosPage'
import MobileScannerPage from '@/modules/retail/pages/MobileScannerPage'
import BatchExpiryPage from '@/modules/retail/pages/BatchExpiryPage'
import RetailOperationsPage from '@/modules/retail/pages/RetailOperationsPage'
import BarcodeLabelsPage from '@/modules/products/pages/BarcodeLabelsPage'
import GeneralStockPage from '@/modules/core-ops/pages/GeneralStockPage'
import ExpensesPage from '@/modules/core-ops/pages/ExpensesPage'
import LedgersPage from '@/modules/core-ops/pages/LedgersPage'
import CatalogExtensionsPage from '@/modules/core-ops/pages/CatalogExtensionsPage'
import ElectronicsServicePage from '@/modules/trade/pages/ElectronicsServicePage'
import TradeOrdersPage from '@/modules/trade/pages/TradeOrdersPage'
import ServiceBookingsPage from '@/modules/trade/pages/ServiceBookingsPage'
import SalesRegisterPage from '@/modules/sales/pages/SalesRegisterPage'
import FiscalOverviewPage from '@/modules/fiscal/pages/FiscalOverviewPage'
import BusinessCategoriesPage from '@/modules/platform/pages/BusinessCategoriesPage'
import ModuleRegistryPage from '@/modules/platform/pages/ModuleRegistryPage'
import SystemHealthPage from '@/modules/platform/pages/SystemHealthPage'
import BillingPage from '@/modules/subscriptions/pages/BillingPage'
import BillingInvoicesPage from '@/modules/subscriptions/pages/BillingInvoicesPage'
import BillingInvoiceDetailPage from '@/modules/subscriptions/pages/BillingInvoiceDetailPage'
import BillingPaymentsPage from '@/modules/subscriptions/pages/BillingPaymentsPage'
import BillingHistoryPage from '@/modules/subscriptions/pages/BillingHistoryPage'
import BillingProfilePage from '@/modules/subscriptions/pages/BillingProfilePage'
import NotificationsPage from '@/modules/notifications/pages/NotificationsPage'

// Operations
import PosPage from '@/modules/pos/pages/PosPage'
import KitchenPage from '@/modules/kitchen/pages/KitchenPage'

// Public
import PublicMenuPage from '@/modules/menu/pages/PublicMenuPage'
import OrderTrackingPage from '@/modules/menu/pages/OrderTrackingPage'

function SmartPosRoute() {
  const user = useAuthStore((s) => s.user)
  const enabledModules = (
    user?.tenant as { enabled_modules?: string[] } | null | undefined
  )?.enabled_modules ?? ['restaurant']

  if (!enabledModules.includes('restaurant')) {
    return <Navigate to="/pos/retail" replace />
  }
  return <PosPage />
}

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/password/reset/:token', element: <ResetPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },

  {
    path: '/menu/:restaurantSlug/:branchSlug',
    element: <MenuLayout />,
    children: [
      { index: true, element: <PublicMenuPage /> },
      { path: ':tableToken', element: <PublicMenuPage /> },
    ],
  },
  { path: '/track/:trackingToken', element: <OrderTrackingPage /> },

  {
    element: <RequireAuth />,
    children: [
      {
        element: <ThemeLayout />,
        children: [
          {
            path: '/account',
            element: <AccountPortalLayout />,
            children: [{ index: true, element: <AccountSecurityPage /> }],
          },
        ],
      },
      {
        element: <RequirePlatformAdmin />,
        children: [
          {
            element: <ThemeLayout />,
            children: [
              {
                element: <PlatformLayout />,
                children: [
                  { path: '/platform', element: <PlatformDashboardPage /> },
                  { path: '/platform/billing', element: <PlatformBillingDashboardPage /> },
                  { path: '/platform/billing/reports', element: <PlatformBillingReportsPage /> },
                  { path: '/platform/businesses', element: <RestaurantsPage /> },
                  { path: '/platform/businesses/:id', element: <RestaurantDetailPage /> },
                  { path: '/platform/restaurants', element: <RestaurantsPage /> },
                  { path: '/platform/restaurants/:id', element: <RestaurantDetailPage /> },
                  { path: '/platform/subscriptions', element: <SubscriptionsPage /> },
                  { path: '/platform/subscriptions/:id', element: <SubscriptionDetailPage /> },
                  { path: '/platform/invoices', element: <PlatformInvoicesPage /> },
                  { path: '/platform/invoices/:id', element: <PlatformInvoiceDetailPage /> },
                  { path: '/platform/plans', element: <PlansPage /> },
                  { path: '/platform/payments', element: <PlatformPaymentsPage /> },
                  { path: '/platform/payments/:id', element: <PlatformPaymentDetailPage /> },
                  { path: '/platform/analytics', element: <PlatformAnalyticsPage /> },
                  { path: '/platform/support', element: <SupportPage /> },
                  { path: '/platform/settings', element: <PlatformSettingsPage /> },
                  { path: '/platform/settings/payment-gateways', element: <PlatformPaymentGatewaysPage /> },
                  { path: '/platform/settings/billing', element: <PlatformBillingSettingsPage /> },
                  { path: '/platform/audit-logs', element: <AuditLogsPage /> },
                  { path: '/platform/access', element: <PlatformAccessPage /> },
                  { path: '/platform/business-categories', element: <BusinessCategoriesPage /> },
                  { path: '/platform/modules', element: <ModuleRegistryPage /> },
                  { path: '/platform/system-health', element: <SystemHealthPage /> },
                ],
              },
            ],
          },
        ],
      },
      {
        element: <RequireTenantUser />,
        children: [
          {
            element: <ThemeLayout />,
            children: [
              {
                element: <AppLayout />,
                children: [
                  { path: '/app', element: <DashboardPage /> },
                  { path: '/app/branches', element: <BranchesPage /> },
                  { path: '/app/staff', element: <StaffPage /> },
                  { path: '/app/staff/roles', element: <RolesPage /> },
                  { path: '/app/products', element: <ProductsPage /> },
                  { path: '/app/products/barcodes', element: <BarcodeLabelsPage /> },
                  { path: '/app/catalog/extensions', element: <CatalogExtensionsPage /> },
                  { path: '/app/categories', element: <CategoriesPage /> },
                  { path: '/app/tables', element: <TablesPage /> },
                  { path: '/app/orders', element: <OrdersPage /> },
                  { path: '/app/orders/:id', element: <OrderDetailPage /> },
                  { path: '/app/sales', element: <SalesRegisterPage /> },
                  { path: '/app/fiscal', element: <FiscalOverviewPage /> },
                  { path: '/app/customers', element: <CustomersPage /> },
                  { path: '/app/inventory', element: <InventoryPage /> },
                  { path: '/app/inventory/recipes', element: <RecipesPage /> },
                  { path: '/app/inventory/suppliers', element: <SuppliersPage /> },
                  { path: '/app/inventory/purchase-orders', element: <PurchaseOrdersPage /> },
                  { path: '/app/inventory/movements', element: <StockMovementsPage /> },
                  { path: '/app/inventory/wastage', element: <WastagePage /> },
                  { path: '/app/inventory/general-stock', element: <GeneralStockPage /> },
                  { path: '/app/inventory/batches', element: <BatchExpiryPage /> },
                  { path: '/app/retail/operations', element: <RetailOperationsPage /> },
                  { path: '/app/electronics/devices', element: <ElectronicsServicePage /> },
                  { path: '/app/trade/orders', element: <TradeOrdersPage /> },
                  { path: '/app/services/bookings', element: <ServiceBookingsPage /> },
                  { path: '/app/payments', element: <PaymentsPage /> },
                  { path: '/app/payments/shifts', element: <ShiftsPage /> },
                  { path: '/app/finance/expenses', element: <ExpensesPage /> },
                  { path: '/app/finance/ledgers', element: <LedgersPage /> },
                  { path: '/app/reports', element: <ReportsPage /> },
                  { path: '/app/settings', element: <SettingsPage /> },
                  { path: '/app/onboarding', element: <BusinessOnboardingPage /> },
                  { path: '/app/modules', element: <ActiveModulesPage /> },
                  { path: '/app/billing', element: <BillingPage /> },
                  { path: '/app/billing/invoices', element: <BillingInvoicesPage /> },
                  { path: '/app/billing/invoices/:id', element: <BillingInvoiceDetailPage /> },
                  { path: '/app/billing/payments', element: <BillingPaymentsPage /> },
                  { path: '/app/billing/history', element: <BillingHistoryPage /> },
                  { path: '/app/billing/profile', element: <BillingProfilePage /> },
                  { path: '/app/notifications', element: <NotificationsPage /> },
                ],
              },
              {
                element: <PosLayout />,
                children: [
                  { path: '/pos', element: <SmartPosRoute /> },
                  { path: '/pos/retail', element: <RetailPosPage /> },
                ],
              },
              { path: '/pos/scanner', element: <MobileScannerPage /> },
              {
                element: <KitchenLayout />,
                children: [{ path: '/kitchen', element: <KitchenPage /> }],
              },
            ],
          },
        ],
      },
    ],
  },

  { path: '*', element: <NotFoundPage /> },
])
