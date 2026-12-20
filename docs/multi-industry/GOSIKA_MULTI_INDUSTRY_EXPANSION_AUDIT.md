# GOSIKA — Existing Architecture & Multi-Industry Expansion Audit

**Audit date:** 2026-12-20  
**Scope:** Read-only architecture and codebase audit  
**Related prior audit:** [IRD/Billing Readiness Audit](../ird-billing/IRD_BILLING_READINESS_AUDIT.md)  
**Audit rule:** No implementation, migration, database record, configuration or source file change was made.

## Part A — Current Architecture

### A.1 Actual technology and application structure

Gosika is a Laravel 12 application using:

- Laravel Sanctum authentication.
- A React/Inertia-style SPA API architecture. The API is under `/api/v1`; React uses React Router and TanStack Query.
- MySQL-compatible relational data and tenant/branch scoped Eloquent models.
- A SaaS subscription and feature-entitlement layer.
- Restaurant, POS, kitchen, catalog, inventory, finance, CRM, reporting and platform-administration modules.
- Laravel queue/database jobs for email and billing lifecycle tasks.

The primary application entry points are:

- API routing: [api.php](/d:/GRM%20-%20Open%20code/routes/api.php:1)
- Restaurant routes: [restaurant.php](/d:/GRM%20-%20Open%20code/routes/v1/restaurant.php:1)
- POS routes: [pos.php](/d:/GRM%20-%20Open%20code/routes/v1/operations/pos.php:1)
- Tenant middleware: [TenantContext.php](/d:/GRM%20-%20Open%20code/app/Http/Middleware/TenantContext.php:11)
- Tenant Eloquent scope: [BelongsToTenant.php](/d:/GRM%20-%20Open%20code/app/Models/Concerns/BelongsToTenant.php:8)
- React router: [index.tsx](/d:/GRM%20-%20Open%20code/resources/js/app/router/index.tsx:1)

### A.2 Tenant and SaaS model

Each account is represented by a `Tenant`. A tenant has:

- Owner identity and profile.
- Main tenant/restaurant settings.
- One or more branches.
- Users and tenant roles.
- An active/trial subscription.
- SaaS plan limits and feature overrides.

Evidence:

- Tenant schema: [0001 tenant migration](/d:/GRM%20-%20Open%20code/database/migrations/2026_01_01_000001_create_tenants_table.php:8)
- Tenant model: [Tenant.php](/d:/GRM%20-%20Open%20code/app/Models/Tenant.php:10)
- Provisioning: [TenantProvisioningService.php](/d:/GRM%20-%20Open%20code/app/Services/TenantProvisioningService.php:21)
- Feature filtering: [PlanEntitlementService.php](/d:/GRM%20-%20Open%20code/app/Services/PlanEntitlementService.php:15)

The SaaS plan feature model currently contains restaurant-oriented feature keys such as `catalog`, `floor`, `kitchen`, `inventory`, `finance` and `settings`. It is not a generic industry-module catalog.

There is no tenant business category field or industry selection. Every provisioned tenant is described and seeded as a restaurant. The platform calls the tenant a restaurant in the creation and detail controllers.

Evidence:

- Restaurant provision: [TenantProvisioningService.php](/d:/GRM%20-%20Open%20code/app/Services/TenantProvisioningService.php:21)
- Platform restaurant naming: [PlatformRestaurantController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Platform/PlatformRestaurantController.php:21)
- Feature catalog: [PlanFeatureCatalog.php](/d:/GRM%20-%20Open%20code/app/Support/PlanFeatureCatalog.php:5)

### A.3 Branch model

Branches are tenant-owned outlets with code, slug, address, manager and JSON settings.

Evidence:

- [branch migration](/d:/GRM%20-%20Open%20code/database/migrations/2026_01_01_000003_create_branches_table.php:8)
- [Branch.php](/d:/GRM%20-%20Open%20code/app/Models/Branch.php:10)

Request branch selection is carried by `X-Branch-Id`. TenantContext validates that the selected branch belongs to the tenant and is assigned to the user unless owner/branch-management permission or unassigned staff grants broader access.

Evidence:

- [TenantContext.php](/d:/GRM%20-%20Open%20code/app/Http/Middleware/TenantContext.php:11)

This is a good base for branch inventory and POS configuration, but branch JSON settings are not a robust typed configuration model.

### A.4 Restaurant order workflow

The POS flow is:

1. POS menu loads categories/products/settings.
2. React cart captures order type, branch/table/customer/items/modifiers/discount/tip.
3. `PosController` validates and calls `OrderService`.
4. `OrderService` creates an operational order and snapshots product/variant/modifier values.
5. Recalculation computes subtotal, discount, tax, service charge and tip.
6. Checkout creates one or more `OrderPayment` records.
7. Fully paid POS orders become completed and trigger inventory consumption and receipt generation.

Evidence:

- [PosController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Operations/PosController.php:21)
- [OrderService.php](/d:/GRM%20-%20Open%20code/app/Services/OrderService.php:21)
- [POS React page](/d:/GRM%20-%20Open%20code/resources/js/modules/pos/pages/PosPage.tsx:60)

The order number is a random restaurant operational reference (`ORD-YYYYMMDD-RANDOM5`). It is not a transactional invoice or general multi-industry sales invoice.

