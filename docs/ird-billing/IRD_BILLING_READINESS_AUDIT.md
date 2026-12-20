# Nepal IRD Electronic Billing (CBMS) Readiness Audit – Gosika RMS

**Audit date:** 2026-12-20  
**Scope:** Engineering readiness audit only; no implementation changes were made.  
**Official references checked:** `https://cbapi.ird.gov.np/` and known CBMS operation names supplied in the audit task.  
**Verification status:** The CBMS hostname returned HTTP 404 for `/`, `/api/bill`, `/api/billreturn`, `/swagger/index.html`, `/swagger/v1/swagger.json`, `/api-docs`, and `/openapi.json` during this audit. Its official field-level specification could not be retrieved from the public host. The audit therefore does **not** invent API fields or response codes.

## 1. Executive Summary

### Current system architecture

Gosika RMS is a Laravel 12/Inertia multi-tenant SaaS application with:

- Tenant and branch/outlet isolation enforced by `TenantContext` and tenant Eloquent global scopes.
- Restaurant POS, table/dine-in, takeaway, delivery, QR, held orders, kitchen workflow, payments, products/modifiers, shifts, inventory and reports.
- Cash, card and digital payment method capture, including eSewa integration.
- A generic `tax_inclusive` setting and a single product `tax_rate` field.
- An order-level discount, service charge and tip model.
- React POS, settings, reports and order/payment interfaces.
- Subscription billing, PDF printing, credit notes and existing audit logging for platform/subscription billing.
- Existing tenant-isolation, RBAC, POS, QR/eSewa, refund and SaaS lifecycle tests.

Relevant entry points include:

- [TenantContext](/d:/GRM%20-%20Open%20code/app/Http/Middleware/TenantContext.php:11)
- [BelongsToTenant](/d:/GRM%20-%20Open%20code/app/Models/Concerns/BelongsToTenant.php:8)
- [OrderService](/d:/GRM%20-%20Open%20code/app/Services/OrderService.php:21)
- [PosController](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Operations/PosController.php:21)
- [PaymentController](/d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Restaurant/PaymentController.php:13)
- [domain migration](/d:/GRM%20-%20Open%20code/database/migrations/2026_01_01_000010_create_restaurant_domain_tables.php:1)

### Overall readiness

**Readiness: NOT READY for IRD/CBMS production integration.**

The system has reusable POS, tenant, payment, receipt, report and audit foundations, but it lacks the dedicated taxpayer, fiscal, invoice, electronic-submission, immutable-lifecycle and offline-synchronization capabilities required for an electronic billing product.

### Major risks

1. **CRITICAL – No dedicated IRD invoice entity or immutable finalized invoice.** Orders are mutable operational records with soft deletes. `subtotal`, `tax_amount`, `discount_amount`, `service_charge`, `tip_amount` and `total` can be recalculated; they are not snapshots.
2. **CRITICAL – Random order numbers are not sequential fiscal invoices.** POS numbers are `ORD-YYYYMMDD-RANDOM5` and no IRD fiscal sequence/branch sequence exists for operational orders.
3. **CRITICAL – Tax-inclusive/exclusive calculations differ between backend and frontend.** The frontend extracts VAT for tax-inclusive prices, while the backend always adds tax on top of line base and does not use `tax_inclusive`.
4. **HIGH – No PAN/VAT profile, fiscal-year configuration or branch-specific tax configuration.** The tenant has a generic SaaS `tax_number`, but no customer-facing restaurant taxpayer fields or active IRD credential profile.
5. **HIGH – No CBMS submission or response model, queue client, retry policy or idempotent submission key.**
6. **HIGH – No controlled credit-note, sales-return or cancellation linkage to a finalized electronic invoice.**
7. **HIGH – No offline local billing database or synchronization conflict policy.**
8. **HIGH – Audit logging is append-oriented but lacks hash chaining, immutability controls, invoice-change snapshots and protected retention.**

### Most important missing capabilities

- A dedicated `electronic_invoices` aggregate with finalization/versioning, numbering, immutable snapshots and line snapshots.
- Fiscal-year and branch-aware sequence reservation with database locking.
- Tax profile, tax categories/rates and tax-inclusive/exclusive rules with one server-authoritative calculation engine.
- CBMS credentials, environment, submission jobs, signed payload mapping, idempotency and response history.
- Sales return/credit note tables linked to original invoices.
- Offline invoice reservation and reconciliation policy confirmed with IRD.
- VAT/IRD-specific reports and audit/reprint/backup controls.
- Comprehensive IRD and concurrency test coverage.

## 2. Existing Architecture Analysis

### 2.1 Relevant modules

