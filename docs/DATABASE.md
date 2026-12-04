# GOSIKA RMS — Database Architecture

## Multi-Tenancy & Isolation Strategy

- Shared relational database (MySQL 8+ in production, SQLite supported in local dev/CI) with strict `tenant_id` isolation on all restaurant-owned tables.
- Eloquent models use the `BelongsToTenant` global scope (`app/Models/Concerns/BelongsToTenant.php`), automatically filtering and stamping `tenant_id` from the server-resolved `TenantContext` middleware (`currentTenantId`).
- Frontend-supplied `tenant_id` values are never trusted for tenant routes; `X-Branch-Id` headers are validated against the authenticated user's tenant and branch assignments.

---

## Schema Modules

### 1. Platform & Billing
- `tenants`: Restaurant workspaces, slug, currency, timezone, status (`pending`, `active`, `suspended`, `cancelled`), trial timestamps.
- `branches`: Branch outlets per tenant (`tenant_id`, unique `code` and `slug` per tenant, `opening_hours` JSON).
- `users`, `tenant_users`, `user_branches`: Staff accounts and branch memberships.
- `roles`, `permissions`, `role_permissions`, `user_roles`: Tenant-scoped RBAC with system & custom roles.
- `subscription_plans`, `plan_features`: Configurable plan limits (`max_branches`, `max_staff`) and feature entitlements.
- `subscriptions`, `subscription_invoices`, `platform_payments`: Billing cycles, invoices, and verified platform collections.
- `support_tickets`, `support_ticket_replies`, `audit_logs`, `platform_settings`.

### 2. Catalog & Floor
- `categories`, `products`, `product_variants`, `modifier_groups`, `modifiers`.
- Optional media paths: `categories.image_path`, `products.image_path`, `tenants.logo_path`, and `users.avatar_path`. Uploaded files use the public storage disk under a tenant-specific directory.
- `dining_areas`, `restaurant_tables` (with unique non-guessable `qr_token` per table).
- `customers` (order counts, total spend, loyalty points).
- `restaurant_settings` (global + branch-level overrides for tax, service charge, receipts, QR ordering, notifications).

### 3. Orders, Payments & Shifts
- `orders`, `order_items`, `order_item_modifiers`, `order_status_history`.
- `order_payments` (split/partial payments, `DECIMAL(12,2)` precision, `refunded_amount`, `gateway_reference` for idempotency).
- `shifts` (opening float, cash/card/digital sales, expected cash, closing count, variance).

### 4. Inventory & Recipes
- `units`, `ingredients` (`DECIMAL(12,3)` reorder levels, `DECIMAL(12,4)` unit cost).
- `inventory_stock` (per-branch `quantity` and weighted `avg_cost`).
- `recipes`, `recipe_items` (versioned recipes per product).
- `suppliers`, `purchase_orders`, `purchase_order_items`.
- `stock_movements` (immutable ledger: `opening`, `purchase`, `sale`, `adjustment`, `wastage`, `transfer_in`, `transfer_out`).
- `wastage_records`.

---

## Transactional Integrity Guarantees

- Order creation, status transitions, split billing, checkout, purchase order receiving, stock adjustments, stock transfers, wastage recording, and recipe ingredient deductions all execute inside `DB::transaction(...)`.
- `InventoryService::consumeOrder` guards against duplicate stock deduction using `(reference_type = Order::class, reference_id = order.id)` checks on `stock_movements`.
- Monetary fields exclusively use fixed-point `DECIMAL` columns rather than floating-point types.