Evidence:

- [OrderService.php](/d:/GRM%20-%20Open%20code/app/Services/OrderService.php:527)

### A.5 Current catalog and inventory model

The current product model supports:

- Name, slug, SKU, barcode, description and image.
- Base and cost prices.
- Product-level tax rate.
- Category.
- Product variants with name, SKU, price and cost.
- Modifier groups/options.
- Stock tracking flag.
- Featured/availability/sort fields.

Evidence:

- [Product.php](/d:/GRM%20-%20Open%20code/app/Models/Product.php:10)
- [ProductVariant.php](/d:/GRM%20-%20Open%20code/app/Models/ProductVariant.php:8)
- [ProductController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Restaurant/ProductController.php:11)

Inventory is ingredient-oriented, not general sellable-product inventory:

- `Ingredient` and `InventoryStock`.
- Branch-level stock of an ingredient.
- Stock adjustment, transfer, wastage and movement.
- Purchase orders and supplier receiving.
- Recipes connect products to ingredients and consume ingredients on restaurant order completion.

Evidence:

- [domain migration](/d:/GRM%20-%20Open%20code/database/migrations/2026_01_01_000010_create_restaurant_domain_tables.php:220)
- [InventoryService.php](/d:/GRM%20-%20Open%20code/app/Services/InventoryService.php:14)
- [InventoryController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Restaurant/InventoryController.php:21)

The system does not track stock quantity at `ProductVariant` or general product level. The `track_stock` product flag is not implemented by a `Product` stock table.

### A.6 Customer and supplier model

Customers support name, phone, email, address, DOB, loyalty points, spend, order count and notes.

Evidence:

- [Customer.php](/d:/GRM%20-%20Open%20code/app/Models/Customer.php:8)
- [CustomerController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Restaurant/CustomerController.php:12)

There is no customer ledger, opening balance, credit limit, invoice aging or credit-sale payment schedule.

Suppliers support basic identity, payment terms and purchase orders. A supplier’s `outstanding_balance` is returned as hardcoded `0` in the controller, and no payable ledger or purchase payment model was found.

Evidence:

- [Supplier.php](/d:/GRM%20-%20Open%20code/app/Models/Supplier.php:8)
- [InventoryController.php](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Restaurant/InventoryController.php:339)

### A.7 Frontend architecture

React modules are separated by domain:

- Auth, dashboard, branches, staff, roles.
- Products/categories, tables.
- Orders, POS, kitchen, public QR menu.
- Customers, inventory, purchases, wastage.
- Payments/shifts, reports, settings and SaaS billing.

Navigation is centralized in [navigation.ts](/d:/GRM%20-%20Open%20code/resources/js/app/navigation.ts:1). It is explicitly restaurant-oriented: Point of Sale, Kitchen Display, Tables & Floor, Recipes and a restaurant workspace.

React Router also has explicit restaurant and platform layouts in [index.tsx](/d:/GRM%20-%20Open%20code/resources/js/app/router/index.tsx:1).

The frontend is modular enough to accept new modules, but it lacks a generic business-type/module registry and mostly uses flat restaurant route names.

### A.8 Security and isolation

Authentication uses Sanctum. Every restaurant route is behind `auth:sanctum` and `tenant.context`.

Evidence:

- [restaurant routes](/d:/GRM%20-%20Open%20code/routes/v1/restaurant.php:1)
- [operations routes](/d:/GRM%20-%20Open%20code/routes/v1/operations.php:1)

Most tenant-owned Eloquent models use `BelongsToTenant`, and controllers perform explicit tenant ID filtering. Tests cover cross-tenant reads/modifications and cross-tenant branch headers.

Evidence:

- [TenantIsolationAndRbacTest.php](/d:/GRM%20-%20Open%20code/tests/Feature/TenantIsolationAndRbacTest.php:1)

Main expansion risk: large parts of the platform use explicit tenant IDs plus `withoutGlobalScope('tenant')`, so adding generic core modules requires consistent scope and foreign-key validation.

## Part B — Existing Reusable Features

