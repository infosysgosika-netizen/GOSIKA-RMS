# GOSIKA Multi-Industry Business Management Platform — Business Requirement Specification (BRS)

**Company:** GOSIKA INFOSYS PVT. LTD.  
**Branch:** `feat/multi-industry-platform`  
**Status:** Draft for Review (do not code industry modules until reviewed)  
**Primary Market:** Nepal (NPR, PAN/VAT, Province/District/Municipality/Ward, Thermal 58mm/80mm & A4, Cash/Bank/QR/Wallet)

> **Compliance Notice:** Live IRD CBMS fiscal integration and regulated Pharmacy compliance rules require verification against current official Nepal government documentation before being treated as compliant.

---

## 1. Shared Foundation (All 14 Industries)

### 1.1 Business, Branch & Identity
- **Business Profile:** Legal name, logo, primary category (**locked after onboarding**), OCR/registration no., PAN/VAT, phone, email, Province/District/Municipality/Ward, currency (`NPR`), fiscal year, status, subscription plan (**category-scoped**), plan-derived modules.
- **Branches:** Name, code, address, manager, hours, assigned staff, warehouses/locations, POS counters, cash registers. Consolidated owner reporting across branches.
- **Employees & Roles:** Owner, Branch Manager, Cashier, Inventory Manager, Purchase Manager, Accountant, plus industry roles (Waiter/Chef/Kitchen Manager, Technician, Pharmacist, Booking Manager, Salesperson/Warehouse/Delivery).

### 1.2 Shared Operational Lifecycles
- **Products / Services:** Name, code/SKU, barcode, QR, category, brand, images, purchase/selling prices, tax mode (`exclusive` = zero VAT; `inclusive` = VAT `%` extracted), unit & conversions, status. Non-stock services skip inventory.
- **Customers & Suppliers:** Code, mobile, address, PAN/VAT, opening balance, credit limit/terms, running ledger, statement, returns, notes.
- **Sales & Purchasing:** Quotation → Order → Delivery/GRN → Invoice → Payment (single/split/partial/credit) → Return/Exchange/Credit Note. Never delete completed financial records; use reversal/cancellation.
- **Inventory & Cash:** Append-only stock movements, adjustments (with reason & approval), transfers, counts, valuation. Cash register: opening, sales, collections, refunds, expenses, expected vs actual closing, difference.
- **Cross-Industry Approval Thresholds (configurable):** High discounts, invoice cancellations, stock adjustments, credit overrides, POs, supplier returns, refunds, price changes.

### 1.3 Standard Page Specification Contract
Every page across all industries must specify:
1. **Identity:** Industry, module, page name, purpose, allowed roles, route.
2. **Layout:** Header, breadcrumb, primary action, KPI cards, filters, search, table/card/specialized view, modals, responsive behavior.
3. **Fields:** Label, type, required, default, validation, help text, conditional visibility.
4. **Columns & Actions:** Sortable/filterable columns; explicit server-backed button actions.
5. **Detail View, Business Rules, Notifications, Permissions, Acceptance Tests.**

---

## 2. The 14 Industry Specifications

### 01. Restaurant & Cafe (`restaurant`) — *Existing Core Preserved*
- **Operation Model:** Walk-in, reservation, dine-in, takeaway, phone/online, QR ordering, delivery → order → KOT by station → serve → settle.
- **Core Pages:** Restaurant Dashboard, Floor Designer & Tables (Available/Occupied/Reserved/Cleaning), Restaurant POS, Menu & Modifiers, Kitchen Display (KDS), KOT Manager, QR Ordering, Reservations (planned Phase 5), Delivery (planned Phase 5), Ingredient Inventory & Recipes (versioned BOM), Food Wastage, Purchasing, Reports.
- **Key Rules:**
  - Cannot free a table with an active order unless closed/transferred.
  - Item-level modifiers/instructions do not alter the default recipe.
  - KOT is operational, separate from the financial invoice.
  - Ingredient deduction happens once per finalized order (no double-deduction on edit/re-fire).
- **Reports:** Sales by order type/table/waiter/item/category, prep time, delayed/cancelled items, ingredient usage, recipe cost, wastage, margin, cashier close.

### 02. General Store (`general_store`)
- **Operation Model:** Bulk purchase of daily essentials → shelf/warehouse storage → fast walk-in barcode billing & purchase-price control.
- **Core Pages:** Retail Dashboard, Quick POS, Product Catalogue, Purchase Price History, Reorder Management, Inventory & Adjustments, Purchasing & GRN, Suppliers, Customers, Sales Register, Returns, Expenses, Cash Register, Reports.
- **Key Rules:**
  - Preserve historical purchase prices (never overwrite on new GRN).
  - Suggested reorder qty = desired level − (current stock + pending POs).
  - Damaged returned items never auto-restock into sellable inventory.
