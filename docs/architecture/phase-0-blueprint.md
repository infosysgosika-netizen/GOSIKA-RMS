# GOSIKA Multi-Industry Platform — Phase 0 Implementation Blueprint & Role-Based Page Architecture

**Branch:** `feat/multi-industry-platform`  
**Date:** 2026-12-20  
**Scope:** Discovery, Inventory, Role-Based Architecture & Implementation Blueprint (no code or database changes made)  
**Prior Audits Referenced:**
- [GOSIKA_MULTI_INDUSTRY_EXPANSION_AUDIT.md](../multi-industry/GOSIKA_MULTI_INDUSTRY_EXPANSION_AUDIT.md)
- [IRD_BILLING_READINESS_AUDIT.md](../ird-billing/IRD_BILLING_READINESS_AUDIT.md)

---

## 1. Existing Implementation Inventory (Code-Verified)

| Area | Existing Status (Verified in Repo) | Key Evidence | Required Action |
|---|---|---|---|
| **Tenant / Workspace** | Existing (restaurant-oriented) | `app/Models/Tenant.php`, `app/Services/TenantProvisioningService.php` | Extend with `business_types`, `tenant_business_profiles`, `tenant_modules` |
| **Branch** | Existing | `app/Models/Branch.php`, `app/Http/Middleware/TenantContext.php` (`X-Branch-Id`) | Extend with `branch_module_settings`, `branch_pos_profiles` |
| **RBAC (Tenant)** | Existing (41 permissions in `PermissionSeeder`) | `database/seeders/PermissionSeeder.php`, `app/Http/Middleware/EnsurePermission.php` | Add module-scoped permissions (ledgers, returns, transfers, fiscal, industry) |
| **RBAC (Platform)** | Existing (19 permissions in `PlatformPermissionCatalog`) | `app/Support/PlatformPermissionCatalog.php`, `PlatformAccessController.php`, `2026_12_14_000002_create_platform_access_controls.php` | Extend with module registry, category management, system health & fiscal admin permissions |
| **Plan / Feature Entitlements** | Existing (14 flat keys in `PlanFeatureCatalog`) | `app/Support/PlanFeatureCatalog.php`, `app/Services/PlanEntitlementService.php` | Separate SaaS plan features from industry module registry & dependencies |
| **Product & Category** | Existing (restaurant-oriented) | `app/Models/Product.php`, `app/Models/Category.php`, `ProductController.php` | Generalize: product types (physical/service/bundle), attributes, brands, units, tax category |
| **Product Variant** | Partial (name, SKU, price, cost; no barcode/stock) | `app/Models/ProductVariant.php` | Extend with barcode, attribute combinations, variant-level stock, serial/batch hooks |
| **Inventory** | Ingredient-oriented only | `app/Models/Ingredient.php`, `InventoryStock.php`, `InventoryService.php`, `StockMovement.php` | Build general `warehouses`, `location_stock`, append-only `stock_movements`, transfers & adjustments alongside ingredient inventory |
| **Purchasing** | Restaurant ingredient POs only | `app/Models/PurchaseOrder.php`, `PurchaseOrderItem.php`, `InventoryController.php` | Build generic `purchase_documents`, partial receiving, purchase bills, returns & `supplier_ledger_entries` |
| **Sales & POS** | Order-oriented (`ORD-YYYYMMDD-RANDOM5`) | `app/Models/Order.php`, `OrderService.php`, `PosController.php`, `PosPage.tsx` | Keep restaurant `orders` intact; add shared `sales_documents`, `sales_document_lines`, `sales_payments` + adapter |
| **Customer Ledger** | Missing (basic CRM profile only) | `app/Models/Customer.php`, `CustomerController.php` | Build `customer_ledger_entries`, `customer_credit_limits`, payment allocation & aging |
| **Supplier Ledger** | Missing (`outstanding_balance` hardcoded `0`) | `app/Models/Supplier.php`, `InventoryController.php` | Build `supplier_ledger_entries`, `supplier_payments` & purchase bill reconciliation |
| **Returns & Credit Notes** | Missing for sales (`CreditNote` is SaaS-only) | `app/Models/CreditNote.php` (linked to `subscription_invoice_id`) | Build `sales_returns`, `sales_return_lines`, sales `credit_notes` linked to original `sales_documents` / invoices |
| **Tax Engine** | Partial & inconsistent (FE extracts inclusive VAT; BE adds on top) | `resources/js/modules/pos/store.ts`, `app/Services/OrderService.php` | Build server-authoritative `TaxCalculationService` with effective-dated `tax_categories` & `tax_rates` |
| **Fiscal Invoices & IRD** | Missing (`InvoiceSequence` is platform SaaS only) | `app/Models/InvoiceSequence.php`, `IRD_BILLING_READINESS_AUDIT.md` | Build `taxpayer_profiles`, `fiscal_years`, branch-scoped `invoice_sequences`, immutable `electronic_invoices`, audit hash chain & abstract CBMS adapter |
| **CBMS Integration** | Unverified (`cbapi.ird.gov.np` returned HTTP 404) | `docs/ird-billing/IRD_BILLING_READINESS_AUDIT.md` | Build interface & mock adapter only; **do not claim live IRD compliance** until official spec/sandbox verified |
| **Offline POS** | Missing | — | Defer to Phase 9 after fiscal rules are officially verified |
| **Notifications** | Existing | `NotificationController.php`, `NotificationsPage.tsx` | Extend with role-aware notification categories & preferences |
| **Payment Gateways** | Existing (eSewa ePay V2, env-scoped encrypted creds) | `EsewaGatewayConfiguration.php`, `EpayV2Gateway.php`, `EsewaPaymentService.php` | Generalize into provider abstraction while keeping eSewa working |
| **Preserved Restaurant Flows** | Existing & Tested | `TablesPage`, `KitchenPage`, `RecipesPage`, `WastagePage`, `PublicMenuPage`, `OrderTrackingPage`, `PosPage` | Preserve completely; connect checkout to shared sales core via adapter |

