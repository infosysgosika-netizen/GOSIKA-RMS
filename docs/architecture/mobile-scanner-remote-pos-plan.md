# GOSIKA — Mobile Barcode Scanner, QR Scanner & Remote POS Checkout System

**Date:** 2026-12-20  
**Branch:** `feat/multi-industry-platform`  
**Status:** Architecture Audit & Implementation Plan

---

## 1. Existing POS & Real-Time Architecture Audit

| Capability | Existing Status in Repo | Reuse / Extend |
|---|---|---|
| **Laravel Reverb WebSockets** | **Installed** (`laravel/reverb: ^1.14`, [config/broadcasting.php](file:///d:/GRM%20-%20Open%20code/config/broadcasting.php), [routes/channels.php](file:///d:/GRM%20-%20Open%20code/routes/channels.php)) | Extend with private channel `pos-session.{tenantId}.{branchId}.{sessionId}` |
| **Barcode Lookup API** | **Existing** (`GET /api/v1/catalog/barcode-lookup` in [CatalogExtensionsController.php](file:///d:/GRM%20-%20Open%20code/app/Http/Controllers/Api/V1/Catalog/CatalogExtensionsController.php)) | Reuse inside mobile scan endpoint; add SKU/QR lookup & industry hooks (variant/batch/serial) |
| **QR Code Generation** | **Installed** (`qrcode: ^1.5.4` in `package.json`, used in `thermal-print.ts`) | Reuse for pairing QR codes & product QR codes |
| **Barcode Generation** | **Missing** | Add lightweight client generator (e.g., `jsbarcode` for Code 128, EAN-13, EAN-8, UPC-A) |
| **Camera Scanner Library** | **Missing** | Add `@zxing/browser` (cross-browser Android/iOS fallback — do not rely solely on native `BarcodeDetector`) |
| **Shared Sales Checkout** | **Existing** (`POST /api/v1/sales/checkout` via `SalesCheckoutService`) | Reuse identically for mobile checkout (authoritative price, tax, stock, idempotency) |
| **Retail POS Frontend** | **Existing** ([RetailPosPage.tsx](file:///d:/GRM%20-%20Open%20code/resources/js/modules/retail/pages/RetailPosPage.tsx)) | Extend with server-backed POS session cart + "Connect Mobile Scanner" pairing modal |
| **Receipt Thermal Print** | **Existing** (`resources/js/lib/thermal-print.ts`, 58mm/80mm + SVG QR) | Reuse for mobile browser print, share & desktop print-job trigger |
| **POS Pairing & Cart Sync Tables** | **Missing** | Add minimal new tables (`pos_sessions`, `pos_mobile_pairings`, `pos_session_cart_items`, `pos_scan_events`, `pos_print_jobs`) |

---

## 2. Security & Sync Architecture

1. **Authoritative Server Cart:** Both Desktop POS and Mobile Scanner mutate one server-side cart tied to `pos_sessions.id` (with optimistic `cart_version` counter).
2. **Short-Lived Pairing:**
   - Desktop calls `POST /api/v1/pos/mobile-scanner/pairing` → creates a random single-use pairing token (stored SHA-256 hashed) + 6-digit numeric code expiring in 5 minutes.
   - Pairing QR encodes only the pairing URL/code — **never** Sanctum tokens or passwords.
   - Mobile employee must be authenticated via Sanctum and belong to the same `tenant_id` & `branch_id` with `orders.create`.
3. **Real-Time Events (Laravel Reverb + Graceful Polling Fallback):**
   - Private channel: `tenant.{tenantId}.branch.{branchId}.pos.{sessionId}`
   - Events: `mobile_scanner.paired`, `mobile_scanner.disconnected`, `pos.cart_updated`, `pos.checkout_completed`, `pos.print_requested`, `pos.session_closed`.
   - If `BROADCAST_CONNECTION=null` in local dev, clients gracefully poll `GET /api/v1/pos/mobile-scanner/cart` every 2s while paired, ensuring full functionality even without a running Reverb daemon.
4. **Duplicate Scan & Double-Checkout Protection:**
   - Client debounce window (configurable, default 1.5s) + unique `scan_event_uuid` stored in `pos_scan_events` (unique index) for server idempotency.
   - Checkout passes `idempotency_key` directly into `SalesCheckoutService` so repeated taps produce exactly one invoice.
5. **Never Trust Mobile Prices:** Server resolves product, variant, unit price, tax mode (`exclusive` = zero VAT; `inclusive` = VAT `%`), and stock balance on every scan & checkout.

---

## 3. Minimal Database Schema Additions

- `pos_sessions`: `id`, `tenant_id`, `branch_id`, `counter_name`, `cashier_id`, `status`, `cart_version`, `customer_id`, `tax_mode`, `discount_amount`, `opened_at`, `closed_at`, `expires_at`
- `pos_session_cart_items`: `id`, `pos_session_id`, `product_id`, `product_variant_id`, `quantity`, `unit_price`, `line_discount`, `metadata` (JSON for batch/serial/measurement), `added_by`, timestamps
- `pos_mobile_pairings`: `id`, `tenant_id`, `branch_id`, `pos_session_id`, `user_id`, `device_name`, `device_type`, `pairing_code`, `pairing_token_hash`, `status`, `expires_at`, `paired_at`, `last_active_at`, `disconnected_at`, timestamps
- `pos_scan_events`: `id`, `tenant_id`, `branch_id`, `pos_session_id`, `pairing_id`, `scan_event_uuid` (unique), `scanned_value`, `scan_type`, `product_id`, `product_variant_id`, `status`, `error_message`, `processed_at`, `created_at`
- `pos_print_jobs`: `id`, `tenant_id`, `branch_id`, `pos_session_id`, `sales_document_id`, `requested_by`, `print_type`, `status`, `error_message`, `created_at`, `completed_at`

---

## 4. API Endpoints (Under `/api/v1/pos/mobile-scanner`)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/sessions` | Open or resume active desktop POS session |
| `POST` | `/pairing` | Generate QR pairing token + 6-digit code |
| `POST` | `/confirm` | Mobile confirms pairing via code or token |
| `GET` | `/session` | Current session, paired devices & status |
| `DELETE` | `/disconnect` | Revoke mobile pairing |
| `POST` | `/scan` | Lookup barcode/QR/SKU, dedupe via `scan_event_uuid`, add/increment cart |
| `GET` | `/cart` | Fetch authoritative cart + `cart_version` |
| `POST` | `/cart/items` | Add item manually |
| `PATCH` | `/cart/items/{id}` | Update qty / discount / metadata |
| `DELETE` | `/cart/items/{id}` | Remove item |
| `POST` | `/cart/clear` | Clear cart |
| `POST` | `/checkout/complete` | Finalize sale via `SalesCheckoutService` (idempotent) |
| `POST` | `/receipts/{id}/print` | Enqueue desktop print job (`pos_print_jobs`) |

---

## 5. Phased Delivery Roadmap

1. **Step 1 — Product Barcode/QR Registration, Generation & Label Printing** (install `jsbarcode`, add "Scan Existing Barcode" + "Generate Barcode/QR" in product forms, printable label sheet for retail/fashion/electronics/pharmacy).
2. **Step 2 — Backend POS Session, Pairing & Cart Sync** (migration, models, `MobileScannerController`, Reverb events, `routes/channels.php` auth, PHPUnit tests for tenant isolation, dedupe, and double-checkout prevention).
3. **Step 3 — Desktop POS Pairing Modal & Live Sync** (wire `RetailPosPage` to `pos_sessions`, "Connect Mobile Scanner" QR + 6-digit code modal, live cart updates, print-job listener).
4. **Step 4 — Dedicated Smartphone Scanner UI (`/pos/scanner`)** (no admin sidebar, rear camera `@zxing/browser`, torch/camera switch, manual entry, recent scans, cart drawer, checkout & receipt share/print).
5. **Step 5 — Settings & Verification** (Settings → POS → Mobile Scanner toggles; automated + live device/browser QA).
