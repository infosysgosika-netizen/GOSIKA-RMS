# GOSIKA Multi-Industry Business Management Platform — Master BRS Index & Shared Workflows

**Company:** GOSIKA INFOSYS PVT. LTD.  
**Branch:** `feat/multi-industry-platform`  
**Status:** Complete BRS Suite — Ready for Review (No new coding started for unreviewed modules)

---

## 1. Document Suite Index

| File | Industries Covered |
|---|---|
| [00-master-index-and-workflows.md](file:///d:/GRM%20-%20Open%20code/docs/brs/00-master-index-and-workflows.md) | Shared Foundation, Role Matrix, Approvals, Nepal Context, Technical Reuse Map & 23 Shared Workflows |
| [01-restaurant-and-retail-group.md](file:///d:/GRM%20-%20Open%20code/docs/brs/01-restaurant-and-retail-group.md) | `01 restaurant`, `02 general_store`, `03 grocery` |
| [02-apparel-and-beauty-group.md](file:///d:/GRM%20-%20Open%20code/docs/brs/02-apparel-and-beauty-group.md) | `04 fashion`, `05 footwear`, `09 cosmetics`, `14 other_retail` |
| [03-trade-hardware-and-services-group.md](file:///d:/GRM%20-%20Open%20code/docs/brs/03-trade-hardware-and-services-group.md) | `06 electronics`, `07 wholesale`, `08 hardware`, `10 furniture`, `11 appliances`, `12 services` |
| [04-pharmacy-regulated-brs.md](file:///d:/GRM%20-%20Open%20code/docs/brs/04-pharmacy-regulated-brs.md) | `13 pharmacy` *(regulated category — no unverified compliance claims)* |

---

## 2. Shared Business Foundation (Actual Repo Mapping)

| Domain | Existing Repo Asset (Reuse) | Extension Needed |
|---|---|---|
| **Tenant & Business Profile** | `business_types`, `tenant_business_profiles`, `BusinessConfigurationController`, `BusinessOnboardingPage` | Add Nepal address fields (`province`, `district`, `municipality`, `ward`), `fiscal_year_start`, `opening_date` |
| **Branches** | `branches`, `BranchController`, `BranchesPage` | Add `operating_hours`, `manager_id`, default warehouse link, POS counter registry |
| **Employees & RBAC** | `users`, `roles`, `permissions`, `StaffController`, `RolesPage` | Add `employee_code`, `job_position`, `joining_date`, industry role presets |
| **Catalog** | `products`, `categories`, `brands`, `product_variants`, `product_attribute_*`, `product_barcodes`, `unit_conversions`, `product_prices` | Add UI for attributes, conversions, price tiers, bulk Excel import, duplicate action |
| **Inventory** | `warehouses`, `location_stock`, `product_stock_movements`, `stock_adjustments`, `stock_transfers` | Add batch/expiry table (`stock_batches`), serial/IMEI table (`stock_serial_numbers`), showroom vs warehouse location flags |
| **Purchasing** | `suppliers`, `purchase_documents`, `purchase_receipts`, `supplier_ledger_entries`, `supplier_payments` | Add Purchase Requests, Quotations, Purchase Returns, historical purchase price ledger |
| **Sales & Billing** | `sales_documents`, `sales_document_lines`, `sales_payments`, `sales_payment_allocations`, `sales_returns`, `sales_credit_notes`, `SalesCheckoutService`, `TaxCalculationService` | Add Quotations, Sales Orders, Deliveries, Exchanges, Held Bills UI |
| **POS & Mobile Scanner** | `RetailPosPage`, `PosPage` (restaurant), `pos_sessions`, `pos_mobile_pairings`, `pos_scan_events`, `pos_print_jobs`, `MobileScannerPage`, `BarcodeLabelsPage` | Add industry hooks on scan (batch picker for pharmacy, IMEI picker for electronics, measurement prompt for hardware) |
| **Customers & Finance** | `customers`, `customer_credit_limits`, `customer_ledger_entries`, `expenses`, `shifts`, `payments` | Add full UI pages for ledgers, collections, expense approval, cash closing approval |
| **Reports** | `ReportController`, `ReportsPage`, `report-export.ts` (Print / Excel `.xls` / CSV) | Add industry-specific report tabs & filters |
| **Fiscal / IRD** | `taxpayer_profiles`, `tax_categories`, `fiscal_years`, `fiscal_invoice_sequences`, `electronic_invoices`, `cbms_submissions` (`not_submitted_mock`) | **Blocked pending official IRD technical spec & sandbox credentials** |

---

## 3. Non-Negotiable Platform Rules (Locked Requirements)

1. **Category Lock:** Business category is locked after onboarding; tenants may only switch/upgrade **category-scoped plans**.
2. **Plan-Derived Modules:** Enabled modules come strictly from the active subscription plan (no manual self-toggle).
3. **Tax Rule:** `exclusive` mode = **zero VAT (`tax = 0`)**. `inclusive` mode = VAT extracted from price and displayed with **`%`** (e.g., `VAT (13% incl.)`).
4. **Branding:** Always **`GOSIKA` / `GOSIKA OS` / `Business OS`** — never `GOSIKA RMS`.
5. **Financial Immutability:** Never delete finalized invoices, stock movements, or ledger entries; always use reversal, return, credit note, or adjustment entries.
6. **Tenant & Branch Isolation:** Every API query, broadcast channel, and report enforces `tenant_id` and permitted `branch_id` server-side.
7. **Idempotency:** Checkout, payment, stock deduction, and mobile scan endpoints use idempotency keys / unique UUIDs so retries never double-post.

---

## 4. Role-Specific Workspace Matrix

| Role | Core Access | Hidden / Blocked |
|---|---|---|
| **Business Owner** | All branches, consolidated reports, settings, billing, approvals, audit logs | Platform Super Admin only |
| **Branch Manager** | Assigned branch dashboard, sales, staff, stock, purchases, expenses, branch reports | Other branches, subscription billing |
| **Cashier** | POS, new sale, held bills, payments, receipt print, own shift, permitted returns | Cost prices, purchase management, staff/roles, settings |
| **Inventory Manager** | Products, stock, GRN, transfers, adjustments, stock counts, reorder reports | Financial statements, staff/roles, billing |
| **Purchase Manager** | Suppliers, purchase requests, POs, GRN, purchase returns, permitted supplier payments | POS, customer credit overrides, billing |
| **Accountant** | Financial overview, sales/purchase registers, payments, expenses, AR/AP, ledgers, cash/bank reports | POS edits, KOT, staff roles |
| **Industry Roles** | Waiter / Chef / Kitchen Manager (Restaurant), Technician / Salesperson (Electronics/Appliances), Pharmacist / Pharmacy Manager (Pharmacy), Service Staff / Booking Manager (Services), Salesperson / Warehouse / Delivery (Wholesale) | All unrelated admin/finance screens |

---

## 5. Configurable Approval Thresholds Matrix

| Operation | Trigger | Approver | Audit Record |
|---|---|---|---|
| High-value discount | Discount % > branch max | Branch Manager / Owner | Before/after price, reason, approver |
| Invoice cancellation | Any finalized invoice void request | Owner / Manager | Original invoice ref, reversal entry, reason |
| Stock adjustment | Qty or value delta > threshold | Inventory Manager / Owner | Existing qty, new qty, delta, reason |
| Credit limit override | Credit sale exceeds `credit_limit − outstanding` | Owner / Accountant | Limit, current due, override amt, reason |
| Purchase order | PO total > threshold | Owner / Branch Manager | Approval timestamp, note |
| Supplier / Sales return | Above value threshold or no-invoice return | Manager / Owner | Disposition (`sellable`/`damaged`/`quarantine`) |
| Expense approval | Any expense above petty-cash threshold | Owner / Accountant | Receipt attachment, status transition |
| Selling price change | Manual override below cost or > threshold | Owner | Old price, new price, actor |

---

## 6. Nepal Business Context

- **Currency:** `NPR` (Nepalese Rupee), 2-decimal precision, `Rs.` / `NPR` display.
- **Address Structure:** Province (1–7), District, Municipality / Rural Municipality, Ward No., Street/Tole.
- **Phone Validation:** Nepal mobile `+977-9[6-9]\d{8}` or landline.
- **Tax Registration:** 9-digit PAN required; VAT number required when VAT-registered.
- **Payments:** Cash, Bank Transfer, Card, QR Payment (FonePay), Digital Wallets (eSewa, Khalti), Partial & Split Payments, Customer Credit (*udharo* / receivable ledger).
- **Documents:** 58mm & 80mm thermal receipts with QR code; A4 tax/sales invoices; printable statements.
- **Fiscal Integration:** Separated internal foundation (`cbms_status = not_submitted_mock`). Do **not** invent IRD endpoints or claim compliance.

---

## 7. Complete 23 Shared End-to-End Business Workflows

Each entry follows: **Actor → Page → Inputs → Validations → Records Created/Updated → Notifications & Approvals → Failure/Cancel Behavior.**

1. **New Business Setup:** Owner → `/app/onboarding` → Category (locked), legal name, OCR reg no., PAN, VAT, phone, address, city, plan → Mandatory BE+FE validation, PAN 9-digit check, VAT no. required if VAT-registered → Creates `tenant_business_profiles`, syncs plan-derived `tenant_modules`, creates active subscription → Confirmation email/toast → On failure: atomic DB rollback, stays in setup step.
2. **Branch Creation:** Owner → `/app/branches` → Name, code, address, phone, manager → Plan `max_branches` limit & unique code per tenant → Creates `branches`, default `warehouses` row → Notifies assigned manager → Cancel leaves no draft row.
3. **Employee Onboarding:** Owner/Manager → `/app/staff` → Name, mobile, email, role, branch(es), password setup → Plan `max_staff`, unique email → Creates `users`, attaches `user_roles` & `user_branches` (with `tenant_id`) → Sends password setup link → Deactivation preserves audit history.
4. **Product Creation:** Owner/Inv. Mgr → `/app/products` → Name, SKU, barcode, category, brand, unit, cost, selling price, tax rate, image, stock tracking flag → Unique SKU/barcode per tenant, valid prices → Creates `products` (+ optional `product_barcodes`) → Warning if duplicate barcode scanned → Cancel discards unsaved form.
5. **Product Variant Creation:** Owner/Inv. Mgr → `/app/products` (variant tab) → Attribute defs (Size/Color/Shade), combinations, variant SKU/barcode/price → Unique combination & barcode per tenant → Creates `product_variants` & `product_variant_attributes` → Cancel preserves parent product.
6. **Supplier Creation:** Purchase Mgr → `/app/inventory/suppliers` → Name, contact, mobile, PAN/VAT, payment terms, opening balance → Unique code, valid phone → Creates `suppliers` + optional opening `supplier_ledger_entries` → Zero deletion once PO exists (archive only).
7. **Purchase Request:** Staff/Inv. Mgr → `/app/inventory/purchase-orders` (request tab) → Items, qty, urgency, reason → Qty > 0, valid branch → Creates draft request → Notifies Purchase Manager → Reject/cancel stores reason.
8. **Purchase Order (PO):** Purchase Mgr → `/app/inventory/purchase-orders` → Supplier, warehouse, expected date, lines, cost, discount, tax → Supplier active, qty > 0, cost >= 0 → Creates `purchase_documents` (`draft` → `approved`) → Approval notification if > threshold → Cancel releases pending PO qty from reorder calc.
9. **Goods Receiving (GRN):** Inv./Purchase Mgr → `/app/inventory/purchase-orders` (Receive) / General Stock → PO ref, received qty, damaged qty, unit cost, + industry data (batch/expiry, IMEI/serial, variant matrix) → Received <= ordered (unless excess approved), mandatory batch/IMEI where required → Creates `purchase_receipts`, appends `product_stock_movements` (`purchase_receipt`), updates `location_stock`, records historical cost, posts `supplier_ledger_entries` payable → Manager alert on discrepancy/damage → DB transaction rollback on error.
10. **Stock Adjustment:** Inv. Mgr → `/app/inventory/general-stock` → Warehouse, product/variant, type (`increase`/`decrease`/`correction`/`damaged`/`expired`/`opening`), delta, reason → Non-zero delta, reason required, non-negative check → Creates `stock_adjustments` + append-only `product_stock_movements` + updates `location_stock` → Approval required above threshold → Rejected adjustment never alters stock.
11. **Stock Transfer:** Inv. Mgr → Stock Transfers → Source WH, dest WH, items, qty → Source != Dest, sufficient available stock → Creates `stock_transfers` (`draft` → `dispatched` → `received`) → Deducts source at dispatch; **adds dest only upon confirmed receipt** → Discrepancy logged on partial receipt; cancel before dispatch restores reservation.
12. **Retail Sale (POS):** Cashier → `/pos/retail` or `/pos/scanner` → Scan/add items, qty, discount, customer, tax mode, payment method → Active shift optional/checked, price resolved server-side, stock check, idempotency key → Creates `sales_documents`, `sales_document_lines`, `sales_payments`, `sales_payment_allocations`, deducts `location_stock` via movement → Prints 58mm/80mm thermal receipt with QR → Retry with same `idempotency_key` returns existing invoice.
13. **Credit Sale:** Cashier/Salesperson → `/pos/retail` → Customer (required), `allow_credit = true` → Permission check + `credit_limit − outstanding >= total` (or approved override) → Creates `sales_documents` (`unpaid`/`partial`), posts debit to `customer_ledger_entries` → Owner alerted on override → Blocked if anonymous walk-in customer or over limit without approval.
14. **Partial Payment / Collection:** Cashier/Accountant → `/app/sales` or Customer Ledger → Invoice/customer, amount, method, ref → Amount > 0 and <= due (or recorded as unapplied credit) → Inserts `sales_payments` + `sales_payment_allocations`, updates `paid_amount`/`due_amount`/`payment_status`, posts credit to `customer_ledger_entries` → Receipt generated → Failed gateway payment leaves invoice unpaid.
15. **Sales Return:** Cashier/Mgr → `/app/sales` (Return) → Original invoice, line items, qty, reason, condition (`sellable`/`damaged`), restock flag → Qty <= (sold − already returned) → Creates `sales_returns`, `sales_return_lines`, `sales_credit_notes`; restocks **only if `sellable` & `restock=true`**; posts credit note to `customer_ledger_entries` → Original invoice untouched.
16. **Refund:** Manager/Accountant → Returns / Credit Note → Return ref, refund method (`cash`/`bank`/`wallet`/`credit_note`), amount → Approval if above threshold, cash register check if cash → Records refund payment linked to `sales_credit_notes` → Updates shift expected cash → Reversal required on mistake (no delete).
17. **Customer Statement:** Accountant/Salesperson → `/app/customers` (Ledger tab) → Customer, date range → Permission `customers.view` → Read-only chronological `customer_ledger_entries` with opening, debits, credits, running balance → Print / Excel / CSV export.
18. **Supplier Statement:** Accountant/Purchase Mgr → `/app/inventory/suppliers` (Ledger tab) → Supplier, date range → Permission `suppliers.view` → Read-only chronological `supplier_ledger_entries` reconciling to outstanding payable → Exportable.
19. **Cash Register Opening:** Cashier → `/app/payments/shifts` → Branch, counter, opening float → Only one open shift per cashier/counter → Creates shift (`open`) → Logged in shift audit trail.
20. **Cash Register Closing:** Cashier/Manager → `/app/payments/shifts` → Counted actual cash, closing notes → Computes `expected = opening + cash_sales + collections − cash_refunds − cash_expenses` → Saves `actual`, `difference`, status `closed` (manager approval if variance > threshold) → Closing report printable.
21. **Expense Approval:** Staff/Accountant → Expenses → Category, amount, date, branch, payment method, receipt attachment, description → Amount > 0, valid date → Creates `expenses` (`draft` → `approved` / `rejected`); deducts from cash shift if cash & approved → Mistake corrected by reversal entry.
22. **Business Reporting:** Owner/Mgr/Accountant → `/app/reports` → Date range, branch, category/filter → Permission `reports.view` → Aggregated queries reconciled directly to source tables → Custom business Print Report, auto-sized Excel `.xls`, UTF-8 CSV.
23. **User Permission Changes:** Owner → `/app/staff/roles` → Role, permission matrix → Cannot remove own last Owner permission → Updates `role_permissions` & logs audit event → Takes effect immediately on next API call.