### Critical Preservation Rules
- Do **not** remove or break `/pos`, `/kitchen`, `/app/tables`, `/app/orders`, `/app/inventory/recipes`, `/app/inventory/wastage`, `/menu/:restaurantSlug/:branchSlug`, or `/track/:trackingToken`.
- Do **not** replace `orders` (restaurant operational orders) with generic `sales_documents`. Use an adapter.
- Do **not** modify existing `credit_notes` (SaaS subscription credit notes) to serve retail sales returns.

---

## 2. Complete Role Inventory

### Workspace 1 — Gosika Platform Administration (`is_platform_admin = true`)
Uses existing `platform_roles` / `PlatformPermissionCatalog` (19 keys today; expand as noted).

| # | Role | Primary Scope | Current Repo Status |
|---|---|---|---|
| 1 | **Super Admin** | Full platform control (`*` wildcard) | Existing |
| 2 | **Platform Administrator** | Businesses, modules, plans, users (scoped) | New role preset |
| 3 | **Support Manager** | Support tickets, announcements, safe diagnostics (no pricing/fiscal secrets) | New role preset |
| 4 | **Sales & CRM Manager** | Leads/onboarding businesses, trial tracking, subscription requests | New role preset |
| 5 | **Subscription & Billing Manager** | Plans, subscriptions, platform invoices, payments, refunds | New role preset |
| 6 | **Technical Operations Manager** | System health, queues, jobs, logs, storage, backups (no tenant financials) | New role preset |
| 7 | **Compliance & Fiscal Administrator** | Fiscal environments, CBMS monitoring, fiscal audit logs, official specs | New role preset |
| 8 | **Read-Only Platform Auditor** | View-only access across approved platform views, audit logs, reports | New role preset |

### Workspace 2 — Business Management (Tenant-Scoped, `BelongsToTenant`)
Uses existing `roles` / `permissions` (`PermissionSeeder`). Do not hardcode role names as authorization — enforce via permission keys + branch scope.