| Feature | Current implementation | Reuse classification | Required work |
|---|---|---|---|
| Tenant/workspace | `Tenant`, settings, users, subscriptions | **Reusable with configuration** | Add business category/module configuration |
| Branches/outlets | Branch model, staff assignment, branch headers | **Reusable** | Typed POS/config/warehouse profile |
| Users/RBAC | Users, roles, permissions, branch assignment | **Reusable** | Add module scope and configurable permission catalogs |
| SaaS plan limits | Plans, subscriptions, feature keys, overrides | **Reusable with modification** | Separate module entitlements from restaurant plan features |
| Categories | Tenant category with slug/soft delete | **Reusable** | Generic category hierarchy/attributes |
| Products | Name, SKU, barcode, price, cost, variants | **Reusable with modification** | Product type, variant attributes, effective prices, service/bundle support |
| Product variants | Name/SKU/price/cost, not barcode/stock | **Reusable with modification** | Barcode, attributes, stock, serial/batch support |
| Suppliers | Supplier profile | **Reusable** | Payables ledger, supplier documents and partial receive |
| Customers | Profile and order history | **Reusable with modification** | Ledger, PAN/tax profile, credit limit, opening balance |
| Purchase orders | Ingredient purchase and receiving | **Reusable with modification** | Generic purchasable item/variant, landed cost, taxes |
| Stock movement | Ledger-like ingredient movement | **Reusable with modification** | Product/variant/location, inventory lot and valuation |
| Branch stock | Ingredient quantity/avg cost | **Reusable with modification** | General product/location stock |
| Shifts/cash register | Opening float, close counts and sales | **Reusable** | Cash register and transaction/reconciliation extensions |
| Split payments | Checkout supports multiple payments | **Reusable** | Formal sales transaction/entity and payment allocation |
| Discounts | Fixed/percentage order discount | **Reusable with configuration** | Line/order discounts and discount rules |
| Tax settings | Generic tax-inclusive flag and product tax rate | **Reusable with redesign** | Server-authoritative tax categories/rules |
| Payment gateway | eSewa and environment-scoped encrypted credentials | **Reusable** | Abstract payment providers and tenant environment credentials |
| Receipt | Runtime receipt and printable layouts | **Reusable with configuration** | Document template/layout engine |
| Reports | Date/branch and CSV framework | **Reusable with redesign** | Fiscal, sales, receivable, payable and stock reports |
| Audit logs | Audit/activity records | **Reusable with redesign** | Immutable append-only entity history/hash chain |
| Offline foundation | eSewa transaction idempotency and payment references | **Not reusable as offline POS** | Local queue/database and reconciliation |

## Part C — Restaurant-Specific Dependencies

### C.1 Features that should remain restaurant-specific

| Component | Evidence | Rationale |
|---|---|---|
| Dining areas/tables | `dining_areas`, `restaurant_tables`, table QR tokens | General POS does not inherently have table floor plans |
| Table/seat/order occupancy | [PosController](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Operations/PosController.php:54) | Restaurant-only table state machine |
| Kitchen display/KOT | `KitchenController`, `OrderStatusHistory` and kitchen layout | Not required for retail or service billing |
| Preparation station/modifiers | `ModifierGroup`, `Modifier`, `station` | Restaurant menu-specific, but modifiers can be modeled as options generically |
| Recipes/BOM | `Recipe`, `RecipeItem`, `Ingredient` | Restaurant recipe logic; reusable only as BOM concept |
| Ingredient inventory | `Ingredient`, `InventoryStock`, wastage | Restaurant production inventory |
| QR customer menu | Public menu/controller, table QR token | Restaurant-specific customer entry mode |
| Kitchen/QR order workflow | `source=qr`, kitchen status transitions | Restaurant-specific orchestration |
| Service charge/tip | Order fields and POS calculation | Retail can reuse no-chore service-charge extensions; tip belongs in checkout |

### C.2 Reusable with configuration

- Product catalog and categories.
- Variants.
- Customer records.
- Suppliers.
- Stock movements.
- Split and partial payments.
- Discounts and shifts.
- Sales reports and receipts.

### C.3 Requires architectural modification

- Product stock must become generic sellable item/variant stock.
- Purchase/receive must become generic procurement.
- Sales must become sales documents rather than `Order`.
- Inventory must become location/warehouse aware.
- Invoice and credit-note models must be separated from operational orders.
- Navigation and plan features must become module registries.
- Tax engine must be effective-dated and industry-configurable.

## Part D — Category Compatibility Matrix

The matrix uses actual verified implementation only:

| Feature | Restaurant | General Store | Fashion | Electronics | Wholesale | Pharmacy |
|---|---|---|---|---|---|---|
| Product management | **Fully supported** | **Partial** | **Partial** | **Partial** | **Partial** | **Not supported** |
| Product variants | **Fully supported** | **Partial** | **Partial**: name/price only | **Partial**: name/price only | **Partial** | **Not supported** |
| Barcode | **Partial**: field/search only | **Partial**: no scanner workflow | **Partial** | **Partial** | **Partial** | **Not supported** |
| SKU | **Fully supported** | **Partial**: product and limited variant SKU | **Partial** | **Partial** | **Partial** | **Not supported** |
| Inventory | **Partial**: ingredient inventory | **Not supported** for product stock | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| Purchases | **Partial**: ingredient PO/receive | **Not supported** | **Not supported** | **Not supported** | **Partial** | **Not supported** |
| Suppliers | **Partial** | **Partial** | **Partial** | **Partial** | **Partial** | **Not supported** |
| Customer ledger | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| POS billing | **Fully supported** | **Partial**: restaurant checkout coupling | **Partial** | **Partial** | **Partial** | **Not supported** |
| Sales returns | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| Credit sales | **Partial**: unpaid/partial order | **Not supported** as receivable ledger | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| Multiple pricing | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| Tax and invoices | **Partial**; IRD gaps | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** |
| Branch management | **Fully supported** | **Partial** | **Partial** | **Partial** | **Partial** | **Not supported** |
| Industry-specific reports | **Partial** | **Not supported** | **Not supported** | **Not supported** | **Not supported** | **Not supported** |

### D.1 Additional category conclusions

