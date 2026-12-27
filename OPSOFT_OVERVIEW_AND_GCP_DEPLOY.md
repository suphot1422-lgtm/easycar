# OpSoft ERP — Key Features, Live Demo & GCP Deployment Guide

**OpSoft** is a modernized **Accounting, Automotive Dealership & ERP Web Application** migrated from **IBM AS/400 (RPG/DSPF)** to **Next.js 16 + FastAPI + PostgreSQL (`iszdta` schema)**, currently live on Coolify at `https://opensoft.aimar.cloud`.

---

## 1. Key Features Summary

### A. 18 Integrated ERP Modules (285+ Web Pages)
1. **System Setup (`/setup1`)** — Base codes (`SSM110C`), monthly document-number sequences (`SSM111C`), customers & vendors (`SSM120`), product/vehicle master (`SSM130`), employee/salesman master (`PRM170`).
2. **Purchasing (`/purchasing`)** — Purchase orders, goods inward receipts, supplier invoicing.
3. **Disbursement (`/disbursement`)** — Payment vouchers, cheque issuance, AP settlement.
4. **Accounts Payable (`/ap`)** — Vendor balances, aging, AP inquiries (`APQ110`).
5. **Purchase Analysis (`/purchase-analysis`)** — Purchasing summaries & analytics (`PAQ110`, `PAR110`).
6. **Inventory Control (`/inventory`)** — Stock adjustments (`ICM110C`), workshop/inter-branch transfers (`ICM210C`–`ICM270C`), stock cards, aging, reconciliation (`ICR110C`–`ICR270C`), month-end closing (`ICP120C`).
7. **Car Sales (`/car-sales`)** — Car booking orders (`CRM210C`), advance/other receipts (`CRM220C`, `CRM280C`), sales approval/override (`CRM230C`, `CRM290C`), accessories (`CRM250C`, `CRM260C`), fuel coupons (`CRM200C`).
8. **General Sales (`/general-sales`)** — Customer orders, billing, invoicing (`ARM110`–`ARM250`).
9. **Receipts & Cheques (`/receipts`)** — Collections, cheque tracking, receipt printing (`ARM200`–`ARM240`, `ARR210`, `ARR230`).
10. **Vehicle Registration (`/registration`)** — Registration tracking (`RGM110`, `RGM210`).
11. **Red Plates (`/red-plates`)** — Temporary red-plate issuance, deposits, returns (`RPM110`, `RPM210`).
12. **Accounts Receivable (`/ar`)** — Customer ledger, balances, AR inquiries (`ARQ110`).
13. **Sales Analysis (`/sales-analysis`)** — Sales performance & reporting (`SAQ110`, `SAR110`).
14. **General Ledger (`/gl`)** — Chart of accounts, journal vouchers (`GLM110`, `GLM130`, `GLQ110`), year/month-end carry-forward (`GLP110C`).
15. **Finance (`/finance`)** — Cash/bank management & financial statements (`FNM110`–`FNM150`, `FNR310`–`FNR390`, `FNQ310`).
16. **Fixed Assets (`/assets`)** — Asset register, depreciation, asset reports (`GLM190C`–`GLM340C`, `GLP610C`).
17. **Tax Accounting (`/tax`)** — Input/output VAT, withholding tax, tax reports (`APM300C`–`APM330C`, `ARM310C`–`ARM410C`).
18. **Security (`/security`)** — User roles & program-level permissions (`AUT010`–`AUT060`).

### B. Core Architecture & UX Capabilities
- **Authentic AS/400 Logic**: Multi-screen DSPF flows (tabbed master-data modals, master-detail workflows, F2/F4 lookup modals) and strict **per-month document numbering** via `iszdta."BIKNB1"` (`N01NB1`–`N12NB1`).
- **Thai-Language UI & Print Forms**: Inline validation banners with field-level red highlights, PRTF-style print previews, and accordion sidebar navigation.
- **Database Schema**: All business data resides in PostgreSQL schema **`iszdta`** (migrated from AS/400 `ISZDTA1`). On startup, `backend/app/main.py` ensures `iszdta` exists, syncs missing columns, seeds missing base tables, and runs PO balance self-healing.

---

## 2. Live Use Case & Demo (Coolify Verification)

**Use Case: Car Booking Order (`CRM210C`)** — proves HTTPS routing, Next.js UI, FastAPI logic, and PostgreSQL `iszdta` persistence end-to-end.

1. **Open UI**: `https://opensoft.aimar.cloud/car-sales/crm210c` (`HTTP 200`, lists 13 live orders).
2. **Monthly Sequence**: Click **เพิ่มรายการใหม่** -> calls `GET /api/v1/car/orders/next-no`, returning `BIKNB1` sequence for month `12` (`next_order_no: 120001`).
3. **Master Lookups**: Open Customer/Product/Salesman search modals (queries live `iszdta` tables, e.g., `1,106` products in `SSM130`).
4. **Validation, Save, Print & Cancel**: Submit with missing required field -> inline red banner + input highlight; fill & save -> persists across reload; preview print form; cancel -> reverses status cleanly.

