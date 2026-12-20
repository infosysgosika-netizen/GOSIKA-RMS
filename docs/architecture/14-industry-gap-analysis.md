# GOSIKA — 14-Industry Platform Gap Analysis & Phased Implementation Plan

**Date:** 2026-12-20  
**Branch:** `feat/multi-industry-platform`  
**Scope:** Comparison of the 14-Industry Business Management Specification against the current repository state.

> **Execution rule:** Do not implement all 14 industries in one unreviewed pass. Complete one phase at a time with automated tests and verification before moving to the next.

---

## 1. Status Classification Key

| Status | Meaning |
|---|---|
| **Already implemented** | Working DB schema, backend API, and UI exist in the repository |
| **Needs extension** | Backend schema/API exists, or core feature exists, but specialized UI/workflows are missing |
| **Needs improvement** | Implemented for baseline usage, needs industry-specific labels, dashboards, or UX |
| **Completely new** | Requires new migrations, models, services, controllers, routes, and UI pages |
| **Blocked / Regulated** | Requires verified external specifications (IRD CBMS or Nepal pharmacy regulations) |

---

## 2. Layer A — Shared Business Management Gap Matrix

| Area | Status | What Exists Now | Gap to Close |
|---|---|---|---|
| **Business Setup & Module Lock** | **Already implemented** | `business_types`, `module_registry`, `tenant_business_profiles`, `tenant_modules`, `BusinessOnboardingPage`, `ActiveModulesPage` (category locked post-setup; modules strictly plan-derived) | Add industry-aware default sidebar presets for all 14 categories |
| **Super Admin (Multi-Industry)** | **Already implemented** | Category filtering (`TenantCategoryFilter`), category-scoped plans, editable module registry, Business Categories manager, System Health | Minor polish as new industry modules are added |
| **Auth & Branding** | **Already implemented** | `GOSIKA` / `GOSIKA OS` branding, refactored login/forgot/reset pages, 6-account demo switcher | Add demo accounts for newly implemented industries as needed |
| **Dashboard** | **Needs improvement** | Single shared dashboard (`resources/js/modules/dashboard`) | Add industry-specific widget groups per category (no duplicated dashboard shell) |
| **Catalog & Variants** | **Needs extension** | `brands`, `product_attribute_*`, `product_barcodes`, `unit_conversions`, `product_prices`, `/api/v1/catalog/*` (incl. `barcode-lookup`) | Build full UI for Brands, Attribute Matrix, Unit Conversions, Barcode Labels, Bulk Import |
| **General Inventory** | **Needs extension** | `warehouses`, `location_stock`, `product_stock_movements`, `stock_adjustments`, `stock_transfers`, `/api/v1/general-inventory/*` | Build dedicated UI pages for Warehouses, Stock Adjustments, Stock Transfers, Movement History |
| **Purchasing & Suppliers** | **Needs extension** | `purchase_documents`, `purchase_receipts`, `supplier_ledger_entries`, `supplier_payments` (backend) + basic restaurant PO UI | Build UI for Goods Receiving (partial receiving), Purchase Bills, Supplier Ledger & Payments |
| **Customers & Receivables** | **Needs extension** | `customer_credit_limits`, `customer_ledger_entries`, `/api/v1/ledgers/*` (backend) + basic customer CRUD | Build UI for Customer Detail Tabs, Customer Ledger, Payment Collection & Credit Limits |
| **Sales, POS & Returns** | **Needs extension** | `RetailPosPage`, `SalesRegisterPage`, 80mm/58mm thermal receipt with SVG QR, `sales_returns`, `sales_credit_notes`, tax rule (`exclusive` = 0 VAT, `inclusive` = VAT % extracted) | Build UI for Sales Returns, Credit Notes, Held Sales/Drafts, Split Payment allocation |
| **Finance & Expenses** | **Needs extension** | `expenses` table & API in `SalesReturnAndLedgerController`, shifts & payments UI | Build Expenses page (create/approve/reverse) and richer Cash Register reconciliation |
| **Reports & Export** | **Already implemented** | `ReportsPage`, `report-export.ts` (custom business Print, auto-sized Excel `.xls`, UTF-8 CSV) | Add industry-specific report tabs as each industry module ships |
| **Tax & Fiscal (IRD)** | **Blocked / Regulated** | Internal foundation (`electronic_invoices`, `fiscal_invoice_sequences`, `invoice_audit_events`, `cbms_status = not_submitted_mock`) | **Do not claim IRD compliance.** Live CBMS blocked until official IRD API spec & sandbox credentials are verified (`cbapi.ird.gov.np` returned HTTP 404 in readiness audit) |

