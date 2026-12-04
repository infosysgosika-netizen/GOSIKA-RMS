# GOSIKA RMS — API Contract (v1)

All endpoints are served under `/api/v1`. The frontend and backend agents must implement
exactly these paths, envelopes and field names. Any change must be reflected here first.

## Conventions

- Base URL: `VITE_API_URL` (default `/api/v1`, proxied to `http://localhost:8000` in dev).
- Auth: `Authorization: Bearer <sanctum-token>`.
- Active branch: `X-Branch-Id: <id>` header (validated server-side against membership).
- JSON envelope for every response:
  ```json
  { "success": true, "message": "OK", "data": {}, "meta": { "current_page": 1, "last_page": 1, "per_page": 15, "total": 0, "from": null, "to": null } }
  ```
  `meta` only for paginated lists. Validation errors use HTTP 422:
  ```json
  { "success": false, "message": "The given data was invalid.", "errors": { "email": ["The email field is required."] } }
  ```
- Money: decimal strings/numbers in NPR by default, 2 dp. Tax-inclusive pricing flag comes from settings.
- Dates: ISO-8601 (`2026-12-02T10:15:00+05:45`). Filter dates use `YYYY-MM-DD`.
- Pagination params: `page`, `per_page` (default 15, max 100). Sorting: `sort_by`, `sort_dir=asc|desc`.
- List filters: `search`, `status`, `branch_id`, `category_id`, `from`, `to`, plus module-specific.

## Auth

| Method | Path | Body / Notes |
| --- | --- | --- |
| POST | `/auth/login` | `{email, password}` → `{token, user}` |
| POST | `/auth/logout` | Revokes current token |
| GET | `/auth/me` | `AuthUser` |
| POST | `/auth/forgot-password` | `{email}` → generic success message |
| POST | `/auth/reset-password` | `{email, token, password, password_confirmation}`; validates a 60-minute reset/setup token. Completing initial owner setup verifies the email and revokes existing sessions. |

Reset emails link to `/reset-password?token=...&email=...`; the frontend also accepts the legacy `/password/reset/{token}?email=...` URL. Forgot-password responses remain generic whether or not the email exists.

`AuthUser`:
```json
{
  "id": 2, "name": "Aarav Sharma", "email": "owner@spicegarden.test", "phone": "+977...",
  "avatar_url": null, "is_platform_admin": false, "tenant_id": 1,
  "tenant": { "id": 1, "uuid": "...", "name": "Spice Garden", "slug": "spice-garden",
              "logo_url": null, "currency": "NPR", "timezone": "Asia/Kathmandu",
              "status": "active", "plan": { "id": 2, "name": "Business", "slug": "business" } },
  "branches": [{ "id": 1, "name": "Spice Garden · Thamel", "code": "THM", "is_active": true }],
  "roles": ["owner"], "permissions": ["*"],
  "active_branch_id": 1
}
```
Platform admins have `is_platform_admin: true`, `tenant_id: null`, `branches: []`, `roles: ["super_admin"]`.