| # | Role | Default Branch Scope | Primary Workspace Focus |
|---|---|---|---|
| 1 | **Business Owner** | All branches | Full tenant control, modules, subscription, financials |
| 2 | **Business Administrator** | All branches | Day-to-day operations, staff, catalog, sales, purchases |
| 3 | **General Manager** | All or assigned branches | Cross-branch KPIs, approvals, operations, reports |
| 4 | **Branch Manager** | Assigned branch(es) only | Branch dashboard, POS, stock, transfers, branch staff, cash |
| 5 | **Accountant** | All or assigned | Invoices, ledgers, receivables, payables, tax, reconciliation |
| 6 | **Finance Manager** | All branches | Cash/bank, approvals, aging, expenses, financial reports |
| 7 | **Sales Manager** | All or assigned | Sales register, team targets, quotations, returns, customers |
| 8 | **Salesperson** | Assigned branch | Own customers, create sales, quotations, follow-ups |
| 9 | **Cashier** | Assigned branch | Fast POS, held sales, customer lookup, shift/cash register |
| 10 | **Inventory Manager** | All or assigned | Product stock, adjustments, transfers, valuation, batch/serial |
| 11 | **Warehouse Manager** | Assigned warehouse/branch | Receiving, dispatch, bin stock, transfer confirmation |
| 12 | **Purchase Manager** | All or assigned | Suppliers, POs, approvals, receiving, bills, supplier ledger |
| 13 | **Purchase Staff** | Assigned branch | Draft POs, receive deliveries, supplier lookups |
| 14 | **Customer Service Staff** | Assigned branch | Customer lookup, order status, returns intake |
| 15 | **HR Manager** | All or assigned | Employees, roles/assignments, attendance (when enabled) |
| 16 | **Employee** | Assigned branch | Profile, assigned operational tasks |
| 17 | **Auditor** | All or assigned (read-only) | Read-only sales, invoices, stock movements, ledgers, audit logs |

### Workspace 3 — Industry Operational Workspaces
Activated per tenant (`tenant_modules`) and optionally overridden per branch (`branch_module_settings`).

1. **Restaurant & Cafe** *(existing — preserve first-class)*
2. **General Store & Retail** *(first new industry launch — Phase 7)*
3. **Fashion & Clothing** *(Phase 8.1)*
4. **Wholesale & Distribution** *(Phase 8.2)*
5. **Electronics & Mobile** *(Phase 8.3)*
6. **Hardware & Building Materials** *(Phase 8.4)*
7. **Furniture & Home Appliances** *(Phase 8.5)*
8. **Cosmetics & Beauty** *(Phase 8.6)*
9. **Service-Based Businesses** *(Phase 8.7)*
10. **Pharmacy & Medical Store** *(Phase 10 — regulated; do not treat as simple retail)*

---

## 3. Complete Sidebar & Navigation Tree

### 3.1 Platform Administration Sidebar (`/platform/*`)
Groups:
1. **Overview**: Dashboard (`/platform`), System Health (`/platform/system-health`), Platform Activity (`/platform/activity`)
2. **Business Management**: All Businesses (`/platform/businesses` + alias `/platform/restaurants`), Categories (`/platform/business-categories`), Verification (`/platform/business-verification`)
3. **Subscriptions**: All Subscriptions (`/platform/subscriptions`), Subscription Requests (`/platform/subscription-requests`), Renewals (`/platform/subscriptions/renewals`)
4. **Plans & Pricing**: Plan Overview (`/platform/plans`), Pricing & Discounts (`/platform/plans/discounts`)
5. **Industries & Modules**: Industry Categories (`/platform/industries`), Module Registry (`/platform/modules`), Dependencies (`/platform/modules/dependencies`)
6. **User Management**: Users & Roles (`/platform/access`), Internal Staff (`/platform/access/staff`), Login Sessions (`/platform/access/sessions`)
7. **Finance & Revenue**: Billing Overview (`/platform/billing`), Invoices (`/platform/invoices`), Payments (`/platform/payments`), Billing Reports (`/platform/billing/reports`), Analytics (`/platform/analytics`)
8. **Fiscal & IRD Admin**: Fiscal Overview (`/platform/fiscal`), Integration Environments (`/platform/fiscal/environments`), Submission Monitoring (`/platform/fiscal/submissions`), Fiscal Audit Logs (`/platform/fiscal/audit`)
9. **Support Management**: Support Tickets (`/platform/support`), Announcements (`/platform/support/announcements`), Knowledge Base (`/platform/support/kb`)
10. **System Management**: System Settings (`/platform/settings`), Payment Gateways (`/platform/settings/payment-gateways`), Billing Settings (`/platform/settings/billing`), Queues & Jobs (`/platform/system/queues`), Logs (`/platform/system/logs`), Backups (`/platform/system/backups`)
11. **Security & Audit**: Audit Logs (`/platform/audit-logs`), Security Events (`/platform/security/events`)