| Area | Existing implementation | Files |
|---|---|---|
| Tenant | `tenants`, tenant ownership and tenant JSON settings | `database/migrations/2026_01_01_000001_create_tenants_table.php:8`; `app/Models/Tenant.php:10` |
| Branches | Branch/outlet records with tenant and staff assignments | `database/migrations/2026_01_01_000003_create_branches_table.php:8`; `app/Models/Branch.php:10` |
| Isolation | Tenant global scope plus request context and branch authorization | `app/Models/Concerns/BelongsToTenant.php:8`; `app/Http/Middleware/TenantContext.php:11` |
| RBAC | Restaurant roles, permissions and middleware | `database/migrations/2026_01_01_000005_create_rbac_tables.php`; `app/Models/User.php:65`; `app/Http/Middleware/EnsurePermission.php:8` |
| POS/order | Order, item, modifier, payment and status-history records | `database/migrations/2026_01_01_000010_create_restaurant_domain_tables.php:129`; `app/Models/Order.php:10`; `app/Services/OrderService.php:21` |
| Tax/charges | Product tax rate, order tax, discount, service charge and tip | `app/Services/OrderService.php:121`; `app/Services/OrderService.php:188`; `app/Models/Order.php:15` |
| Payments | Cash/digital/split payment capture and partial refund recording | `app/Services/OrderService.php:220`; `app/Http/Controllers/Api/V1/Restaurant/PaymentController.php:58` |
| eSewa | Environment-scoped encrypted gateway credentials and HTTP verification | `app/Models/EsewaGatewayConfiguration.php:8`; `app/Services/Esewa/EpayV2Gateway.php:10` |
| QR | Public menu and public payment routes | `routes/v1/public.php`; `app/Http/Controllers/Api/V1/Public/PublicMenuController.php` |
| Receipts | Runtime receipt array and printable subscription invoice template | `app/Services/OrderService.php:358`; `resources/views/billing/invoice-print.blade.php:1` |
| Reports | Operational, tax and sales report framework | `app/Http/Controllers/Api/V1/Restaurant/ReportController.php:16`; `resources/js/modules/reports/pages/ReportsPage.tsx:1` |
| Audit | Audit log and restaurant activity log tables | `database/migrations/2026_01_01_000008_create_support_audit_tables.php:30`; `app/Support/AuditLogger.php:8` |
| Subscription billing | Separate SaaS invoice numbering, platform payments and subscription credit notes | `app/Services/Billing/InvoiceNumberService.php:10`; `app/Models/CreditNote.php:8` |

### 2.2 Database relationships

- Tenant has branches, users, roles, subscriptions and SaaS invoices.
- Branch belongs to tenant and owns dining areas/tables/orders/shifts.
- Order belongs to tenant and branch and may belong to table/customer/cashier/waiter.
- Order has order items, modifiers, payments and status history.
- Order item belongs to product and stores a product name snapshot, unit price, tax rate and computed tax/total.
- Payment belongs to order/branch and records method, amount, gateway reference, refund amount and status.
- Customer is tenant-scoped but has no PAN/VAT registration fields.
- Product has tenant-scoped price and a product-level `tax_rate`.
- `restaurant_settings` is tenant/optional branch scoped and stores keys/JSON values.
- `invoice_sequences` belongs only to a prefix/year and has no tenant or branch key.

There is no database relationship between an operational order and a dedicated taxpayer profile or CBMS submission.

### 2.3 Billing execution flow

1. POS loads tenant/branch menu and settings via `PosController::menu()` (`app/Http/Controllers/Api/V1/Operations/PosController.php:29`).
2. React creates a cart and calculates a visual total using `calculateTotals()` (`resources/js/modules/pos/store.ts:35`).
3. POS/restaurant endpoint validates items and calls `OrderService::create()` (`app/Http/Controllers/Api/V1/Operations/PosController.php:76`; `app/Services/OrderService.php:31`).
4. `create()` creates an `ORD-*` random number, finds tenant-scoped products and snapshots selected item/product/modifier data (`app/Services/OrderService.php:31-116`).
5. `syncItems()` calculates line tax as `line base * tax_rate / 100` and stores it on the item (`app/Services/OrderService.php:121-175`).
6. `recalculate()` calculates subtotal, discount, service charge, VAT, total and paid/due amounts (`app/Services/OrderService.php:188-216`).
7. Checkout validates payment amounts and creates `order_payments` inside a database transaction (`app/Services/OrderService.php:220-293`).
8. Once fully paid, the order becomes `completed`, inventory is consumed and a receipt/email is generated (`app/Services/OrderService.php:260-295`).
9. Partial refund updates payment and order status; it does not create an invoice credit-note or sales-return document (`app/Http/Controllers/Api/V1/Restaurant/PaymentController.php:85-112`).
10. Receipt display is generated from mutable order/item/payment state rather than a separately persisted finalized invoice (`app/Services/OrderService.php:358-419`).

### 2.4 API and frontend structure

Laravel routes are protected with Sanctum and tenant context. Restaurant routes additionally use route-level RBAC permissions.

Frontend reuse points:

- POS: [PosPage.tsx](/d:/GRM%20-%20Open%20code/resources/js/modules/pos/pages/PosPage.tsx:60)
- Checkout and receipt: POS child components under `resources/js/modules/pos/components/`
- Settings: [SettingsPage.tsx](/d:/GRM%20-%20Open%20code/resources/js/modules/settings/pages/SettingsPage.tsx:60)
- Orders/payments/reports: `resources/js/modules/{orders,payments,reports}/`
- Existing customer, branch and staff management screens.
- React Query API client and permission store.

## 3. Feature Readiness Matrix