**Quick Smoke Test (PowerShell)**:
```powershell
(Invoke-WebRequest "https://opensoft.aimar.cloud/car-sales/crm210c" -UseBasicParsing).StatusCode
(Invoke-RestMethod "https://opensoft.aimar.cloud/api/v1/ssm130/products?limit=1").total
Invoke-RestMethod "https://opensoft.aimar.cloud/api/v1/car/orders/next-no"
```

---

## 3. GCP Cloud Deployment Guide

### Tech Stack & Container Specs
| Component | Runtime / Build | Port | Key Notes |
|---|---|---|---|
| **Backend** (`./backend`) | Python `3.12-slim`, Poetry `2.4.1`, Uvicorn | `8000` | Runs `uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips *` |
| **Frontend** (`./frontend`) | Node `20-alpine`, Next.js `16.2.6` (`output: "standalone"`) | `3000` | Build needs `NODE_OPTIONS="--max-old-space-size=4096"` & build-arg `NEXT_PUBLIC_API_URL` |
| **Database** | PostgreSQL (with `iszdta` schema) | `5432` | Must restore/migrate `iszdta` tables (`pg_dump` / `pg_restore`) |

### Required Environment Variables
**Backend (`opensoft-backend`)**:
- `DATABASE_URL`: `postgresql+psycopg2://<USER>:<PASSWORD>@<DB_HOST>:5432/<DB_NAME>`
- `APP_NAME`: `OpSoft Backend API`
- `DEBUG`: `false`
- `CORS_ORIGINS`: `["https://<YOUR_GCP_DOMAIN>"]` (JSON array string)

**Frontend (`opensoft-frontend`)**:
- `NEXT_PUBLIC_API_URL`: `https://<YOUR_GCP_DOMAIN>` *(Must be passed as Docker `--build-arg NEXT_PUBLIC_API_URL=...` AND runtime env, because Next.js bakes `NEXT_PUBLIC_*` at build time and uses it in `next.config.ts` `/api/:path*` rewrites).*
- `NODE_ENV`: `production`

### Option A: Recommended GCP Architecture (Cloud Run + Cloud SQL)
1. **Cloud SQL (PostgreSQL 15/16)**:
   - Create instance + database `opsoft_db` + user `opsoft`.
   - Export from existing DB & import into Cloud SQL:
     ```bash
     pg_dump -h <OLD_HOST> -U opsoft -d opsoft_db -Fc -f opsoft_db.dump
     gcloud sql import sql <INSTANCE_NAME> gs://<BUCKET>/opsoft_db.sql --database=opsoft_db
     ```
2. **Artifact Registry & Build Images**:
   ```bash
   gcloud artifacts repositories create opsoft --repository-format=docker --location=asia-southeast1
   # Backend
   gcloud builds submit ./backend --tag asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/backend:latest
   # Frontend (pass build-arg for NEXT_PUBLIC_API_URL!)
   docker build --build-arg NEXT_PUBLIC_API_URL=https://<YOUR_DOMAIN> -t asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/frontend:latest ./frontend
   docker push asia-southeast1-docker.pkg.dev/<PROJECT_ID>/opsoft/frontend:latest
   ```
3. **Deploy to Cloud Run**:
   - **Backend**: Port `8000`, attach Cloud SQL connection (`--add-cloudsql-instances`), set `DATABASE_URL` (via Unix socket `/cloudsql/<CONNECTION_NAME>` or Private IP) and `CORS_ORIGINS`, min-instances `1` (avoids cold-start schema check delay).
   - **Frontend**: Port `3000`, memory `1Gi`–`2Gi`, set `NEXT_PUBLIC_API_URL=https://<YOUR_DOMAIN>`.
4. **Routing (HTTPS Load Balancer)**:
   - Route `/api/*` -> `opensoft-backend` Cloud Run service (same pattern as `docker-compose.coolify.yml`).
   - Route `/*` -> `opensoft-frontend` Cloud Run service.
   - *(If no Load Balancer path-routing is used, set `NEXT_PUBLIC_API_URL` to the backend's direct `https://...run.app` URL so `next.config.ts` rewrites `/api/*` to the backend, and add the frontend URL to `CORS_ORIGINS`.)*

### Option B: Fast Lift-and-Shift on GCP Compute Engine (VM + Docker Compose)
1. Provision an `e2-standard-2` (or `e2-medium` with 4GB+ swap for Next.js build) Ubuntu VM in `asia-southeast1` with ports `80`/`443` open.
2. Install Docker + Docker Compose, clone the repo, and restore PostgreSQL (`opsoft_db` with `iszdta` schema).
3. Update `docker-compose.coolify.yml` (or a new `docker-compose.gcp.yml`) replacing `opensoft.aimar.cloud` with your GCP domain and setting `DATABASE_URL` + `CORS_ORIGINS`, with Caddy/Nginx/Traefik handling HTTPS.
4. Run `docker compose up -d --build` and verify `/health` and `/api/v1/ssm130/products?limit=1`.