- **Wholesale:** Needs variant-level stock, quantity/weight units, tiered pricing, credit terms, batch/warehouse and sales document workflow.
- **Pharmacy:** Requires prescription, batch/expiry, controlled item and compliance fields. It should not be built as a generic product variant extension only.
- **Fashion:** Requires size/color/material attributes, variant combinations, barcode/SKU, stock and returns.
- **Electronics:** Requires serial/IMEI, warranty, bundle and serial traceability.
- **Hardware:** Requires unit conversion, length/weight, bulk packaging and branch warehouses.
- **Furniture/appliances:** Requires serial, delivery, warranty, installation and freight.
- **Services:** Requires service catalogue, bookings/resources, time-based pricing and receivables rather than physical stock.

## Part E — Architecture Gaps

### E.1 Critical gaps

1. **No business category/domain model.**
2. **No generic module registry beyond a flat SaaS feature catalog.**
3. **No generic sales/sales-line entity.** `orders` are restaurant operational records.
4. **No immutable finalized invoice aggregate.**
5. **No product-level branch stock model.** Only ingredient stock exists.
6. **No variant barcode and stock.**
7. **No warehouse/location model.**
8. **No product attributes/attribute combinations.**
9. **No serial, batch or expiry support.**
10. **No unit conversion or packaging.**
11. **No purchase line for general sellable products.**
12. **No sales return, credit note or customer ledger.**
13. **No expense/accounting core.**
14. **No credit-sale aging, allocation or receivable model.**
15. **No general retail barcode/keyboard/scanner workflow.**
16. **No offline POS database/sync subsystem.**
17. **No IRD taxpayer profile/fiscal sequence/electronic-submission subsystem.**
18. **No infrastructure for POS device identity or sequence reservation.**

### E.2 Structural risks

- `RestaurantSetting` JSON keys are used for tax, receipt and QR behavior, making legal configuration ambiguous.
- Product and order calculations duplicate tax logic on frontend and backend.
- Hardcoded or presentation-level fields are mixed with domain state.
- The name `tenant` is compatible with general business, but UI, navigation and platform copy are restaurant-specific.
- `Tenant.tax_number` is generic SaaS data and cannot serve as a complete fiscal tax profile.
- `InvoiceSequence` is platform-wide, calendar-year oriented and unrelated to restaurant/branch fiscal numbering.
- Most order and stock operations are branch based but there is no generic location/warehouse abstraction.
- Soft deletes on products/customers/orders may compromise historical invoices or stock evidence.
- The model does not prevent double stock consumption except by a global movement reference check; generic workflows need ledger uniqueness and lock constraints.
- Audit logs are application events, not an immutable invoice/stock ledger.

## Part F — Recommended Target Architecture

### F.1 Recommended pattern

Use a **modular monolith** with a reusable business core and industry modules:

- Shared core:
  - Tenant/workspace and business profile.
  - Module/category configuration.
  - Branch/location.
  - Users/RBAC.
  - Subscription entitlements.
  - Product/catalog/variant/attribute foundation.
  - Inventory/stock ledger.
  - Sales/billing/payment/return foundations.
  - Customer/supplier/ledger.
  - Document and receipt templates.
  - Tax engine.
  - Audit/event logging.
  - Offline device/sync infrastructure.
- Industry modules:
  - Restaurant.
  - Retail.
  - Fashion.
  - Electronics.
  - Wholesale.
  - Pharmacy.
  - Furniture/appliances.
  - Services.
  - Hardware/building materials.
  - Cosmetics.

Microservices are not justified by the current codebase. A shared data model and module boundaries are sufficient before measured scale requires service extraction.

### F.2 Domain-module layout

Suggested Laravel module structure:

```text
app/Modules/
  Identity/
  Business/
  Catalog/
  Inventory/
  Purchasing/
  Sales/
  Payments/
  Customers/
  Tax/
  Fiscal/
  Offline/
  Audit/
  Subscription/
Modules/Restaurant/
Modules/Retail/
Modules/Fashion/
Modules/Electronics/
Modules/Wholesale/
Modules/Pharmacy/
Modules/Services/
```

Restaurant-specific classes should move behind:

- `RestaurantOrderContext`.
- `Dining/QR/Kitchen` services.
- Restaurant POS adapter and UI.
- Recipe/BOM implementation.

They should not leak `table_id`, `kitchen status`, recipe consumption or modifiers into generic sales services.

### F.3 Tenant category decision

Recommended: allow **multiple enabled business categories/modules per tenant**, initially through a primary industry plus optional modules.

Reasons:

- Retail restaurants, grocery-and-cafe hybrids and wholesale/retail combinations may share one tenant.
- Branches may need different POS profiles.
- SaaS module entitlements already allow feature overrides conceptually.
- A strict one-category-per-tenant model would force unnecessary tenant duplication.

Avoid modeling the primary category as a permanent product-type switch. Use:

- `tenant_business_types` or a tenant primary/secondary module association.
- Branch `POS profile` and enabled module configuration.
- Per-branch tax, invoice and inventory settings.
- Module permissions independent of the plan entitlement catalog.

### F.4 Shared core boundaries

The shared core must own:

- Tenant/workspace identity.
- Branch/location records.
- Module enablement.
- Product/variant/category/attribute records.
- Stock quantities and movements.
- Purchase and sales aggregate roots.
- Customer/supplier identities.
- Payment transactions and allocations.
- Tax calculation and invoice finalization interface.
- Fiscal identity and numbering service.
- Audit event and offline sync domain.