| Capability | Status | Evidence / conclusion |
|---|---|---|
| Multi-tenant restaurant isolation | **READY** | Tenant scope and branch header checks exist; still requires new IRD tables/queries to preserve isolation. |
| Branch/outlet management | **READY** | Branch model/migration and staff assignment exist. Tax profile needs branch linkage. |
| Tenant settings storage | **PARTIAL** | JSON/`restaurant_settings` can hold basic tax settings but is unsuitable for authoritative credentials and versioned legal configuration. |
| PAN/taxpayer profile | **MISSING** | Only generic `Tenant.tax_number` exists for SaaS profile; no VAT/PAN branch profile, fiscal profile or credential model. |
| Product tax rates | **PARTIAL** | Product-level `tax_rate` exists, but no tax category, tax-inclusive/exclusive category metadata or effective-dated rule. |
| Cart, modifiers and discounts | **PARTIAL** | Supports cart/modifiers and order/line discounts, but server calculation consistency and finalized snapshots are missing. |
| VAT calculation engine | **RISK** | Backend/front-end mismatch for tax-inclusive mode and discount/service/tip treatment. |
| Payment capture | **READY** | Cash, split, partial and eSewa flows exist. |
| Offline POS | **MISSING** | No IndexedDB/local database or sync queue was found. |
| Sequential operational invoice number | **MISSING** | Random `ORD-*` number is not fiscal invoice numbering. |
| Fiscal-year numbering | **MISSING** | Existing SaaS sequence is calendar-year and platform-wide; no fiscal-year tenant/branch sequences. |
| Immutable finalized invoice | **MISSING** | Orders/items/payments are mutable and soft-deleted. |
| Invoice line snapshots | **PARTIAL** | Order item snapshot fields exist but are not a dedicated immutable invoice line aggregate. |
| Customer PAN | **MISSING** | Customer table has name/phone/email/address but no PAN/VAT ID. |
| Invoice cancellation | **PARTIAL** | Operational order cancellation exists, but no legal cancellation event linked to a submitted invoice. |
| Sales returns / credit notes | **PARTIAL** | Subscription credit notes exist but are for SaaS invoices, not restaurant sales invoices. |
| CBMS submission | **MISSING** | No IRD HTTP client, payload, response model or submission job. |
| Duplicate submission prevention | **PARTIAL** | eSewa/payment reference deduplication exists, not CBMS invoice deduplication. |
| CBMS retry/backoff | **MISSING** | eSewa has no retry/backoff pattern suitable for CBMS and no dedicated queue retry state. |
| Submission API logging | **MISSING** | General audit log exists, but no complete request/response/attempt retention model. |
| Encrypted taxpayer credentials | **MISSING** | eSewa credentials are encrypted and environment-scoped, but no IRD credentials or credential key separation. |
| Reprinting | **RISK** | Runtime receipt is available, but no reprint history/duplicate-copy marking is recorded. |
| 58mm/80mm receipt | **READY** | Receipt settings and POS printing components support configured paper sizes. |
| Tax reports | **PARTIAL** | Generic tax report and CSV framework exist but are not fiscal-document reconciled. |
| Backup/recovery | **MISSING** | No IRD-specific backup, restore or reconstruction procedure identified. |
| Software listing/approval | **VERIFY WITH IRD** | The public host did not expose the specification; listing/approval and test processes require official IRD confirmation. |
| Electronic Billing Procedure 2082 | **VERIFY WITH IRD** | Specific mandatory fields, invoice format and procedures must be confirmed against the official procedure and product category. |
| VAT/PAN obligations | **VERIFY WITH IRD** | Applicability depends on the taxpayer/category and business registration. It must not be assumed for every tenant. |
| Fiscal-year numbering format | **VERIFY WITH IRD** | The Nepali fiscal-year convention and any suffix/length/branch behavior must be obtained from IRD. |
| Offline legal acceptance | **VERIFY WITH IRD** | Offline invoice numbering, delay/contingency submission and printer behavior require official confirmation. |
| Cloud-hosting requirements | **VERIFY WITH IRD** | Hosting location, uptime, security, audit log and recovery requirements must be confirmed from IRD/current procedure. |

## 4. Database Gap Analysis

### 4.1 Existing reusable tables

| Table | Reuse | Required changes |
|---|---|---|
| `tenants` | Restaurant identity and SaaS profile | Add only validated IRD fields in dedicated taxpayer tables, not credentials in JSON. |
| `branches` | Physical/electronic invoice outlet | Link taxpayer profile, branch IRD code/config, sequence and environment. |
| `restaurant_settings` | UI-level preferences | Restrict to non-authoritative presentation settings; move legal/tax rules to versioned tables. |
| `products` | Product identity and VAT rate | Add tax category/rule and effective price/tax metadata. |
| `customers` | Customer identity | Add VAT/PAN fields, validation and masking policy. |
| `orders` | Operational transaction origin | Retain operational fields but do not use as authoritative IRD invoice. |
| `order_items` | Sale quantities/modifiers | Create immutable invoice line snapshots from this data at finalization. |
| `order_payments` | Payment records | Link to invoice and submission; preserve refund attempts and gateway references. |
| `order_status_history` | Operational state history | Keep separate from legal invoice audit history. |
| `audit_logs` | Actor and request audit | Add hash chain/immutable/retention controls for IRD-sensitive events. |
| `restaurant_activity_logs` | Operational activity | Link to invoice or entity ID where relevant. |
| `invoice_sequences` | Sequence concept with row locking | Add tenant, branch, fiscal-year, document type and tenant/branch uniqueness; do not use platform SaaS sequences for restaurant invoices. |
| `credit_notes` | SaaS credit-note concept | Replace with restaurant sales credit-note model linked to electronic invoice. |

### 4.2 Proposed new tables

No migrations are proposed for implementation in this audit. Conceptual design:

1. `taxpayer_profiles`
   - tenant_id, branch_id nullable, legal name, PAN, VAT registration number, VAT status/category, registration state, effective_from/effective_to, approval metadata.
2. `ird_credentials`
   - tenant_id, environment, credential key IDs/labels, encrypted secret, key version, status, verified_at, rotated_at.
   - Never expose secret values or raw decrypted values to React/API responses.
3. `fiscal_years`
   - tenant_id, branch_id, fiscal year identifier, start/end dates, status, timezone.
4. `invoice_sequences`
   - extend with tenant_id, branch_id, fiscal_year_id, document_type, prefix/format, last_number, locked_at/version.
   - database uniqueness and row-locking required.
5. `electronic_invoices`
   - tenant/branch/customer, document type, local invoice ID/key, fiscal number, order link, status, issue/finalize/cancel timestamps, subtotal, discounts, taxable amount, VAT, service charge, tip/delivery, total, currency, prices tax mode, payload hash, CBMS result fields, source (online/offline), offline UUID and print count.
6. `electronic_invoice_lines`
   - immutable invoice_id, product/category/description, quantity/unit, unit price, tax mode/category/rate, discount, net amount, VAT amount, gross amount, original product/order item IDs.
