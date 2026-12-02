# GOSIKA RMS — Restaurant Management SaaS Platform

**Owned & developed by GOSIKA INFOSYS PVT. LTD.**

GOSIKA RMS is a multi-tenant, commercial-grade Restaurant Management SaaS platform built with **Laravel 12** (PHP 8.2+) and **React 19 + TypeScript + Vite + Tailwind CSS**.

---

## Monorepo Structure

```text
.
├── backend/        # Laravel 12 REST API (v1), RBAC, multi-tenancy, queues, Reverb broadcasting
├── frontend/       # React + TypeScript + Vite SPA (Super Admin, Restaurant Portal, POS, KDS, QR Menu)
├── docs/           # API Contract, Database Schema, Deployment Guide, Progress Tracker
├── scripts/        # Monorepo build/sync tooling
└── package.json    # Unified monorepo scripts (serves full app + API at http://localhost:8000)
```

---

## Quick Start (Unified Monorepo at `:8000`)

1. **Backend environment & database**
   ```bash
   cd backend
   cp .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   php artisan storage:link
   ```
   > MySQL 8+ is recommended for production (`DB_CONNECTION=mysql` in `.env`). SQLite is preconfigured in `.env.example` for instant local setup.

2. **Build frontend & sync into Laravel (`http://localhost:8000`)**
   ```bash
   npm run build
   php backend/artisan serve --host=127.0.0.1 --port=8000
   ```
   Or run the combined command:
   ```bash
   npm run serve
   ```
   Open **http://localhost:8000** in your browser. Both the React SPA (`/login`, `/platform/*`, `/app/*`, `/pos`, `/kitchen`, `/menu/*`, `/track/*`) and the versioned REST API (`/api/v1/*`) are served from port `8000`.

3. **Separate Dev Mode (Optional HMR)**
   ```bash
   npm run dev:backend   # http://localhost:8000
   npm run dev:frontend  # http://localhost:5173 (proxies /api and /storage to :8000)
   ```

---

## Demo Accounts

All seeded demo accounts use password **`Password123!`**:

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