### 3.2 Business Management Sidebar (`/app/*`, dynamically filtered by `tenant_modules` + permissions)
Groups (only rendered when module is enabled & user holds permission):
1. **Overview**: Dashboard (`/app`), Notifications (`/app/notifications`)
2. **Business**: Business Profile (`/app/settings`), Branches (`/app/branches`), Active Modules (`/app/modules`), Onboarding Setup (`/app/onboarding`)
3. **POS**: Retail POS (`/pos/retail`), Restaurant POS (`/pos` — if restaurant enabled), Held Sales (`/pos/held`), Shifts / Cash Registers (`/app/payments/shifts`)
4. **Sales & Billing**: Sales Register (`/app/sales`), Invoices (`/app/invoices`), Sales Returns (`/app/sales/returns`), Credit Notes (`/app/sales/credit-notes`), Restaurant Orders (`/app/orders` — if restaurant enabled)
5. **Catalog**: Products (`/app/products`), Categories (`/app/categories`), Brands (`/app/brands`), Attributes & Variants (`/app/attributes`), Units & Conversions (`/app/units`), Barcodes (`/app/barcodes`)
6. **Inventory**: Stock Overview (`/app/inventory/stock`), Warehouses (`/app/inventory/warehouses`), Stock Adjustments (`/app/inventory/adjustments`), Stock Transfers (`/app/inventory/transfers`), Stock Movements (`/app/inventory/movements`), Low Stock & Valuation (`/app/inventory/valuation`), Batch / Serial Registry (`/app/inventory/tracking`)
7. **Purchasing**: Suppliers (`/app/inventory/suppliers`), Purchase Orders (`/app/inventory/purchase-orders`), Goods Receiving (`/app/purchasing/receiving`), Purchase Bills (`/app/purchasing/bills`), Purchase Returns (`/app/purchasing/returns`), Supplier Payments (`/app/purchasing/payments`)
8. **Customers**: Customers (`/app/customers`), Customer Ledger (`/app/customers/ledger`), Payment Collection (`/app/customers/payments`), Receivables Aging (`/app/customers/aging`)
9. **Finance**: Payments (`/app/payments`), Expenses (`/app/finance/expenses`), Cash Register (`/app/finance/cash-register`), Bank Accounts (`/app/finance/banks`)
10. **Tax & Fiscal** *(when fiscal module enabled)*: Taxpayer Profile (`/app/fiscal/taxpayer`), Tax Configuration (`/app/fiscal/taxes`), Fiscal Invoices (`/app/fiscal/invoices`), CBMS Monitoring (`/app/fiscal/cbms`), Fiscal Audit (`/app/fiscal/audit`)
11. **Restaurant Module** *(shown only when `restaurant` module active)*: Kitchen Display (`/kitchen`), Tables & Floor (`/app/tables`), Ingredient Stock (`/app/inventory`), Recipes (`/app/inventory/recipes`), Wastage (`/app/inventory/wastage`)
12. **Team**: Employees (`/app/staff`), Roles & Permissions (`/app/staff/roles`)
13. **Reports**: Reports Overview (`/app/reports`)
14. **Settings**: Business Settings (`/app/settings`), Invoice & Receipt (`/app/settings/invoices`), Payment Gateways (`/app/settings/payments`), Subscription (`/app/billing`)

### 3.3 Role-Specific Focused Sidebars
- **Cashier**: Dashboard, Open POS (`/pos/retail` or `/pos`), Held Sales, Sales History, Customer Lookup, Cash Register, Shift Closing.
- **Branch Manager**: Branch Dashboard, Sales/POS/Returns, Branch Stock/Transfers/Adjustments, Branch Staff/Shifts, Cash Register, Branch Reports, Branch Settings.
- **Accountant / Finance**: Finance Dashboard, Invoices/Payments/Receivables/Credit Notes, Bills/Supplier Payments/Payables, Cash & Bank, Expenses, Tax & Fiscal, Reports, Audit.
- **Inventory / Warehouse Manager**: Inventory Dashboard, Product Stock, Warehouses, Movements, Adjustments, Transfers, Receiving, Low Stock, Valuation, Batch/Serial.
- **Purchase Manager**: Purchase Dashboard, Suppliers, POs, Receiving, Bills, Returns, Supplier Payments, Supplier Ledger, Reports.
- **Sales Manager / Salesperson**: Sales Dashboard, Customers, Create Sale, Sales/Quotations, Returns, Targets (Manager), Reports.

---

## 4. Existing Page Reuse, Extension & Missing Page Map

### 4.1 Existing Platform Pages (19 pages in `resources/js/modules/platform/pages/`)

