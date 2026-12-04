# GOSIKA RMS — Restaurant Management SaaS Platform

**Owned & developed by GOSIKA INFOSYS PVT. LTD.**

GOSIKA RMS is a multi-tenant, commercial-grade Restaurant Management SaaS platform built as a unified **Laravel 12 + React 19 (TypeScript + Vite + Tailwind CSS)** application.

---

## Project Structure

```text
.
├── app/            # Laravel 12 domain, controllers, middleware, models, RBAC, multi-tenancy
├── config/         # Laravel configuration
├── database/       # Migrations, factories, seeders, SQLite database
├── docs/           # API Contract, Database Schema, Deployment Guide, Progress Tracker
├── public/         # Public assets & committed production Vite build (public/build/)
├── resources/
│   ├── js/         # React + TypeScript SPA (Super Admin, Restaurant Portal, POS, KDS, QR Menu)
│   └── views/      # Blade SPA entry point (spa.blade.php)
├── routes/         # Versioned REST API (/api/v1/*), web SPA fallback, channels
├── scripts/        # Helper scripts
├── tests/          # Laravel PHPUnit feature & unit tests
├── composer.json   # PHP dependencies
├── package.json    # React / Vite / Vitest scripts & dependencies
└── vite.config.ts  # Vite + React build into public/build/ & HMR support
```

---

## Quick Start (`http://127.0.0.1:8000`)

1. **Backend environment & database**
   ```bash
   cp .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   php artisan storage:link
   ```
   > MySQL 8+ is recommended for production (`DB_CONNECTION=mysql` in `.env`). SQLite is preconfigured in `.env.example` for instant local setup.
   > Local/testing environments seed sample restaurant data. In production, `php artisan migrate --seed` creates the platform admin when `GOSIKA_ADMIN_NAME`, `GOSIKA_ADMIN_EMAIL`, and a `GOSIKA_ADMIN_PASSWORD` of at least 8 characters are configured. If these are unset, an interactive `php artisan db:seed --class=PlatformAdminSeeder` prompts for the initial admin name, email, and hidden password twice. Non-interactive seeding safely skips the admin with a warning. Keep the password in the server environment or secret manager, not in source control.

2. **Build React assets & run Laravel on port 8000**
   ```bash
   npm run build
   php artisan serve --host=127.0.0.1 --port=8000
   ```
   The production build in `public/build/` is committed with its manifest so deployments that pull from Git receive the JavaScript and CSS assets referenced by Laravel. Whenever frontend code changes, run `npm run build` and commit the updated `public/build/` directory with those changes.
   Or run the combined command:
   ```bash
   npm run serve
   ```
   Open **http://127.0.0.1:8000** in your browser. Both the React SPA (`/login`, `/platform/*`, `/app/*`, `/pos`, `/kitchen`, `/menu/*`, `/track/*`) and the versioned REST API (`/api/v1/*`) are served from port `8000`.

   Platform administrators can change the global logo from **Platform → Settings → Company**. The uploaded PNG, JPEG, or WebP logo (up to 2 MB) is used across the app and as the browser favicon; the supplied GOSIKA logo is used until a custom one is uploaded.
   Transactional email jobs use the configured Laravel queue. For local development, run `php artisan queue:work --tries=3` in a separate terminal. Configure SMTP under **Platform → Settings → Email**; the saved password is encrypted and never returned to the browser. With `MAIL_MAILER=log`, password-reset messages are recorded in `storage/logs/laravel.log` for local testing.

3. **HMR Dev Mode (Optional)**
   Run in two terminals:
   ```bash
   php artisan serve --host=127.0.0.1 --port=8000
   npm run dev
   ```

---

## Local/Test Demo Accounts

These sample accounts are seeded only in local and testing environments. Production seeding does not create them. All use password **`Password123!`**:

| Role | Email | Portal |
| --- | --- | --- |
| Super Admin | `admin@gosika.test` | `/platform` |
| Restaurant Owner | `owner@spicegarden.test` | `/app`, `/pos`, `/kitchen` |
| Restaurant Admin / Manager | `manager@spicegarden.test` | `/app`, `/pos`, `/kitchen` |
| Cashier | `cashier@spicegarden.test` | `/pos`, `/app/payments/shifts` |
| Waiter | `waiter@spicegarden.test` | `/app/tables`, `/app/orders` |
| Kitchen Staff | `kitchen@spicegarden.test` | `/kitchen` |

Demo tenant: **Spice Garden** (`spice-garden`) with branches **Thamel** (`thamel`) and **Lakeside** (`lakeside`).

---

## Running Automated Tests

- **Frontend (Vitest + Testing Library)**
  ```bash
  npm run test:frontend
  ```
- **Backend (Laravel PHPUnit)**
  ```bash
  npm run test:backend
  ```