7. `electronic_invoice_status_history`
   - immutable status transition, actor, reason, request identity, timestamp and snapshot hash.
8. `cbms_submissions`
   - invoice/return, environment, operation, attempt number, request_id, idempotency key, payload hash, status, attempt timestamps, HTTP status, normalized response, IRD reference if returned, next retry.
9. `cbms_submission_attempts`
   - append-only request/response metadata, redaction, transport result and duration.
10. `sales_returns` / `credit_notes`
    - original invoice reference, return invoice/document number, quantities/amounts, reason, approval, status, fiscal linkage and CBMS submission.
11. `invoice_reprints`
    - invoice ID, actor, reason/copy type, timestamp and rendered payload hash.
12. `offline_invoice_devices`
   - branch/device, key/identity, sequence range, last sync/health, environment.
13. `offline_invoice_sync_events`
   - device, local UUID, received/finalized/sync timestamps, reconciliation status, conflict data and central invoice ID.
14. `tax_categories`
   - code, name, VAT applicability/rate/effective dates; legal definitions remain IRD-confirmed.
15. `customer_tax_profiles`
   - customer ID, PAN/VAT data, validation status and effective period.

### 4.3 Missing/incorrect columns and data integrity risks

- `orders.number` is unique and random, not a fiscal invoice sequence.
- `orders` and `order_items` are mutable and soft-deleted.
- `products.tax_rate` is a scalar and lacks effective-dated tax category/price mode.
- `restaurant_settings.value` uses a generic JSON cast, so invalid types and cross-branch precedence are possible.
- `customers` lacks PAN/VAT fields.
- `order_payments.reference` is unique and suitable for payment deduplication but not necessarily CBMS idempotency.
- `OrderPayment.gateway_reference` is not an enforced unique tenant/gateway key.
- `orders.number` has global uniqueness only, which is not a tenant/branch/fiscal sequence.
- `invoice_sequences` is platform-wide, calendar-year based and not tenant/branch/fiscal-year aware.
- `audit_logs` has no actor history/immutability and is tenant nullable.
- `credit_notes` is restricted to `subscription_invoice_id` and cannot represent restaurant sales returns.
- No invoice table, line snapshot table or CBMS response table exists.
- Soft deletes can remove orders/items while status history and audit rows remain.

## 5. CBMS API Mapping

### 5.1 Official-spec verification

At audit time:

- `https://cbapi.ird.gov.np/` was not reachable as a browsable API/specification.
- The root and known Swagger/OpenAPI paths returned 404.
- The supplied known operations are `POST /api/bill` and `POST /api/billreturn`.
- No field names, required/optional markers, authentication scheme, response codes or test URLs could be verified.

Accordingly, this section identifies the existing RMS source fields that would need transformation but **does not claim exact official CBMS field names**. Official sample payloads, schemas and test credentials must be supplied/confirmed by IRD.

### 5.2 Sales bill mapping

| Official CBMS field | Availability in current RMS | Gosika source / proposed mapping | Status |
|---|---|---|---|
| Bill/invoice number | Random order number exists | `electronic_invoices.fiscal_number` generated by tenant/branch/fiscal-year sequence; **not** `orders.number` | Missing |
| Seller PAN | Generic tenant `tax_number` | Replace with validated taxpayer profile and branch PAN; official field shape to confirm | Missing |
| VAT registration | No dedicated field | `taxpayer_profiles.vat_registration_number` | Missing |
| Buyer PAN | Not currently collected | `customer_tax_profiles.pan_number` when applicable | Missing |
| Buyer name/address | Partial customer data | Customers’ name/address plus invoice-time snapshot | Partial |
| Issue date/time | Order placed/completed timestamps | Finalization timestamp in Nepal timezone; exact IRD format to confirm | Partial |
| Fiscal year | Not modeled | `fiscal_years` + sequence allocation | Missing |
| Currency | Tenant currency | Tenant currency/timezone; restrict VAT invoices to official currency unless IRD confirms | Partial |
| Bill type | Order type exists | Map operational type to the official bill/document category | Unresolved |
| Line description | `order_items.product_name` / variant | Snapshot to `electronic_invoice_lines.description` | Ready for snapshot |
| Quantity | `order_items.quantity` | Direct with unit conversion if official API requires | Partial |
| Unit price | `order_items.unit_price` | Invoice-time immutable snapshot | Partial |
| Line discount | `order_items.discount_amount` and order-level discount | Allocate discounts deterministically and preserve method | Missing |
| Taxable amount | Not dedicated | Derived once in tax engine | Missing |
| Tax category/rate | Product `tax_rate` only | Effective-dated `tax_categories` and invoice line tax category/rate | Partial |
| VAT amount | `order_items.tax_amount` / order `tax_amount` | Server-authoritative tax engine; exact discount allocation to confirm | Risk |
| Gross/total amount | `orders.total` | Final immutable invoice total | Partial |
| Service charge | `orders.service_charge` | Invoice-time snapshot; applicability/category must be confirmed | Partial |
| Delivery charge | Not modeled | Add only if official/operationally applicable | Missing |
| Tip | `orders.tip_amount` | Keep separate and classify according to official invoice treatment | Verify with IRD |
| Payment method | `order_payments.method` | Split by order-payment lines; official bill fields to confirm | Partial |
| Payment reference | `gateway_reference` / payment reference | Split payment snapshot and gateway reference | Partial |
| Offline/device identity | Not modeled | Offline UUID/device/sequence fields proposed | Missing |
| Authentication | No IRD credentials | Official authorization mechanism to obtain from IRD | Missing |
| Idempotency | Payment references exist only | CBMS request/idempotency key and payload hash | Missing |