| Existing Page | Route | Status | Action |
|---|---|---|---|
| `PlatformDashboardPage.tsx` | `/platform` | Existing | **Extend** (add category/module distribution, health widget) |
| `PlatformBillingDashboardPage.tsx` | `/platform/billing` | Existing | **Reuse** |
| `PlatformBillingReportsPage.tsx` | `/platform/billing/reports` | Existing | **Reuse** |
| `RestaurantsPage.tsx` | `/platform/restaurants` | Existing | **Generalize** into Businesses list (keep redirect/alias) |
| `RestaurantDetailPage.tsx` | `/platform/restaurants/:id` | Existing | **Generalize** tabs (add Modules, Category, Fiscal status) |
| `SubscriptionsPage.tsx` | `/platform/subscriptions` | Existing | **Reuse / Extend** (add status tabs, requests) |
| `SubscriptionDetailPage.tsx` | `/platform/subscriptions/:id` | Existing | **Reuse / Extend** (audit reason on manual change) |
| `PlatformInvoicesPage.tsx` | `/platform/invoices` | Existing | **Reuse** |
| `PlatformInvoiceDetailPage.tsx` | `/platform/invoices/:id` | Existing | **Reuse** |
| `PlansPage.tsx` | `/platform/plans` | Existing | **Extend** (module entitlements per plan) |
| `PlatformPaymentsPage.tsx` | `/platform/payments` | Existing | **Reuse** |
| `PlatformPaymentDetailPage.tsx` | `/platform/payments/:id` | Existing | **Reuse** |
| `PlatformAnalyticsPage.tsx` | `/platform/analytics` | Existing | **Extend** (industry & module usage) |
| `SupportPage.tsx` | `/platform/support` | Existing | **Reuse / Extend** (internal notes flag) |
| `PlatformSettingsPage.tsx` | `/platform/settings` | Existing | **Reuse** |
| `PlatformPaymentGatewaysPage.tsx` | `/platform/settings/payment-gateways` | Existing | **Reuse** |
| `PlatformBillingSettingsPage.tsx` | `/platform/settings/billing` | Existing | **Reuse** |
| `AuditLogsPage.tsx` | `/platform/audit-logs` | Existing | **Reuse / Extend** (filter by category/action) |
| `PlatformAccessPage.tsx` | `/platform/access` | Existing | **Reuse / Extend** (sessions, staff presets) |

### 4.2 Existing Tenant & Operations Pages (27 pages)

| Existing Page | Route | Status | Action |
|---|---|---|---|
| `DashboardPage.tsx` | `/app` | Existing | **Extend** (module-aware widgets; restaurant widgets only when active) |
| `BranchesPage.tsx` | `/app/branches` | Existing | **Extend** (link to Branch Settings & POS Profile) |
| `StaffPage.tsx` | `/app/staff` | Existing | **Reuse / Extend** |
| `RolesPage.tsx` | `/app/staff/roles` | Existing | **Extend** (group permissions by module) |
| `ProductsPage.tsx` | `/app/products` | Existing | **Extend** (product type, barcode, brand, unit, tax category, variant matrix) |
| `CategoriesPage.tsx` | `/app/categories` | Existing | **Reuse** |
| `TablesPage.tsx` | `/app/tables` | Existing | **Preserve** (Restaurant module) |
| `OrdersPage.tsx` | `/app/orders` | Existing | **Preserve** (Restaurant operational orders) |
| `OrderDetailPage.tsx` | `/app/orders/:id` | Existing | **Preserve** (link to linked Sales Document when finalized) |
| `CustomersPage.tsx` | `/app/customers` | Existing | **Extend** (PAN/VAT, credit limit, outstanding balance link to ledger) |
| `InventoryPage.tsx` | `/app/inventory` | Existing | **Preserve** (Restaurant ingredient stock) |
| `RecipesPage.tsx` | `/app/inventory/recipes` | Existing | **Preserve** (Restaurant module) |
| `SuppliersPage.tsx` | `/app/inventory/suppliers` | Existing | **Extend** (real payable balance, PAN/VAT, ledger link) |
| `PurchaseOrdersPage.tsx` | `/app/inventory/purchase-orders` | Existing | **Extend** (support generic product/variant lines alongside ingredients) |
| `StockMovementsPage.tsx` | `/app/inventory/movements` | Existing | **Extend** (show warehouse/location & product/variant movements) |
| `WastagePage.tsx` | `/app/inventory/wastage` | Existing | **Preserve** (Restaurant module) |
| `PaymentsPage.tsx` | `/app/payments` | Existing | **Reuse / Extend** (allocations, source document link) |
| `ShiftsPage.tsx` | `/app/payments/shifts` | Existing | **Reuse / Extend** (reconcile cash refunds/expenses) |
| `ReportsPage.tsx` | `/app/reports` | Existing | **Extend** (categorized tabs: Sales, Purchase, Inventory, Finance, Fiscal, Industry) |
| `SettingsPage.tsx` | `/app/settings` | Existing | **Extend** (add Business Profile, Modules, Tax/Invoice tabs) |
| `BillingPage.tsx` + 5 subpages | `/app/billing/*` | Existing | **Reuse** (SaaS subscription billing) |
| `NotificationsPage.tsx` | `/app/notifications` | Existing | **Extend** (category filters & preferences) |
| `PosPage.tsx` | `/pos` | Existing | **Preserve** (Restaurant POS adapter) |
| `KitchenPage.tsx` | `/kitchen` | Existing | **Preserve** (Restaurant module) |
| `PublicMenuPage.tsx` | `/menu/:slug/:branch` | Existing | **Preserve** (Restaurant QR ordering) |
| `OrderTrackingPage.tsx` | `/track/:token` | Existing | **Preserve** (Restaurant QR tracking) |
| `AccountSecurityPage.tsx` | `/account` | Existing | **Reuse** |