The restaurant module owns:

- Dining tables/floor.
- Kitchen KOT/workflow.
- QR table order entry.
- Recipe/BOM stock consumption.
- Restaurant-specific checkout UI.
- Preparation station/modifier order UI.

## Part G — Database Recommendations

### G.1 Essential existing reusable tables

- `tenants`
- `branches`
- `users`
- `roles` / `permissions`
- `subscription_plans` / `subscriptions` / feature overrides
- `categories`
- `products`
- `product_variants`
- `customers`
- `suppliers`
- `shifts`
- `audit_logs`

### G.2 Add business/module configuration

Conceptual tables:

1. `business_types`
   - code, name, status.
2. `tenant_business_profiles`
   - tenant_id, business_type_id, is_primary, status, effective dates.
3. `tenant_modules`
   - tenant_id, module_key, status, configured_at.
4. `branch_module_settings`
   - branch_id, module_key, configuration JSON/typed fields.
5. `branch_pos_profiles`
   - branch_id, POS mode, barcode, units, tax, invoice, offline and printer settings.

### G.3 Generalize catalog

Recommended new:

- `product_types`
- `product_attribute_definitions`
- `product_attribute_values`
- `product_attribute_assignments`
- `product_variant_attributes`
- `barcodes` (identifier, variant/product, is_primary)
- `product_units`
- `unit_conversions`
- `bundles` / `bundle_items`

Product should retain:

- tenant_id, type, category, name, SKU, status, tax profile reference, service/bundle flag.

Variant should retain:

- tenant_id, product_id, name/SKU/barcode, price/cost, attributes and stock flags.

Do not create separate fashion/electronics/pharmacy product tables unless a regulated domain requirement explicitly needs it. Use extension tables keyed by product/variant and a module-specific service.

### G.4 General inventory

Recommended:

- `locations` / `warehouses`
- `location_stock`
- `stock_movements`
- `stock_reservations`
- `stock_lots`
- `stock_batches`
- `stock_serial_numbers`
- `stock_transfers`
- `stock_transfer_lines`
- `stock_adjustments`

Stock must be keyed by tenant, location and sellable variant/product. Movement should have:

- type, quantity, unit, unit cost, reference type/ID, reason and created actor.

Do not reuse `InventoryStock` as a generic stock table without changing its key from ingredient to sellable item/variant.

### G.5 General purchasing

Recommended:

- `purchase_documents`
- `purchase_document_lines`
- `purchase_receipts`
- `purchase_receipt_lines`
- `supplier_ledger_entries`
- `supplier_payments`

Existing `PurchaseOrder` can remain a restaurant/purchasing implementation initially, but the product line must later support generic purchasable variants rather than only `ingredient_id`.

### G.6 General sales and billing

Recommended:

- `sales_documents`
- `sales_document_lines`
- `sales_payments`
- `sales_payment_allocations`
- `sales_returns`
- `sales_return_lines`
- `credit_notes`
- `customer_ledger_entries`
- `customer_credit_limits`

Keep existing `orders` initially as restaurant operational documents. Add a sales document finalization path rather than treating every order as invoice.

For IRD, add:

- `taxpayer_profiles`
- `tax_categories` / effective rates
- `fiscal_years`
- `invoice_sequences`
- `electronic_invoices`
- `electronic_invoice_lines`
- `cbms_submissions`
- `cbms_submission_attempts`
- `offline_devices`
- `offline_sync_events`
- `invoice_reprints`
- `invoice_audit_events`

See the separate Ird audit for detailed evidence and unresolved official requirements.

### G.7 Migration considerations

- Additive migrations only during coexistence.
- Preserve `orders`, `ingredients`, `recipes`, `order_items`, `order_payments`.
- Add foreign keys and tenant/branch/location indexes.
- Add uniqueness constraints for stock location and business-type/module relationships.
- Use database locks and a transaction around invoice/sequence allocation.
- Do not store new credentials or fiscal secrets in JSON settings.
- Add composite indexes for tenant, branch, location and date ranges.
- Preserve existing soft-delete behavior only for non-financial masters; financial records must not be hard-deleted.

## Part H — Frontend Recommendations

### H.1 Shared frontend foundation

Reuse:

- React Router layouts.
- TanStack Query API client.
- Zustand auth/store patterns.
- UI primitives.
- Branch switcher and tenant auth guards.
- Data tables, dialogs, form fields and CSV/report components.
- Receipt/print components.
- Permission checks.

Evidence:

- [AppLayout](/d:/GRM%20-%20Open%20code/resources/js/components/layout/AppLayout.tsx:1)
- [BranchSwitcher](/d:/GRM%20-%20Open%20code/resources/js/components/layout/BranchSwitcher.tsx:1)
- [ui components](/d:/GRM%20-%20Open%20code/resources/js/components/ui/index.ts:1)

### H.2 Module registry

Replace:

- Hardcoded `restaurantNav`.
- Hardcoded restaurant routes.
- Flat category assumptions.

With:

- Shared navigation shell.
- Module registry with route/permission/module metadata.
- Tenant enabled-module data from the backend.
- Branch POS profile data.
- Restaurant and retail POS adapters under separate route groups.