### 5.3 Sales return mapping

| Official CBMS field | Availability | Required mapping |
|---|---|---|
| Original bill reference | No invoice link | `sales_returns.original_invoice_id` and fiscal number |
| Return bill number | SaaS credit note only | Fiscal/sequence-generated return document number |
| Return date/time | Refund timestamps partial | Approved/issued sales-return timestamp |
| Returned quantities/prices/tax | Payment refund amount only | Line-level return snapshots |
| Return reason | `refund_reason` | Controlled reason code + text |
| Buyer information | Customer partial | Snapshot original buyer fields; official conditional requirements to confirm |
| CBMS reference | None | Submission model fields |

## 6. Security and Compliance Findings

### CRITICAL

1. **Mutable, deleteable sales state can undermine a tax record.**  
   `Order` and `OrderItem` use `SoftDeletes`; the order and totals can be updated after creation.  
   Evidence: `app/Models/Order.php:10-20`, `app/Services/OrderService.php:188-216`, `database/migrations/2026_01_01_000010_create_restaurant_domain_tables.php:129-221`.  
   **Risk:** submitted/reconciled invoices can no longer reflect a trusted immutable original.

2. **No immutable IRD invoice aggregate or audit snapshot exists.**  
   **Risk:** cancellation, refund, reprint or correction cannot preserve the exact submitted payload and printed tax document.

### HIGH

3. **Tenant isolation for every new IRD query must be enforced deliberately.**  
   Eloquent tenant scope exists and is tested, but many service methods use `withoutGlobalScope('tenant')` after explicit tenant IDs.  
   Evidence: `app/Http/Middleware/TenantContext.php:11-44`, `app/Services/OrderService.php:31-116`, `app/Services/OrderService.php:527-548`.  
   **Risk:** future CBMS models/jobs/queued payloads need explicit tenant filtering and authorization.

4. **Tax calculation mismatch can produce incorrect invoices/reports.**  
   Frontend `calculateTotals()` extracts tax for inclusive prices; backend always adds `lineBase * tax_rate / 100` and ignores `tax_inclusive` in recalculation.  
   Evidence: `resources/js/modules/pos/store.ts:35-67`, `app/Services/OrderService.php:121-175`, `app/Services/OrderService.php:188-216`.  
   **Risk:** totals, VAT reports and CBMS payload disagreement.

5. **Payment webhook uses a configured secret fallback and no tenant-specific provider identity.**  
   `PaymentController::webhook()` verifies HMAC but uses an environment fallback secret; payment lookup is without tenant scope.  
   Evidence: `app/Http/Controllers/Api/V1/Restaurant/PaymentController.php:115-141`.  
   **Risk:** webhook misconfiguration or cross-tenant replay if reference collisions occur.

6. **Partial refunds do not create financial correction documents.**  
   Evidence: `app/Http/Controllers/Api/V1/Restaurant/PaymentController.php:85-112`.  
   **Risk:** revenue and VAT remain unreconciled.

7. **Audit log lacks tamper resistance and invoice payload chaining.**  
   Evidence: `database/migrations/2026_01_01_000008_create_support_audit_tables.php:30-45`, `app/Support/AuditLogger.php:8-28`.  
   **Risk:** ordinary database access or application bug can modify/remove audit evidence.

8. **No IRD credential management, key separation or rotation workflow exists.**

9. **No offline conflict/sequence reservation controls exist.**  
   **Risk:** concurrent devices could create duplicate/gapped sequences or submit the wrong invoice.

### MEDIUM

10. **Existing SaaS `tax_number` is ambiguous and may be misused for restaurant VAT/PAN.**  
    Evidence: `database/migrations/2026_12_09_000001_expand_saas_billing_tables.php:13-19`, `app/Models/Tenant.php:13-19`.

11. **The product/modifier tax logic may overcharge or misclassify modifiers.** `syncItems()` taxes unit price plus modifier total at the product tax rate. This needs explicit official/category and modifier treatment.

12. **Tax is calculated before a discount is applied in backend item fields.** `recalculate()` allocates tax to each pre-discount line, then applies a separate order discount. Official allocation/rounding must be confirmed.

13. **Refund state is payment-level; full refund sets order payment_status to refunded but does not prevent later mutations/reprinting.**

14. **Order cancellation after payment is blocked only if status is completed.** It does not distinguish finalized IRD invoices.

15. **Receipt reprints are not recorded and copy type/duplicate marking is absent.**

16. **There is no delivery charge field.** The type `delivery` exists, but no separate charge calculation exists.

### LOW

17. **Random `ORD-*` numbers expose no operator/time/sequence clues but are unsuitable for legal fiscal use.**  
    Evidence: `app/Services/OrderService.php:527-535`.

18. **The SaaS invoice sequence service has platform-wide settings and is not a reusable fiscal sequence for restaurant sales.**  
    Evidence: `app/Services/Billing/InvoiceNumberService.php:10-77`.

### Credential/release security recommendations

- Store IRD credentials only in encrypted columns or a secrets manager, encrypted at rest and separated by environment.
- Use an application-level key scoped per tenant and versioned key ID; rotate without overwriting prior audit evidence.
- Use separate mock, integration-test, IRD test and production endpoints/credentials.
- Never place credentials or decrypted secrets in React, JSON responses, audit metadata or exception/log fields.
- The existing eSewa encrypted cast pattern is reusable conceptually, but must not be treated as IRD credential approval.
- Require `settings.manage`/a dedicated `ird.manage_credentials` permission for create/update/rotation.
- Require stronger approval for production environment activation and prevent ordinary store settings from exposing secret values.
- Queue jobs must verify tenant status, active profile, environment and permission context; jobs must not trust client-supplied tenant IDs.
- Redact authorization headers, secret fields and tokens from logs.
- Pin TLS/CA, validate certificates and configure strict transport timeouts.