### 4.3 Missing Pages to Create (New Build List)

| Priority | Module | New Page | Proposed Route |
|---|---|---|---|
| **P1 (Phase 1)** | Business | Business Setup Wizard | `/app/onboarding` |
| **P1 (Phase 1)** | Business | Active Modules & Category Selection | `/app/modules` |
| **P1 (Phase 1)** | Platform | Business Category Management | `/platform/business-categories` |
| **P1 (Phase 1)** | Platform | Module Registry | `/platform/modules` |
| **P1 (Phase 1)** | Platform | System Health | `/platform/system-health` |
| **P2 (Phase 2)** | Catalog | Product Create/Edit Full Page & Detail Page | `/app/products/new`, `/app/products/:id` |
| **P2 (Phase 2)** | Catalog | Brands, Attributes, Units & Barcodes | `/app/brands`, `/app/attributes`, `/app/units`, `/app/barcodes` |
| **P3 (Phase 3)** | Inventory | Product Stock Overview | `/app/inventory/stock` |
| **P3 (Phase 3)** | Inventory | Warehouses / Locations | `/app/inventory/warehouses` |
| **P3 (Phase 3)** | Inventory | Stock Adjustments | `/app/inventory/adjustments` |
| **P3 (Phase 3)** | Inventory | Stock Transfers | `/app/inventory/transfers` |
| **P3 (Phase 3)** | Purchasing | Goods Receiving (partial/full) | `/app/purchasing/receiving` |
| **P3 (Phase 3)** | Purchasing | Purchase Bills, Returns & Supplier Payments | `/app/purchasing/bills`, `/returns`, `/payments` |
| **P4 (Phase 4)** | Sales | Sales Register & Invoice Detail | `/app/sales`, `/app/invoices/:id` |
| **P4 (Phase 4)** | Sales | Held Sales & POS Receipt | `/pos/held`, `/app/invoices/:id/receipt` |
| **P5 (Phase 5)** | Customers | Customer Detail, Ledger, Payment Collection, Aging | `/app/customers/:id`, `/ledger`, `/payments`, `/aging` |
| **P5 (Phase 5)** | Sales | Sales Returns & Credit Notes | `/app/sales/returns`, `/app/sales/credit-notes` |
| **P5 (Phase 5)** | Finance | Expenses & Bank Accounts / Cash Register | `/app/finance/expenses`, `/banks`, `/cash-register` |
| **P6 (Phase 6)** | Fiscal | Taxpayer Profile & Tax Configuration | `/app/fiscal/taxpayer`, `/app/fiscal/taxes` |
| **P6 (Phase 6)** | Fiscal | Fiscal Invoice Register & Detail | `/app/fiscal/invoices`, `/app/fiscal/invoices/:id` |
| **P6 (Phase 6)** | Fiscal | CBMS Submission Monitor & Fiscal Audit | `/app/fiscal/cbms`, `/app/fiscal/audit` |
| **P6 (Phase 6)** | Platform | Platform Fiscal Administration | `/platform/fiscal/*` |
| **P7 (Phase 7)** | Retail | Dedicated Retail POS (barcode-first) | `/pos/retail` |
| **P8 (Phase 8)** | Industry | Fashion Variant Matrix & Labels | `/fashion/*` |
| **P8 (Phase 8)** | Industry | Wholesale Price Lists & Delivery Notes | `/wholesale/*` |
| **P8 (Phase 8)** | Industry | Electronics Serial/IMEI & Warranty | `/electronics/*` |
| **P8 (Phase 8)** | Industry | Hardware Units & Measurement Billing | `/hardware/*` |
| **P8 (Phase 8)** | Industry | Service Bookings & Job Cards | `/services/*` |
| **P9 (Phase 9)** | Offline | Offline Device Registry & Sync Conflicts | `/app/offline/*` |
| **P10 (Phase 10)** | Pharmacy | Medicine Batch/Expiry/Regulatory *(after verification)* | `/pharmacy/*` |