---

## 3. Layer B — 14-Industry Specialized Workspace Gap Matrix

| # | Business Code | Industry | Status | Existing Support | Missing Specialized Capabilities |
|---|---|---|---|---|---|
| 1 | `restaurant` | Restaurant & Cafe | **Already implemented** (partial gaps) | Full POS, Tables/Floors, Kitchen KDS, KOT, QR Ordering, Menu/Modifiers, Recipes, Wastage, E2E tests | Reservation management, Delivery management, multi-station KOT refinements |
| 2 | `general_store` | General Store | **Needs extension** | `RetailPosPage`, `SalesRegisterPage`, barcode lookup API, `Everest Mart` demo | Hold/resume bill UI, quick keyboard billing shortcuts, retail offers (Buy X Get Y), reorder alerts |
| 3 | `grocery` | Grocery & Supermarket | **Completely new** (core retail reusable) | Shares `RetailPosPage` & `unit_conversions` schema | Weighing-based billing (kg/g rate calc), multi-unit checkout UX, batch/expiry tracking, promotions & loyalty |
| 4 | `fashion` | Fashion & Clothing | **Needs extension** | `Himalayan Threads` demo, variant/attribute schema | Size × Colour variant matrix editor, barcode label printing, size/colour exchange workflow, design/collection reports |
| 5 | `footwear` | Footwear | **Completely new** (reuses Fashion) | Shares `fashion` module & variant schema | EU/UK/US shoe size systems, brand/model variant matrix, exchange flow |
| 6 | `electronics` | Electronics & Mobile | **Completely new** | `TechZone Nepal` demo, `electronics` registered in `module_registry` | IMEI 1/2 & serial number tracking, device status lifecycle, warranty management, repair job cards & technician workflow |
| 7 | `wholesale` | Wholesale & Distribution | **Needs extension** | `Koshi Wholesale` demo, `customer_credit_limits`, `product_prices` schema | Customer classification, tiered qty pricing, credit limit warning/override audit, sales orders → delivery workflow, overdue aging |
| 8 | `hardware` | Hardware & Building Materials | **Completely new** | `unit_conversions` schema, `hardware` registered | Measurement-based billing (length/width/height/area/volume), custom units, vehicle/driver material delivery tracking |
| 9 | `cosmetics` | Cosmetics & Beauty | **Completely new** | Shares `retail` & catalog schema | Shade/volume variants, batch/expiry alerts, customer loyalty points & rewards |
| 10 | `furniture` | Furniture | **Completely new** | Shares `retail` & catalog schema | Custom dimensions/finish orders, quotations → sales order conversion, production status tracking, advance payments |
| 11 | `appliances` | Home Appliances | **Completely new** (reuses Electronics) | Shares `electronics` module | Serial tracking, warranty card/claims, installation scheduling, technician service jobs, delivery schedule |
| 12 | `services` | Service-Based Business | **Completely new** | `services` registered, non-stock `product_type` | Service catalog (duration, staff), booking calendar (daily/weekly/monthly), appointments, service orders, hourly/fixed billing |
| 13 | `pharmacy` | Pharmacy & Medical Store | **Blocked / Regulated** (internal scaffold possible) | `pharmacy` registered in `module_registry` | Generic/strength/dosage forms, strict batch tracking, FEFO expiry workspace, near-expiry/expired alerts, prescription records, write-offs. **Must not claim regulatory compliance without verified Nepal requirements.** |
| 14 | `other_retail` | Other Retail Business | **Needs improvement** | Uses `RetailPosPage` & shared core | Configurable fields & default retail workspace preset |

---

## 4. Proposed Phase-by-Phase Implementation Plan