## 7. React UI/UX Requirements

### Reusable existing screens

- POS: [PosPage.tsx](/d:/GRM%20-%20Open%20code/resources/js/modules/pos/pages/PosPage.tsx:60), Checkout, Receipt and held/open bill components.
- Settings: [SettingsPage.tsx](/d:/GRM%20-%20Open%20code/resources/js/modules/settings/pages/SettingsPage.tsx:60).
- Orders: `resources/js/modules/orders/pages/`
- Payments: `resources/js/modules/payments/pages/`
- Reports: [ReportsPage.tsx](/d:/GRM%20-%20Open%20code/resources/js/modules/reports/pages/ReportsPage.tsx:1).
- Customers and branches for buyer/PAN and outlet selection.
- Existing permission store and API client.

### 7.1 IRD Billing Dashboard

- Filters: branch, fiscal year, date range, invoice status, submission status.
- KPIs: invoice count, gross sales, taxable sales, VAT, cancelled/returned, pending/failed CBMS submissions.
- Actions: retry eligible, open register, run tax report, export, view environment status.
- Permissions: `ird.dashboard.view`, `ird.submissions.retry`.

### 7.2 Taxpayer Configuration

- Fields: tenant/branch, legal name, PAN, VAT registration number/status, registration effective dates, fiscal-year profile, sequence prefix/format, address/city, environment.
- Actions: save draft, validate, activate, rotate credentials, test connection, view change history.
- Must not render decrypted passwords/secrets.
- Permissions: `ird.tax_profile.manage`, `ird.credentials.manage`, `ird.credentials.rotate`.

### 7.3 Invoice Register

- Filters: number, date, branch, status, payment, buyer PAN, source, CBMS status.
- Columns: fiscal number, original order, issue time, buyer, taxable amount, VAT, total, invoice status, CBMS status.
- Actions: view, print/reprint, download, cancel (controlled), create return/credit, view audit, copy payload hash/submission reference.
- Permissions: `ird.invoice.view`, `ird.invoice.reprint`, `ird.invoice.cancel`, `ird.return.create`.
- Reprint must record copy number and reason.

### 7.4 CBMS Submission Monitor

- Filters: environment, status, operation, fiscal year, branch, from/to, attempt count, error code.
- Statuses: queued, sending, accepted, rejected, retry_waiting, permanent_failure, reconciled.
- Actions: inspect redacted payload metadata, retry, reconcile, cancel a local retry, open invoice.
- No raw secret or full credential display.
- Permissions: `ird.submission.view`, `ird.submission.retry`, `ird.submission.reconcile`.

### 7.5 Credit Notes and Sales Returns

- Fields: original invoice, selected lines/quantities, taxable amount, VAT amount, reason code/text, approval, issue date.
- Actions: preview, validate, issue, submit, void before final? only if IRD-confirmed, print and export.
- Permissions: `ird.return.view/create/approve/submit`.

### 7.6 Tax Reports

- Filters: branch, Nepal fiscal year/date range, invoice status, tax category, CBMS status.
- Sections: sales register, VAT by category/rate, cancellation/return register, submission reconciliation, sequence gaps, offline pending.
- Export CSV/PDF/XLSX only through authorized report actions.

### 7.7 Audit Logs

- Filters: tenant, branch, entity, action, actor, date, hash chain state.
- Actions: view, verify hash chain, export protected audit report.
- Invoice-sensitive actions include finalization, cancellation, return, reprint, config change and credential change.

### 7.8 Integration Environment Settings

- Fields: environment, service endpoint, profile/credential key ID, timeout, retry count, queue mode, test/production activation.
- Status: mock, integration-test, IRD-test if confirmed, production.
- Actions: validate config, run mock test, run official test if IRD supplies access, production activation approval.
- Permissions: `ird.environment.manage`, `ird.environment.activate`.

## 8. Testing Gap Analysis

### Existing tests

| Area | Existing evidence |
|---|---|
| Tenant isolation/RBAC | `tests/Feature/TenantIsolationAndRbacTest.php` |
| POS/kitchen/inventory/split payment | `tests/Feature/PosKitchenInventoryE2ETest.php` |
| QR ordering/payment/refund/webhook signature | `tests/Feature/PublicQrOrderingAndPaymentsTest.php` |
| eSewa integration/environment credentials | `tests/Feature/EsewaPaymentIntegrationTest.php`, `tests/Unit/EsewaGatewayTest.php` |
| SaaS billing lifecycle, partial payment, credit note | `tests/Feature/SaasBillingLifecycleTest.php` |
| POS cart/totals | `resources/js/modules/pos/store.test.ts` |
| Settings/UI and responsive POS | Various React tests |

### Missing tests

1. Tax calculation unit tests for tax-exclusive, tax-inclusive, discount allocation, modifiers, delivery/service/tip and rounding.
2. Backend/frontend parity tests for every tax mode.
3. Fiscal-year numbering and sequence rollover tests.
4. Concurrent invoice finalization for two POS terminals and same tenant/branch.
5. Cross-tenant and cross-branch finalization/submission tests.
6. Immutable invoice snapshot tests, mutation/delete prevention and soft-delete behavior.
7. Invoice finalization only once and no finalization after cancellation.
8. Partial/full payments and unpaid/paid invoice state tests.
9. CBMS success, accepted, rejected, timeout and malformed response tests.
10. Mock HTTP tests for `/api/bill` and `/api/billreturn` (ordinary tests must mock all IRD HTTP).
11. Retry/backoff/idempotency/deduplication tests.
12. Sales-return line, VAT and duplicate-return tests.
13. Reprint copy/reprint history tests.
14. Credential encryption, masking, rotation and environment separation tests.
15. Queue authorization and tenant rebinding tests.
16. Offline local invoice and sync/duplicate conflict tests.
17. Sequence gap/reconciliation tests.
18. Audit hash-chain/tampering tests.
19. Backup/restore/recovery test and invoice reconstruction test.
20. Customer PAN validation and sensitive-data exposure tests.