## Platform portal (`/platform/*`, platform admin only)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/platform/dashboard` | `{summary, revenue_trend[], plan_distribution[], recent_activities[], renewals[]}` |
| GET | `/platform/restaurants` | paginated, filters `search,status,plan_id,sort_by` |
| POST | `/platform/restaurants` | create tenant + owner + trial subscription |
| GET | `/platform/restaurants/{id}` | restaurant + branches + subscription + usage |
| PATCH | `/platform/restaurants/{id}` | update profile/status |
| POST | `/platform/restaurants/{id}/approve` | activate tenant |
| POST | `/platform/restaurants/{id}/suspend` | body `{reason}` |
| POST | `/platform/restaurants/{id}/impersonate` | time-limited support token (audited) |
| GET | `/platform/subscriptions` | paginated, filters `status,plan_id,search` |
| POST | `/platform/subscriptions` | `{tenant_id, plan_id, billing_cycle, starts_at}` |
| POST | `/platform/subscriptions/{id}/renew` | extend period + invoice |
| POST | `/platform/subscriptions/{id}/cancel` | body `{reason?}` |
| POST | `/platform/subscriptions/{id}/change-plan` | `{plan_id, billing_cycle}` |
| GET | `/platform/plans` | all plans + features + subscriber counts |
| POST | `/platform/plans` | create |
| PATCH | `/platform/plans/{id}` | update + sync features |
| DELETE | `/platform/plans/{id}` | soft delete when no active subs |
| GET | `/platform/payments` | paginated + filters `status,method,from,to` |
| POST | `/platform/payments/{id}/verify` | mark verified/paid |
| POST | `/platform/payments/{id}/refund` | body `{amount, reason}` |
| GET | `/platform/analytics` | `{summary, growth[], revenue[], plan_distribution[], top_restaurants[]}` |
| GET | `/platform/support-tickets` | paginated, filters `status,priority,search` |
| POST | `/platform/support-tickets` | create |
| PATCH | `/platform/support-tickets/{id}` | status/priority/assignee |
| POST | `/platform/support-tickets/{id}/replies` | `{body, internal}` |
| GET | `/platform/settings` | key/value config |
| PUT | `/platform/settings` | update sections |
| POST | `/platform/settings/email/test` | `{recipient}`; sends a test message using the SMTP settings saved in platform settings |
| GET | `/platform/audit-logs` | paginated, filters `action,user_id,from,to` |