### Phase 1 — Industry Shell, Navigation & Dashboard Scaffolding (Recommended First)
- **Goal:** Ensure every one of the 14 business categories has its own clean sidebar configuration, terminology, and category-aware dashboard widgets (without hiding restaurant pages from restaurant tenants or showing irrelevant pages to non-restaurant tenants).
- **Deliverables:**
  - Centralized industry workspace config (`resources/js/config/industry-workspaces.ts`) covering all 14 codes.
  - Industry-specific dashboard widget panels inside existing `DashboardPage`.
  - Feature tests verifying workspace config & permission scoping.

### Phase 2 — Shared Business Core UI Completion (High Immediate ROI)
- **Goal:** Expose the already-built backend APIs from earlier Phases 2–5 as polished, production-ready UI pages used by **all** non-restaurant and hybrid businesses.
- **Deliverables:**
  - General Inventory UI: Warehouses, Stock Overview, Stock Adjustments, Stock Transfers, Movement History (`/api/v1/general-inventory/*`).
  - Catalog Extensions UI: Brands, Attributes, Unit Conversions (`/api/v1/catalog/*`).
  - Purchasing UI: Goods Receiving (partial receiving + stock update), Supplier Ledger & Payments.
  - Customers & Sales UI: Customer Ledger & Payment Collection, Sales Returns & Credit Notes, Hold/Resume Draft Sales.
  - Finance UI: Expenses management (draft → approve → reverse).
- **Verification:** Feature tests + `npm.cmd run build` + live browser walkthrough on `Everest Mart` & `Koshi Wholesale`.

### Phase 3 — Retail Family Specializations
- **Industries:** `general_store`, `grocery`, `fashion`, `footwear`, `cosmetics`, `other_retail`.
- **Deliverables:**
  - General Store: Keyboard-fast POS shortcuts, held bills, reorder alerts, simple promos.
  - Fashion & Footwear: Size × Colour matrix builder (EU/UK/US presets for Footwear), printable barcode labels, size/colour exchange flow.
  - Grocery & Cosmetics: Weighing-based POS line calculator, batch/expiry tracking UI, shade variants, loyalty points ledger.

### Phase 4 — Specialized Trade & Service Industries
- **Industries:** `wholesale`, `electronics`, `appliances`, `hardware`, `services`, `furniture`.
- **Deliverables:**
  - Wholesale: Customer groups, tiered qty pricing engine, credit limit warning/override audit, sales order → dispatch → invoice workflow, overdue aging.
  - Electronics & Appliances: IMEI/serial registry, warranty tracker, repair/service job cards, installation scheduling.
  - Hardware: Measurement calculator (`L × W × H / area / volume`), unit conversion checkout, vehicle/driver delivery tracker.
  - Furniture: Quotations, custom orders, production tracker, advance/balance schedule.
  - Services: Non-stock service catalog, booking calendar, appointments, service orders.

### Phase 5 — Restaurant Workspace Enhancements (Preserve Existing)
- **Goal:** Add Reservation Management, Delivery Management, and multi-station KOT refinements while preserving all existing restaurant workflows and passing `PosKitchenInventoryE2ETest`.

### Phase 6 — Pharmacy Workspace (Regulated Module)
- **Goal:** Build medicine master (generic, strength, dosage), strict batch tracking, FEFO expiry workspace, near-expiry/expired alerts, prescription records, and damaged/expired write-offs — clearly labeled as operational tooling pending official regulatory verification.

### Phase 7 — IRD Fiscal Integration
- **Status:** Blocked until official IRD technical docs & sandbox credentials are verified. Keep internal `electronic_invoices` and `cbms_status = not_submitted_mock` clearly labeled.

### Phase 8 — Cross-Industry QA & Production Readiness
- Automated Pest/PHPUnit + Vitest + live browser verification across demo accounts for every shipped industry.

---

## 5. Non-Negotiable Constraints
1. Preserve existing restaurant POS, KDS, KOT, tables, QR ordering, recipes, wastage, and regression tests.
2. Keep business category **locked after onboarding**; plans are category-scoped; modules are strictly plan-derived.
3. Keep user tax rule: **`exclusive` = zero VAT (`tax = 0`)**; **`inclusive` = VAT extracted & displayed with `%`**.
4. Keep **`GOSIKA` / `GOSIKA OS`** branding (no `GOSIKA RMS`).
5. Never invent IRD CBMS endpoints or claim unverified fiscal/pharmacy compliance.