---

## 5. Role-Permission Matrix (High-Level Summary)

| Domain / Action | Owner | Biz Admin | Branch Mgr | Accountant | Cashier | Inventory Mgr | Purchase Mgr | Sales Mgr | Auditor |
|---|---|---|---|---|---|---|---|---|---|
| Dashboard (`dashboard.view`) | All | All | Branch | Finance | Limited | Inventory | Purchase | Sales | Read |
| POS Retail/Rest (`orders.create`) | Yes | Yes | Branch | Optional | Yes | No | No | Yes | No |
| Products (`products.*`) | Manage | Manage | View/Edit | View | Search | Manage | View | View | View |
| Inventory (`inventory.*`) | Manage | Manage | Branch | View | No | Manage | View | View | View |
| Stock Transfer (`transfers.*`) | Manage | Manage | Branch | View | No | Manage | View | No | View |
| Purchasing (`purchase-orders.*`) | Manage | Manage | Branch | View/Bill | No | Receive | Manage | No | View |
| Customers (`customers.*`) | Manage | Manage | Branch | View | Lookup | No | No | Manage | View |
| Customer Ledger (`ledgers.customer.*`) | Manage | View | Branch | Manage | Limited | No | No | View | View |
| Supplier Ledger (`ledgers.supplier.*`) | Manage | View | Branch | Manage | No | Limited | Manage | No | View |
| Sales Returns (`returns.*`) | Manage | Approve | Branch | Manage | Intake | Receive | No | Approve | View |
| Payments & Shifts (`payments.*`, `shifts.*`) | Manage | Manage | Branch | Reconcile | Own shift | No | Supplier | View | View |
| Expenses (`expenses.*`) | Manage | Approve | Branch | Manage | No | No | No | No | View |
| Fiscal / Tax (`fiscal.*`) | Authorized | No | No | Authorized | No | No | No | No | View |
| Reports (`reports.*`) | All | All | Branch | Financial | Own | Inventory | Purchase | Sales | Read |
| Modules / Settings (`settings.*`, `modules.*`) | Manage | Scoped | Branch only | No | No | No | No | No | No |
| Subscription (`subscription.*`) | Manage | No | No | View | No | No | No | No | No |
| Platform Admin (`platform.*`) | No | No | No | No | No | No | No | No | No |

*Existing 41 tenant permission keys and 19 platform permission keys remain unchanged and backward-compatible. New permissions are additive.*

---

## 6. Workspace & Route Architecture

Keep existing URL prefixes to avoid breaking links, bookmarks, or tests:
- `/login`, `/forgot-password`, `/reset-password` — Auth (single shared Sanctum auth)
- `/account` — User account security portal (all authenticated users)
- `/menu/:restaurantSlug/:branchSlug`, `/track/:trackingToken` — Public QR ordering
- `/platform/*` — Workspace 1: Platform Administration (`RequirePlatformAdmin`)
- `/app/*` — Workspace 2: Business Management (`RequireTenantUser` + module guard + permission guard)
- `/pos` — Preserved Restaurant POS (`PosLayout`)
- `/pos/retail` — New Retail POS (`PosLayout` with retail adapter, **no restaurant conditionals**)
- `/kitchen` — Preserved Restaurant Kitchen Display (`KitchenLayout`)
- `/fashion/*`, `/wholesale/*`, `/electronics/*`, `/hardware/*`, `/services/*`, `/pharmacy/*` — Industry module routes added in Phases 8–10

---

## 7. Target Modular Monolith Domain Boundaries & Dependencies