Recommended structure:

```text
resources/js/modules/
  business/
  catalog/
  inventory/
  purchasing/
  sales/
  customers/
  payments/
  fiscal/
  offline/
  restaurant/
  retail/
  fashion/
  electronics/
  wholesale/
  pharmacy/
```

The existing restaurant modules can remain but should stop owning generic catalog, customer and payment interfaces.

### H.3 POS separation

Create:

- Shared POS shell.
- Shared cart and payment primitives.
- `RestaurantPosAdapter`.
- `RetailPosAdapter`.
- Optional category-specific adapters.

Restaurant UI should retain table/floor/KOT/held bill flows. Retail UI should use barcode search, quantity/unit, customer, discounts, split/credit payment and receipt flows.

Do not use conditional rendering for every category inside `PosPage`; use a backend-selected POS profile and dedicated adapters.

### H.4 Shared settings

Introduce typed settings sections for:

- Business profile.
- Enabled modules.
- Branch profile.
- Catalog.
- Inventory.
- POS.
- Tax/invoice.
- Printing.
- Offline/device.
- IRD billing.

Keep existing restaurant settings as a compatibility view until migration.

## Part I — Security and Compliance

### I.1 Tenant and branch isolation

Retain Sanctum and `TenantContext`. Every new core module must:

- Use tenant and branch foreign keys.
- Use tenant global scopes or query policies.
- Never accept cross-tenant entity IDs.
- Validate branch assignment and module permission.
- Use database constraints that cannot be bypassed by API code.

### I.2 Module permissions

The current permission filtering is feature-key based and plan-aware. Extend it to:

- Module key.
- Capability/action permission.
- Branch assignment.
- Industry-specific permission catalogs.

Do not add category checks only in React. Every backend mutation must authorize module, tenant and branch.

### I.3 Financial integrity

- Use immutable finalized sales/invoices.
- No direct update/delete for posted sales or stock movements.
- Use compensating documents for returns/cancellations.
- Reserve sequence numbers inside transactions.
- Lock stock rows or use append-only movements plus atomic balance projections.
- Reconcile payment, invoice and ledger totals.
- Add idempotency keys to POS, offline sync and gateway callbacks.

### I.4 Audit and credentials

- Hash-chain or otherwise protect IRD/financial audit events.
- Separate secret credentials from regular configuration.
- Encrypt taxpayer and gateway credentials at rest.
- Never return decrypted credentials to React.
- Redact API payload/log secrets.
- Separate mock, test and production endpoints.
- Protect backup and restore access.

### I.5 Offline POS

Implement local:

- Device identity.
- Queued sales.
- Local invoice draft.
- Offline idempotency key.
- Sequence reservation policy.
- Retry and conflict state.

Central reconciliation must:

- Detect duplicate offline IDs.
- Resolve out-of-order synchronization.
- Reconcile fiscal sequence gaps.
- Confirm legal offline requirements with IRD before implementation.

### I.6 Scalability

Recommended initial indexes:

- tenant/branch/created-at on sales and payments.
- tenant/location/item on stock.
- tenant/item/date on stock movements.
- tenant/barcode and tenant/SKU on sellable variants.
- tenant/customer/created-at and tenant/supplier/created-at for ledgers.
- tenant/status/issued-at on invoices/submissions.

Large catalogs require:

- Paginated indexed search.
- Barcode lookup.
- Optional search engine after MySQL catalog and stock measurements justify it.
- Read models for reports instead of repeated joins.

No microservice extraction is justified at the current evidence level.

## Part J — Implementation Roadmap

### Phase 1: Domain and module foundation

- **Objective:** Establish business type/module and branch POS configuration without breaking the restaurant.
- **Existing files affected:** `Tenant`, `TenantProvisioningService`, `PlanFeatureCatalog`, `PlanEntitlementService`, `TenantContext`, React navigation/router.
- **New files/modules:** Business identity/module models, services, migration tables and module registry.
- **Database changes:** Business types, tenant profiles, tenant modules, branch module settings and POS profiles.
- **API changes:** Onboarding/category/module APIs; profile and module entitlement responses.
- **Frontend changes:** Generic workspace shell and module-aware navigation.
- **Dependencies:** Confirm tenant one-category/multi-category policy.
- **Risks:** Feature rollout or migration duplicating existing entitlements.
- **Testing:** Provisioning, isolation, module entitlements and restaurant navigation regression.
- **Completion criteria:** Existing restaurant works unchanged and a second module can be enabled but not yet fully implemented.

### Phase 2: Shared catalog foundation

- **Objective:** Generalize products and variants for industry configurations.
- **Existing files affected:** `Product`, `ProductVariant`, `ProductController`, POS menu and React product forms.
- **New files/modules:** Product type, attribute, barcode, unit, bundle and variant attribute services.
- **Database changes:** Attribute tables, variant attributes/barcode, unit conversion and effective selling price support.
- **API changes:** Typed product/variant APIs without restaurant-only fields.
- **Frontend changes:** Shared product form and category-specific extensions.
- **Dependencies:** Phase 1 and naming decisions for product/variant.
- **Risks:** Migrating existing product/variant data incorrectly.
- **Testing:** Data migration, variants, barcode/SKU uniqueness, tenant isolation.
- **Completion criteria:** Restaurant products and new generic products use the same catalog API.