- **Reports:** Daily/product/category sales, purchase price changes, margins, valuation, low/slow/fast-moving stock, cashier performance.

### 03. Grocery & Supermarket (`grocery`)
- **Operation Model:** High-SKU, multi-counter fast checkout with multi-unit conversions, weighed goods, batch/expiry & promos.
- **Core Pages:** Supermarket Dashboard, Fast Checkout POS, Departments, Multi-Unit Products, Weighing Calculator, Batch & Expiry Centre, Checkout Counters & Shifts, Promotions & Loyalty, Goods Receiving, Returns, Reports.
- **Key Rules:**
  - Maintain stock in consistent base unit (e.g. 1 carton = 12 packets = 6,000 g).
  - Manual weight entry (or verified scale barcode); never claim untested universal scale support.
  - Prevent invalid stacked promotions unless explicitly allowed.
- **Reports:** Counter/cashier/department sales, basket analysis, replenishment, expiry, wastage, promo performance, daily close.

### 04. Fashion & Clothing (`fashion`)
- **Operation Model:** Multi-size/colour/style apparel tracked per individual SKU variant, matrix receiving, label printing & frequent exchanges.
- **Core Pages:** Fashion Dashboard, Product Styles & Collections, Size × Colour Variant Matrix, Matrix Purchase Receiving, Barcode Label Printer, Retail POS, Exchanges & Returns, Reports.
- **Key Rules:**
  - Every size × colour combination has its own SKU, barcode, stock, cost & price.
  - Exchanges calculate price difference while preserving both original and exchange transactions.
- **Reports:** Size/colour/design/brand/collection sales, variant stock, ageing, seasonal performance, exchanges, profitability.

### 05. Footwear (`footwear`)
- **Operation Model:** Brand/model shoes with configurable size systems (EU/UK/US/Custom) and size-specific availability.
- **Core Pages:** Footwear Dashboard, Shoe Models & Brands, Size System Config (EU/UK/US), Variant Inventory, Size-Matrix Receiving, POS, Size/Colour/Model Exchanges, Reports.
- **Key Rules:** Never conflate numerical sizes across EU/UK/US systems. Each combination tracks independent stock.
- **Reports:** Size demand & availability, brand/model/colour sales, ageing, exchange history.

### 06. Electronics & Mobile Shop (`electronics`)
- **Operation Model:** Individual device tracking via IMEI 1/2 & serial number plus bulk accessories, warranty lifecycle & repair jobs.
- **Core Pages:** Electronics Dashboard, Product & Model Catalogue, IMEI/Serial Device Registry, Device Receiving, Electronics POS (device picker), Warranty Tracker, Repair & Service Job Cards, Returns, Reports.
- **Key Rules:**
  - Duplicate IMEI/serial registration blocked; a sold device cannot be sold twice.
  - Accessories use quantity-based stock; tracked devices require exact unit selection at sale.
  - Repair job statuses: Received → Inspection → Diagnosis → Waiting Approval → Waiting Parts → Repairing → QC → Ready → Delivered / Cancelled.
- **Reports:** Brand/model sales, IMEI/serial history, warranty expiry, repair income/cost, technician performance, profitability.

### 07. Wholesale & Distribution (`wholesale`)
- **Operation Model:** Bulk purchasing & B2B selling to retailers/dealers/distributors with tiered price lists, credit limits, sales orders, partial deliveries & collections.
- **Core Pages:** Wholesale Dashboard, Customer Groups, Tiered Price Lists, Credit Management, Sales Orders, Delivery Notes/Dispatch, Invoices & Credit Sales, Customer Ledger, Collection Manager, Warehouses, Reports.
- **Key Rules:**
  - Check available credit (`credit_limit − outstanding`) on every credit sale; override requires approval & audit log.
  - One sales order supports multiple partial deliveries.
  - Customer balance always reconciles with chronological ledger entries.
- **Reports:** Customer/distributor/salesperson sales, credit utilization, overdue aging, collections, warehouse/delivery performance, ledger statements.

### 08. Hardware & Building Materials (`hardware`)
- **Operation Model:** Measurement-based sales (`L × W` area, `L × W × H` volume), multi-unit packaging conversions, bulk site deliveries & credit.
- **Core Pages:** Hardware Dashboard, Materials Catalogue, Unit Conversions, Measurement Calculator POS, Warehouses & Racks, Bulk Orders & Site Delivery, Customer Credit, Reports.
- **Key Rules:**
  - Invoice lines preserve exact measurement inputs used (`length`, `width`, `height`, unit, calculated qty).
  - Avoid silent rounding across unit conversions.
- **Reports:** Material/unit/measurement sales, warehouse valuation, purchase price trends, deliveries, contractor credit.