```text
Phase 1: Business Core     -> business_types, tenant_business_profiles, tenant_modules,
                              branch_module_settings, branch_pos_profiles
Phase 2: Shared Catalog    -> product_types, product_attributes, variant_attributes,
                              product_barcodes, product_units, unit_conversions, product_prices
Phase 3: Inventory & PO    -> warehouses, location_stock, stock_movements (append-only),
                              stock_adjustments, stock_transfers, purchase_documents,
                              purchase_receipts, supplier_ledger_entries, supplier_payments
Phase 4: Sales & Payments  -> sales_documents, sales_document_lines, sales_payments,
                              sales_payment_allocations, RestaurantOrderSalesAdapter
Phase 5: Returns & Ledgers -> sales_returns, sales_return_lines, sales credit_notes,
                              customer_ledger_entries, customer_credit_limits, expenses
Phase 6: Tax & Fiscal      -> taxpayer_profiles, tax_categories, tax_rates, fiscal_years,
                              fiscal invoice_sequences, electronic_invoices, cbms_submissions,
                              invoice_reprints, invoice_audit_events (hash-chained)
Phase 7: Retail Launch     -> Retail POS adapter, barcode scan flow, retail dashboard/reports
Phase 8: More Industries   -> Fashion, Wholesale, Electronics, Hardware, Cosmetics, Services
Phase 9: Offline & Scale   -> offline_devices, offline_sync_events, conflict resolution
Phase 10: Regulated        -> Pharmacy (only after official Nepal compliance verification)
```

---

## 8. UI/UX Design System Tokens

| Token | Value | Usage |
|---|---|---|
| Primary | `#2563EB` (hover `#1D4ED8`) | Main CTA buttons, active highlights |
| Sidebar | `#111827` | Unified dark sidebar across all workspaces |
| Background | `#F8FAFC` | Main content canvas |
| Surface / Card | `#FFFFFF` | Cards, forms, tables |
| Main / Secondary / Muted Text | `#0F172A` / `#64748B` / `#94A3B8` | Typography hierarchy |
| Border / Divider | `#E2E8F0` / `#F1F5F9` | Subtle structural borders |
| Success | `#16A34A` (bg `#F0FDF4`) | Receive stock, confirm payment, in stock |
| Warning | `#D97706` (bg `#FFFBEB`) | Low stock, caution actions |
| Danger | `#DC2626` (bg `#FEF2F2`) | Destructive actions (confirmation required) |
| Info | `#0284C7` (bg `#F0F9FF`) | Informational badges |

Every button must implement default, hover, focus, active, disabled, and loading states, and prevent duplicate submission. Every list must support loading, empty, error, search, filter, sort, and permission-aware actions.

---

## 9. Assumptions & Items Requiring Confirmation Before Phase 1 Coding

1. **Multi-module tenant policy:** Blueprint assumes **one primary business category + multiple optional enabled modules** per tenant, with per-branch overrides (per Expansion Audit recommendation).
2. **Existing route compatibility:** Keeping `/app/*` and `/platform/restaurants` (aliased/generalized to Businesses) preserves existing bookmarks and tests while introducing new generic routes.
3. **IRD CBMS compliance:** Live CBMS endpoint schema and offline billing rules are **unverified** (`cbapi.ird.gov.np` returned HTTP 404 during audit). Phase 6 will build only the internal fiscal core and a mock/abstract adapter until official IRD specifications are supplied.
4. **Dirty working tree on branch:** Before switching to `feat/multi-industry-platform`, the working tree already had uncommitted eSewa environment-scoping changes and the two audit markdown files. We should confirm whether to keep those as-is or commit them separately before starting Phase 1 implementation.

---

## 10. Phase 1 Ready Checklist (Next Step After Review)

- [ ] Review and approve this Phase 0 blueprint.
- [ ] Approve multi-module tenant policy & route structure.
- [ ] Begin **Phase 1 — Business & Module Foundation**:
  - Migrations: `business_types`, `tenant_business_profiles`, `tenant_modules`, `branch_module_settings`, `branch_pos_profiles`.
  - Seeder: 14 business categories + core module registry (`restaurant`, `retail`, etc.).
  - Services: `BusinessModuleService` integrated with `PlanEntitlementService` and `TenantContext`.
  - APIs: Business profile, category list, tenant module activation, branch POS/module config.
  - UI: Backend-driven `navigation.ts`, `/app/onboarding`, `/app/modules`, `/platform/business-categories`, `/platform/modules`.
  - Tests: Tenant isolation, module entitlements, existing restaurant regression suite.