### Recommended test structure

- Unit: monetary/tax engine, sequence formatting, payload transformers, hash and redaction helpers.
- Feature: invoice lifecycle, tenant/branch authorization, credit note/returns, reprint and credentials.
- Integration: official CBMS test endpoint only in explicitly named integration environment; default suites must mock HTTP.
- Concurrency: database-lock sequence reservation and duplicate finalization.
- Security: webhook authenticity, payload forgery, authorization, secret exposure, audit tampering.
- Frontend: screen permissions, no secret fields, filters/status/actions and POS visual/server total parity.
- End-to-end: POS → immutable invoice → CBMS mock → reconciliation → print/reprint/report.

## 9. Implementation Roadmap

### Phase 1: Architecture and database foundation

- **Tasks:** Confirm IRD document categories and legal ownership model; define tenant/branch taxpayer profile; design immutable invoice aggregate; separate operational order from fiscal invoice; migrate sequence design; add environment and audit foundations.
- **Dependencies:** IRD specification and taxpayer category confirmation.
- **Deliverables:** Approved data model, domain/service interfaces, sequence and tenant invariants, threat model.
- **Relevant existing files:** `database/migrations/2026_01_01_000010_create_restaurant_domain_tables.php`, `app/Models/Concerns/BelongsToTenant.php`, `app/Models/Order.php`, `app/Services/OrderService.php`.
- **New files required:** Taxpayer profile/fiscal models and migrations, invoice aggregate/line/state migration and domain services.
- **Testing:** Tenant isolation, schema foreign keys/uniqueness, migration rollback, no secret exposure.

### Phase 2: Tax calculation engine

- **Tasks:** Create server-authoritative calculation engine; effective-dated tax categories/rates; unify backend/frontend tax-inclusive/exclusive behavior; deterministic discount allocation and rounding; classify service/delivery/tip; add document snapshot.
- **Dependencies:** Official VAT/tax rules and invoice field classification; Phase 1.
- **Deliverables:** Tax engine API, result DTO, product tax configuration.
- **Relevant existing files:** `app/Services/OrderService.php`, `resources/js/modules/pos/store.ts`, `app/Http/Controllers/Api/V1/Restaurant/SettingsController.php`, `app/Models/Product.php`.
- **New files required:** `TaxCalculationService`, tax category/rule services/models and adapters.
- **Testing:** Unit matrix, frontend parity, rounding/discount/modifier cases.

### Phase 3: Invoice generation and fiscal numbering

- **Tasks:** Finalize invoice from paid/eligible order snapshot; generate branch/fiscal-year document number atomically; freeze line/item/payment totals; prevent mutation and duplicate finalization.
- **Dependencies:** IRD numbering format and Phase 1/2.
- **Deliverables:** Finalized invoice/register, line snapshots, sequence allocation and reprint metadata.
- **Relevant existing files:** `app/Services/OrderService.php`, `app/Models/Order.php`, `app/Services/Billing/InvoiceNumberService.php`.
- **New files required:** Invoice finalization service/repository/models, sequence service, invoice register controller.
- **Testing:** Concurrency, fiscal rollover, sequence gaps, immutability and reprint.

### Phase 4: Invoice lifecycle and credit notes

- **Tasks:** Define draft/finalized/paid/partially paid/cancelled/returned states; controlled cancellation; sales returns/credit notes; partial/full refund linkage; prevent order mutation after finalization.
- **Dependencies:** Phase 3 and IRD correction/cancellation rules.
- **Deliverables:** State machine, cancellation/return services, reason/approval workflow.
- **Relevant existing files:** `app/Http/Controllers/Api/V1/Restaurant/PaymentController.php`, `app/Services/OrderService.php`, `app/Models/CreditNote.php`.
- **New files required:** Sales return/credit-note models/services/controllers.
- **Testing:** Lifecycle transitions, refund totals, duplicate/cross-tenant returns.

### Phase 5: IRD CBMS integration

- **Tasks:** Obtain official schema and test credentials; implement endpoint/config abstraction, payload mapping, validation, idempotency, queues, retries, signing if confirmed, response parsing and logging.
- **Dependencies:** IRD sample schema/test access and Phases 1-4.
- **Deliverables:** Mock adapter, integration adapter, submission jobs/models/monitor.
- **Relevant existing files:** `app/Services/Esewa/EpayV2Gateway.php`, `app/Models/EsewaGatewayConfiguration.php`, `config/queue.php`.
- **New files required:** CBMS client, payload transformers, credential service, submission/attempt models/jobs and monitor controller.
- **Testing:** HTTP mocks, success/failure, retry, timeout, duplicate, malformed payload/response.

### Phase 6: React dashboard and settings

- **Tasks:** Add Taxpayer Configuration, Invoice Register, Submission Monitor, Credit Notes/Returns, Tax Reports, Audit Logs and Environment Settings.
- **Dependencies:** Stable backend APIs and Phase 3-5.
- **Deliverables:** Permission-gated React screens/actions.
- **Relevant existing files:** `resources/js/modules/settings/pages/SettingsPage.tsx`, POS/report/order/payment screens and router.
- **New files required:** `resources/js/modules/ird-billing/` and API/types/components.
- **Testing:** React permission, filtering, redaction, reprint/cancel/return actions.

### Phase 7: Security, audit and backup