### 09. Cosmetics & Beauty (`cosmetics`)
- **Operation Model:** Branded beauty retail with shade/volume/fragrance variants, optional batch/expiry tracking & customer loyalty.
- **Core Pages:** Cosmetics Dashboard, Products & Brands, Shade Variants, Batch & Expiry Centre, Barcode POS, Customer Loyalty Points, Returns, Reports.
- **Key Rules:** Each shade has independent stock/barcode; batch/expiry rules are configurable per product (do not assume uniform shelf life).
- **Reports:** Brand/shade/product sales, batch stock, expiry, loyalty performance, margins, slow-moving items.

### 10. Furniture (`furniture`)
- **Operation Model:** Showroom display vs warehouse stock, quotations → custom orders, production stages, advance payments & delivery/installation.
- **Core Pages:** Furniture Dashboard, Catalogue, Showroom vs Warehouse Stock, Quotations, Custom Orders, Production Stage Tracker, Advance Payments, Delivery Schedule, Reports.
- **Key Rules:**
  - Showroom display stock and saleable warehouse stock must be distinguishable.
  - Confirmed quotation converts to sales order without re-entry.
  - Advance payment is not treated as a completed sale until invoiced per accounting rules.
- **Reports:** Showroom vs custom sales, pending/delayed production, material usage, advances, outstanding balances, profitability.

### 11. Home Appliances (`appliances`)
- **Operation Model:** Serial-tracked appliances with delivery, installation scheduling, warranty claims & after-sales service jobs.
- **Core Pages:** Appliances Dashboard, Catalogue & Specs, Serial Registry, POS, Warranty Management, Installation Scheduler, Service Jobs, Delivery Tracker, Reports.
- **Key Rules:** Link warranty and service jobs directly to the individual serial number and customer invoice.
- **Reports:** Model/brand sales, serial history, warranty expiry, installations, service income, technician & delivery performance.

### 12. Service-Based Business (`services`)
- **Operation Model:** Non-stock time/expertise/contract selling with appointments, scheduling, service job orders & recurring billing.
- **Core Pages:** Service Dashboard, Service Catalogue (fixed/hourly/daily/custom/contract), Booking Calendar (day/week/month/staff), Appointments, Service Job Orders, Contracts & Recurring Billing, Invoices & Receivables, Reports.
- **Key Rules:** Do not force physical stock tracking. Prevent double-booking of assigned employees/resources.
- **Reports:** Bookings, cancellations, service revenue, employee utilization, pending jobs, contracts, client balances.

### 13. Pharmacy & Medical Store (`pharmacy`) — *Regulated Category*
- **Operation Model:** Medicine retail requiring strict batch traceability, manufacturer/supplier links, FEFO expiry control, quarantined/damaged/expired write-offs & restricted prescription records.
- **Core Pages:** Pharmacy Dashboard (expiry-first KPIs), Medicine Master (generic, brand, strength, dosage, pack), Batch Registry, Batch-aware Goods Receiving, Dedicated Expiry Centre (All / Expiring 7-30-60-90d / Expired / Quarantined / Supplier Return / Written Off), Pharmacy POS (FEFO batch suggestion), Customer/Supplier Returns, Prescription Records (access-restricted), Audit Trail, Reports.
- **Key Rules:**
  - Never merge different batches during receiving.
  - Expired & quarantined batches are **blocked** from normal sale by default.
  - Returned medicines never auto-restock into sellable inventory.
  - Never delete expired batches; preserve full batch audit trail.
  - Do **not** diagnose, prescribe, infer clinical interchangeability, or claim unverified legal compliance.
- **Reports:** Medicine/batch/expiry/expired/damaged stock, generic & brand sales, supplier & customer returns, profitability, batch movement history.

### 14. Other Retail Business (`other_retail`)
- **Operation Model:** Flexible retail (bookshops, toys, gifts, sports, stationery) using custom attributes on top of shared catalog/POS/inventory.
- **Core Pages:** Retail Dashboard, Flexible Product Catalogue & Custom Attributes, Categories/Units/Variants, Retail POS, Inventory, Purchasing, Customers, Sales, Reports.
- **Key Rules:** Custom attributes (e.g., ISBN, Author, Age Group, Sport Type) are tenant-defined, never hardcoded globally.

---

## 3. Core Acceptance Test Scenarios (Cross-Industry)
1. **Tenant & Branch Isolation:** A user from Tenant A / Branch 1 cannot access Tenant B or Branch 2 records via API or WebSocket.
2. **Idempotency & Concurrency:** Double-clicking checkout or retrying a request produces exactly one invoice and deducts stock once.
3. **Price & Tax Authority:** Server ignores client-supplied prices; `exclusive` produces `VAT = 0`, `inclusive` extracts VAT and shows `%`.
4. **Immutability & Audit:** Finalized invoices, stock movements, and ledgers cannot be deleted; corrections create reversal/credit-note records.
5. **Category Lock & Plan Modules:** Category cannot change after onboarding; sidebar/API only expose plan-entitled modules.