SMTP settings are saved in the `email` section of `PUT /platform/settings` (`from_name`, `from_email`, `reply_to`, `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, and `encryption`). When a platform override is absent, values are prefilled from Laravel's active `mail` configuration. The password is never returned; responses expose only whether it is configured and whether its source is `platform` or `environment`. Submitting a blank password preserves existing credentials, while `clear_smtp_password: true` removes the platform password and falls back to the environment password if configured.

## Restaurant portal (`/app/*`, tenant scoped)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/dashboard` | `DashboardData` (see `frontend/src/types`) |
| GET/POST | `/branches` | list / create |
| PATCH/DELETE | `/branches/{id}` | update / deactivate |
| GET/POST | `/staff` | list / invite |
| PATCH/DELETE | `/staff/{id}` | update / deactivate |
| GET | `/roles` | roles + permissions |
| POST/PATCH/DELETE | `/roles/{id}` | custom roles (system roles protected) |
| GET | `/permissions` | permission catalog grouped |
| GET/POST | `/categories` | list / create |
| PATCH/DELETE | `/categories/{id}` | update / delete |
| GET/POST | `/products` | list (search, category, availability) / create with variants+modifiers |
| GET/PATCH/DELETE | `/products/{id}` | detail / update / delete |
| GET/POST | `/dining-areas` | list / create |
| GET/POST | `/tables` | list with active orders / create |
| PATCH/DELETE | `/tables/{id}` | update / delete |
| POST | `/tables/{id}/status` | `{status}` |
| GET | `/orders` | paginated, filters `status,type,payment_status,search,from,to,table_id` |
| POST | `/orders` | create with server-side pricing |
| GET | `/orders/{id}` | full order with items, payments, status history |
| POST | `/orders/{id}/status` | `{status, note?}` validated transitions |
| POST | `/orders/{id}/cancel` | `{reason}` |
| POST | `/orders/{id}/transfer` | `{table_id}` |
| POST | `/orders/{id}/split` | `{items:[{item_id, quantity}], payments?}` |
| GET/POST | `/customers` | list / create |
| GET/PATCH | `/customers/{id}` | profile + history |
| GET | `/inventory/ingredients` | list + low stock filter |
| POST | `/inventory/ingredients` | create |
| PATCH | `/inventory/ingredients/{id}` | update |
| GET | `/inventory/units` | units |
| GET/POST | `/inventory/recipes` | list / create recipe (items) |
| PATCH | `/inventory/recipes/{id}` | update / new version |
| GET/POST | `/inventory/suppliers` | list / create |
| PATCH | `/inventory/suppliers/{id}` | update |
| GET/POST | `/inventory/purchase-orders` | list / create |
| POST | `/inventory/purchase-orders/{id}/receive` | receive stock (transactional) |
| GET | `/inventory/movements` | paginated stock ledger |
| GET/POST | `/inventory/adjustments` | stock adjustment |
| GET/POST | `/inventory/wastage` | list / record wastage |
| GET | `/inventory/stock` | balances across locations |
| GET | `/payments` | paginated payments |
| POST | `/payments` | record payment `{order_id, method, amount, reference?}` |
| POST | `/payments/{id}/refund` | `{amount, reason}` |
| GET | `/shifts` | cashier shifts |
| POST | `/shifts` | open shift `{opening_float}` |
| POST | `/shifts/{id}/close` | `{closing_count, notes?}` |
| GET | `/reports/{report}` | report data; `report ∈ sales, orders, products, categories, branches, cashiers, waiters, tax, discounts, payments, inventory, stock-movements, wastage, profit` |
| GET | `/reports/{report}/export` | CSV stream (`text/csv`) |
| GET | `/settings` | restaurant + branch settings |
| PUT | `/settings` | update sections |
| GET | `/billing` | current subscription + invoices |
| POST | `/billing/change-plan` | `{plan_id, billing_cycle}` |
| GET | `/notifications` | paginated; `unread=1` filter |
| POST | `/notifications/{id}/read` | mark read |
| POST | `/notifications/read-all` | mark all read |
| POST | `/notifications/unread-count` | count |

## POS

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/pos/menu` | categories + products for active branch |
| GET | `/pos/tables` | floor status |
| GET | `/pos/held-orders` | held carts |
| POST | `/pos/orders` | create order (server calculates) |
| POST | `/pos/orders/{id}/hold` | hold cart |
| POST | `/pos/orders/{id}/resume` | resume held |
| POST | `/pos/orders/{id}/checkout` | `{payments:[{method,amount,reference?}], discount?, tip?}` |
| POST | `/pos/orders/{id}/split` | split bill |

Checkout response includes `order`, `payment`, `receipt` (number, printable payload).

## Kitchen

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/kitchen/orders` | `status=new,preparing,ready` grouping |
| POST | `/kitchen/orders/{id}/accept` | new → confirmed |
| POST | `/kitchen/orders/{id}/start` | confirmed → preparing |
| POST | `/kitchen/orders/{id}/ready` | preparing → ready |
| POST | `/kitchen/orders/{id}/items/{itemId}/complete` | item-level complete |

## Public QR ordering

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/public/menu/{restaurantSlug}/{branchSlug}` | public menu; optional `table` signed token |
| POST | `/public/orders` | `{restaurant, branch, table_token, items, customer, notes, type}`; optional `customer.email` receives a receipt after completion |
| GET | `/public/orders/{trackingToken}/status` | public order status (no PII) |

QR tokens are HMAC-signed; server validates context and product availability.

## Seed credentials

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@gosika.test` | `Password123!` |
| Owner | `owner@spicegarden.test` | `Password123!` |
| Admin | `manager@spicegarden.test` | `Password123!` |
| Cashier | `cashier@spicegarden.test` | `Password123!` |
| Waiter | `waiter@spicegarden.test` | `Password123!` |
| Kitchen | `kitchen@spicegarden.test` | `Password123!` |

These are local/testing fixtures only; production seeds a platform administrator from `GOSIKA_ADMIN_NAME`, `GOSIKA_ADMIN_EMAIL`, and `GOSIKA_ADMIN_PASSWORD`.

Demo tenant: **Spice Garden** (`spice-garden`), branches `thamel` and `lakeside`.
