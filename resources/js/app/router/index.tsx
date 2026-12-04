import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PlatformLayout } from '@/components/layout/PlatformLayout'
import { PosLayout } from '@/components/layout/PosLayout'
import { KitchenLayout } from '@/components/layout/KitchenLayout'
import { MenuLayout } from '@/components/layout/MenuLayout'
import { ThemeLayout } from '@/components/layout/ThemeLayout'
import { RequireAuth, RequirePlatformAdmin, RequireTenantUser } from '@/app/router/guards'
import NotFoundPage from '@/app/router/NotFoundPage'

import LoginPage from '@/modules/auth/pages/LoginPage'
import ForgotPasswordPage from '@/modules/auth/pages/ForgotPasswordPage'
import ResetPasswordPage from '@/modules/auth/pages/ResetPasswordPage'

// Platform portal
import PlatformDashboardPage from '@/modules/platform/pages/PlatformDashboardPage'
import RestaurantsPage from '@/modules/platform/pages/RestaurantsPage'
import RestaurantDetailPage from '@/modules/platform/pages/RestaurantDetailPage'
import SubscriptionsPage from '@/modules/platform/pages/SubscriptionsPage'
import PlansPage from '@/modules/platform/pages/PlansPage'
import PlatformPaymentsPage from '@/modules/platform/pages/PlatformPaymentsPage'
import PlatformAnalyticsPage from '@/modules/platform/pages/PlatformAnalyticsPage'
import SupportPage from '@/modules/platform/pages/SupportPage'
import PlatformSettingsPage from '@/modules/platform/pages/PlatformSettingsPage'
import AuditLogsPage from '@/modules/platform/pages/AuditLogsPage'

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
import BillingPage from '@/modules/subscriptions/pages/BillingPage'
import NotificationsPage from '@/modules/notifications/pages/NotificationsPage'

// Operations
import PosPage from '@/modules/pos/pages/PosPage'
import KitchenPage from '@/modules/kitchen/pages/KitchenPage'

// Public
import PublicMenuPage from '@/modules/menu/pages/PublicMenuPage'
import OrderTrackingPage from '@/modules/menu/pages/OrderTrackingPage'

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
        element: <RequirePlatformAdmin />,
        children: [
          {
            element: <ThemeLayout />,
            children: [
              {
                element: <PlatformLayout />,
                children: [
                  { path: '/platform', element: <PlatformDashboardPage /> },
                  { path: '/platform/restaurants', element: <RestaurantsPage /> },
                  { path: '/platform/restaurants/:id', element: <RestaurantDetailPage /> },
                  { path: '/platform/subscriptions', element: <SubscriptionsPage /> },
                  { path: '/platform/plans', element: <PlansPage /> },
                  { path: '/platform/payments', element: <PlatformPaymentsPage /> },
                  { path: '/platform/analytics', element: <PlatformAnalyticsPage /> },
                  { path: '/platform/support', element: <SupportPage /> },
                  { path: '/platform/settings', element: <PlatformSettingsPage /> },
                  { path: '/platform/audit-logs', element: <AuditLogsPage /> },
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
                  { path: '/app/categories', element: <CategoriesPage /> },
                  { path: '/app/tables', element: <TablesPage /> },
                  { path: '/app/orders', element: <OrdersPage /> },
                  { path: '/app/orders/:id', element: <OrderDetailPage /> },
                  { path: '/app/customers', element: <CustomersPage /> },
                  { path: '/app/inventory', element: <InventoryPage /> },
                  { path: '/app/inventory/recipes', element: <RecipesPage /> },
                  { path: '/app/inventory/suppliers', element: <SuppliersPage /> },
                  { path: '/app/inventory/purchase-orders', element: <PurchaseOrdersPage /> },
                  { path: '/app/inventory/movements', element: <StockMovementsPage /> },
                  { path: '/app/inventory/wastage', element: <WastagePage /> },
                  { path: '/app/payments', element: <PaymentsPage /> },
                  { path: '/app/payments/shifts', element: <ShiftsPage /> },
                  { path: '/app/reports', element: <ReportsPage /> },
                  { path: '/app/settings', element: <SettingsPage /> },
                  { path: '/app/billing', element: <BillingPage /> },
                  { path: '/app/notifications', element: <NotificationsPage /> },
                ],
              },
              {
                element: <PosLayout />,
                children: [{ path: '/pos', element: <PosPage /> }],
              },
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