### Phase 3: General inventory and purchasing

- **Objective:** Replace ingredient-only assumptions for suitable modules.
- **Existing files affected:** `Ingredient`, `InventoryStock`, `InventoryService`, purchase order and stock movement code.
- **New files/modules:** Location stock, stock movement ledger, stock transfer, lot/serial abstractions and general PO.
- **Database changes:** Locations, location stock, generic stock movements and purchasable variant lines.
- **API changes:** Generic adjustments/transfers/receiving.
- **Frontend changes:** Shared inventory pages and restaurant BOM/recipe adapter.
- **Dependencies:** Phase 2.
- **Risks:** Negative stock, concurrency and incorrect average cost.
- **Testing:** Adjustment/transfer/receive concurrency, no-negative if configured, ledger reconciliation.
- **Completion criteria:** Restaurant ingredients continue to work while generic sellable stock can be tracked.

### Phase 4: Shared sales and payment core

- **Objective:** Separate operational orders from financial sales documents.
- **Existing files affected:** `Order`, `OrderItem`, `OrderPayment`, `OrderService`, POS checkout and payment controller.
- **New files/modules:** Sales document/line/payment/allocations domain and generic checkout service.
- **Database changes:** Sales documents and immutable line/payment snapshots.
- **API changes:** Generic checkout while preserving POS/restaurant adapter endpoints.
- **Frontend changes:** Shared checkout shell and restaurant/retail adapters.
- **Dependencies:** Phases 1-3.
- **Risks:** Duplicate sales, partial payments and refund inconsistencies.
- **Testing:** Split/partial/full payment, concurrency, duplicate callback and state transitions.
- **Completion criteria:** Restaurant checkout creates an operational order plus financial document without behavior regression.

### Phase 5: Returns, credit sales and ledgers

- **Objective:** Support retail sales corrections and receivables.
- **Existing files affected:** Customers, payment refunds, order cancellation and reports.
- **New files/modules:** Customer ledger, supplier ledger, sales return, credit note and payment allocation services.
- **Database changes:** Ledger entries, credit limits, aging, return/credit note tables.
- **API changes:** Return/credit/payment allocation endpoints.
- **Frontend changes:** Customer account, credit sale and return screens.
- **Dependencies:** Phase 4.
- **Risks:** Incorrect VAT/revenue reversal and double refunds.
- **Testing:** Full/partial return, allocations, aging and tenant isolation.
- **Completion criteria:** All financial corrections create compensating records and never delete posted invoices.

### Phase 6: Tax and fiscal billing foundation

- **Objective:** Build shared IRD-ready billing without assuming a public API schema.
- **Existing files affected:** Tax settings, product tax rate, order totals and reports.
- **New files/modules:** Tax engine, taxpayer profile, fiscal year/sequence, immutable invoice and CBMS adapter interfaces.
- **Database changes:** Tax profiles/rates, invoice aggregate/lines, fiscal sequence and submission records.
- **API changes:** Tax/config/invoice/register endpoints.
- **Frontend changes:** Taxpayer, invoice register and tax report screens.
- **Dependencies:** Official IRD confirmation and Phases 2/4/5.
- **Risks:** Legal/tax category mismatch and sequence gaps.
- **Testing:** Tax matrix, fiscal sequences, immutability, report reconciliation and official test environment.
- **Completion criteria:** Restaurant and retail documents share fiscal components while each uses verified tax configuration.

### Phase 7: First industry modules

- **Objective:** Launch controlled categories with highest reuse.
- **Recommended first:** General store/retail, then fashion or wholesale.
- **Existing files affected:** POS/menu, product form, inventory and navigation.
- **New files/modules:** Retail POS, barcode workflow, retail checkout/reports and category extension.
- **Database changes:** Only category-specific extension tables after core readiness.
- **API changes:** POS profile/product/search/payment adapters.
- **Frontend changes:** Retail POS and inventory pages.
- **Dependencies:** Phases 1-5.
- **Risks:** Over-generalization or premature pharma/electronics complexity.
- **Testing:** Barcode, variants, stock, payment, return and tenant isolation.
- **Completion criteria:** General-store POS works on shared core without restaurant conditional logic.

### Phase 8: Category expansion

- **Objective:** Add fashion, electronics and wholesale modules.
- **Existing files affected:** Catalog, inventory and POS adapters.
- **New files/modules:** Attribute combination, serial/IMEI, tier-pricing and wholesale document modules.
- **Database changes:** Variant attributes, serial data, tier prices and wholesale settings.
- **API changes:** Domain-specific search/configuration/report APIs.
- **Frontend changes:** Category-specific screens.
- **Dependencies:** Phase 7, validated adoption and performance.
- **Risks:** Excessive schema for low-volume requirements.
- **Testing:** Industry-specific data integrity and reporting.
- **Completion criteria:** Each module passes its own compatibility and reconciliation suite.

### Phase 9: Offline, security and scale