- **Tasks:** Implement credential vault/key rotation, tenant-aware authorization, immutable audit/hash chain, sensitive log redaction, backups, restore/reconstruction and production environment approvals.
- **Dependencies:** Credential/approval model and invoice aggregate.
- **Deliverables:** Security controls, audit verification, backup/restore runbook and monitoring.
- **Relevant existing files:** `app/Support/AuditLogger.php`, `app/Http/Middleware/TenantContext.php`, eSewa credential model/controller.
- **New files required:** Audit event/chain service, credential key service, runbooks/config.
- **Testing:** Secret masking, forgery, tampering, authorization, restore and rotation.

### Phase 8: Offline synchronization

- **Tasks:** Add local device store/local invoice draft, reserve offline-safe numbers only after IRD confirmation, create unique offline IDs, queue payloads, reconcile conflicts and block out-of-sequence submission.
- **Dependencies:** IRD offline rules and Phase 3/5.
- **Deliverables:** Offline POS service, sync jobs/status/conflict UI.
- **Relevant existing files:** POS frontend, POS API and order service.
- **New files required:** Local sync store/worker/adapters, server reconciliation endpoints/jobs/models.
- **Testing:** Offline create, network loss, replay, duplicate, conflict, sequence gap and device replacement.

### Phase 9: Automated testing and compliance validation

- **Tasks:** Complete unit/feature/integration/concurrency/security suites; run tax/report reconciliation; test official IRD test environment; red-team duplicate and replay scenarios.
- **Dependencies:** Phases 1-8.
- **Deliverables:** CI suite, external integration evidence, defect register and release gate.
- **Relevant existing files:** `tests/Feature/*`, `tests/Unit/*`, frontend Vitest tests.
- **New files required:** IRD mock fixtures/adapters and dedicated test suites.
- **Testing:** Every audit gap and all listed test cases.

### Phase 10: IRD software listing preparation

- **Tasks:** Prepare functional and source documentation, versioned configuration, sample test records, security/backup evidence, official test reports, hosting compliance and user documentation; obtain approval.
- **Dependencies:** IRD official documents and successful test certification.
- **Deliverables:** Listing package, compliance matrix, deployment evidence, support/incident procedure.
- **Relevant existing files:** Reports, settings, POS, invoice and audit implementation.
- **New files required:** Documentation under `docs/ird-billing/` and external evidence package.
- **Testing:** Official test scenarios plus internal final validation.

## 10. Final Recommendation

1. **Is Gosika RMS ready for IRD integration?**  
   **No.** It is ready to reuse POS/payment/tenant/report foundations, but core fiscal invoicing and CBMS capabilities are absent.

2. **What must be fixed before development?**  
   - Obtain the official CBMS payload schema, authentication, test URL/credentials and Electronic Billing Procedure 2082 from IRD.
   - Confirm whether and for which taxpayers the service is mandatory.
   - Confirm fiscal-year numbering, sequence rules, cancellation/return rules, offline behavior and software listing/cloud requirements.
   - Approve a new invoice data model and tax domain design.
   - Resolve frontend/backend tax calculations before adding an API payload.

3. **Which existing components can be reused?**  
   - Tenant/branch/RBAC foundations.
   - POS cart/order/item/modifier/payment records.
   - eSewa environment separation and encrypted credential pattern.
   - Existing 58mm/80mm receipt UI and settings.
   - React report, order, customer, branch and settings screens.
   - Queue jobs, audit logging and SaaS invoice sequence concepts.
   - Existing Vitest/PHPUnit test infrastructure.

4. **What needs to be built from scratch?**  
   - Taxpayer profiles and fiscal-year configuration.
   - IRD invoice/line snapshot and immutable state machine.
   - Fiscal sequence management.
   - Customer PAN data and sales credits/returns.
   - CBMS client, payload mapping, submission/retry/idempotency and response log.
   - IRD dashboard and billing screens.
   - Offline invoice store/sync/reconciliation.
   - Tamper-resistant audit and backup/recovery controls.

5. **Highest-risk architectural decisions**  
   - Using mutable `orders` instead of a dedicated immutable invoice.
   - Relying on random order numbers for a fiscal sequence.
   - Keeping tax logic split between frontend and backend.
   - Exposing a credential or endpoint configuration model that could cross environments/tenants.
   - Assuming public CBMS connectivity implies listing approval.
   - Assuming offline sale generation is legal without IRD confirmation.

6. **What must be confirmed with IRD?**  
   - Exact CBMS schema, auth and endpoints.
   - Test/production credential provisioning process.
   - Mandatory taxpayer categories and PAN/VAT fields.
   - Fiscal numbering and billing correction/cancellation/return procedures.
   - Tax-inclusive/exclusive and service/delivery/tip treatment.
   - Offline/contingency invoice handling.
   - Hosting, uptime, backup, logging and software listing requirements.
   - Test and approval certification process.

7. **Recommended implementation order**  
   1. IRD requirements/specification confirmation.
   2. Architecture/database foundation.
   3. Server-authoritative tax engine.
   4. Immutable invoice and fiscal numbering.
   5. Cancellation/returns/refunds lifecycle.
   6. Mock CBMS integration, then official test integration.
   7. React billing dashboard/settings.
   8. Security/audit/backup controls.
   9. Offline synchronization.
   10. Automated testing and IRD software listing preparation.

## Assumptions and unresolved questions

- This audit assumes the existing deployment is a multi-tenant SaaS with restaurant tenants and branch/outlet isolation.
- It assumes no restaurant tenant is necessarily VAT-registered or subject to the same electronic-billing obligations; that determination is outside the source code.
- It assumes `tax_inclusive=false` is default only because the existing settings default it to false; this is not an IRD determination.
- The public CBMS hostname was probed only as documentation/access verification and no production requests or credentialed operations were sent.
- The report does not assert that the root 404 is permanent or that official test credentials should exist publicly.