- **Objective:** Add safe offline POS and production controls.
- **Existing files affected:** POS, sequence, payments and audit.
- **New files/modules:** Device, queue, sync, reconciliation and tamper-evident audit.
- **Database changes:** Offline devices/events and sync conflict records.
- **API changes:** Batch sync and conflict APIs.
- **Frontend changes:** Offline state, queued operation and conflict UI.
- **Dependencies:** Sales/fiscal core and IRD offline confirmation.
- **Risks:** Duplicate billing, gap sequences and stale stock.
- **Testing:** Offline replay, conflict, sequence, network failure and data restore.
- **Completion criteria:** Offline operations reconcile once and no duplicate financial/stock records are accepted.

### Phase 10: Hardening and regulated modules

- **Objective:** Add regulated and service-oriented modules safely.
- **Existing files affected:** Module registry, reports and security.
- **New files/modules:** Pharmacy, hardware, furniture, appliance and service modules.
- **Database changes:** Domain extension tables only.
- **API changes:** Regulatory/compliance and booking/serial/warranty workflows.
- **Frontend changes:** Dedicated category interfaces.
- **Dependencies:** Core stable and regulatory requirements confirmed.
- **Risks:** Scope creep and unsupported legal claims.
- **Testing:** Domain security, data migration and industry acceptance criteria.
- **Completion criteria:** Each module is independently enabled and tested.

## Final Architectural Recommendation

### 1. Can the current Gosika RMS architecture support a multi-industry POS platform?

**Yes, as a migration foundation, but not as-is.** The tenant/branch/RBAC/catalog/POS/report/payment core is reusable. Restaurant operational and inventory concepts are coupled to the current domain and must be separated from shared sales and stock entities.

### 2. Percentage of architecture reusable

Based on component-level evidence, an initial **approximate 45–55%** of the application architecture is reusable:

- Strong reuse: tenancy, branches, users/RBAC, SaaS entitlements, basic products/categories/customers/suppliers, splits/payments, shifts and frontend shell.
- Partial reuse: variants, purchase, stock movement, tax, reports and receipt.
- Low/no reuse: generic sales documents, customer ledger, serial/batch/expiry, location stock, offline POS and IRD fiscal billing.

This is an architectural estimate, not a code-line percentage.

### 3. What should become the shared core?

- Workspace/tenant.
- Branch/location.
- Module/business configuration.
- Users/roles/module permissions.
- Product/variant/category/attribute foundation.
- General stock ledger and movements.
- Suppliers/purchasing and customer ledger.
- Sales documents/payments/returns/credit notes.
- Shared tax engine.
- Receipt/document templates.
- Fiscal numbering and finalization interfaces.
- Audit/offline infrastructure.

### 4. What should remain restaurant-specific?

- Tables/dining areas.
- QR table entry.
- Kitchen/KOT and food preparation.
- Recipes/BOM ingredient consumption.
- Restaurant modifiers where tied to menu preparation.
- Restaurant table occupancy.
- Restaurant-only navigation and POS workflow.

### 5. Should one or multiple categories be supported per tenant?

Support **multiple enabled modules with one primary business category**, unless future requirements clearly demonstrate a strict category-one model. This preserves the ability to operate mixed businesses while keeping navigation and tax/POS configuration explicit.

### 6. Essential database changes

- Business/module configuration tables.
- Generic product variant/barcode/attribute/unit tables.
- Location/warehouse stock and append-only movement ledger.
- Generic sales and sales-line documents.
- Customer/supplier ledgers and payment allocations.
- Return/credit-note tables.
- Immutable invoice/fiscal/CBMS tables.
- Offline device/sync tables.
- Composite tenant/branch/location indexes.

### 7. What must be redesigned before IRD integration?

- Replace random operational order numbers with fiscal sequence service.
- Add a dedicated immutable finalized invoice/line aggregate.
- Create taxpayer profiles and fiscal-year configuration.
- Unify backend/frontend tax calculations.
- Implement sales return/credit-note linkage.
- Add CBMS submission/attempt/idempotency/retry models.
- Add invoice-specific audit/reprint/backup controls.
- Confirm official Ird schema and offline rules.

### 8. Safest migration strategy

- Preserve existing restaurant tables and workflows.
- Add generic tables alongside them.
- Introduce adapters, not immediate table rewrites.
- Finalize restaurant sales documents through the new sales core.
- Move catalog/stock interfaces only after dual-read/write validation.
- Add feature/module activation one step at a time.
- Require tests for every preserved restaurant flow.
- Use read-only/comparison mode before switching calculations or reports.

### 9. Which business categories should be supported first?

Recommended sequence:

1. General store/retail.
2. Fashion.
3. Wholesale.
4. Electronics.
5. Hardware/building materials.
6. Furniture/appliances/cosmetics.
7. Services.
8. Pharmacy, only after regulatory and batch/expiry requirements are explicitly scoped.

### 10. Recommended long-term architecture

Use a modular Laravel monolith with:

- Shared domain core.
- Explicit business and branch module configuration.
- Restaurant and retail POS adapters.
- Generic catalog, inventory, purchasing, sales and ledger services.
- Dedicated fiscal and audit infrastructure.
- Additive industry extension tables.
- Central tenant/RBAC and branch authorization.
- Independent modules that can be enabled per tenant and branch.
- Microservices only if scale or operational isolation creates a demonstrated need.

