# Smart Expense Tracker

A production-minded, full-stack expense tracker: **React + Vite + Tailwind PWA**, **Node/Express + TypeScript API**, **PostgreSQL via Prisma**, a background **worker** (cron), Docker Compose, tests and CI.

Everything in the original project brief is implemented (see the checklist below); a set of extra features and hardening was added on top.

```
smart-expense-tracker/
├─ apps/
│  ├─ api/            Express + Prisma + Zod, cron worker, Jest tests
│  │  ├─ prisma/      schema.prisma, seed.ts
│  │  └─ src/         server.ts, index.ts, worker.ts, categorize.ts, routes/, services/, lib/, middleware/
│  └─ web/            React 18 + Vite + Tailwind + Recharts PWA, Vitest tests
│     └─ public/      manifest.webmanifest, sw.js, icons
├─ packages/ui/       shared UI kit (Button, Field, Card, Gauge, Modal, Icon…)
├─ docker-compose.yml db + api + worker + web
└─ .github/workflows/ci.yml
```

## Quick start

### Option A: Docker (everything)
```bash
cp .env.example .env            # set JWT_SECRET to a long random string
docker compose up --build
# web  -> http://localhost:5173
# api  -> http://localhost:3001/health
```
Optional demo data (account `demo@example.com` / `Demo@1234`):
```bash
docker compose exec api npx tsx prisma/seed.ts   # or run `npm run db:seed` locally
```

### Option B: local dev
```bash
docker compose up db -d                       # just PostgreSQL
npm install                                   # installs all workspaces + generates Prisma client
cp apps/api/.env.example apps/api/.env
npm run db:migrate -w apps/api                # creates the schema (+ migration files)
npm run db:seed                               # optional demo data
npm run dev:api                               # http://localhost:3001  (worker runs in-process in dev)
npm run dev:web                               # http://localhost:5173
```
The web app reads `VITE_API` (default `http://localhost:3001`).

### Tests
```bash
npm test -w apps/api      # unit + API-surface tests (no DB needed)
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/expenses_test \
  npx prisma db push -w apps/api && TEST_DATABASE_URL=... npm test -w apps/api   # + full end-to-end suite
npm test -w apps/web      # Vitest + Testing Library
```

## Spec checklist

| Requirement from the brief | Where |
|---|---|
| Auth: register/login, bcrypt, JWT (7d), Zod validation | `routes/auth.ts`, `middleware/auth.ts` |
| Models: User, Account, Category, Transaction, Budget, RecurringRule | `prisma/schema.prisma` |
| Transactions CRUD, pagination, filters, multi-currency (`amountBase`) | `routes/transactions.ts`, `lib/currency.ts` |
| Auto-categorisation (keyword rules, `suggestCategory`) | `src/categorize.ts` |
| Budgets (monthly/weekly, per-category or overall) + burn gauges | `routes/budgets.ts`, `services/budgets.ts`, `/reports/budget-burn` |
| Alert when a budget passes 80% (cron + notification) | `services/alerts.ts`, `worker.ts`, bell in the UI |
| Recurring rules (cron-like patterns), worker posts them | `lib/recurrence.ts`, `services/recurring.ts`, `worker.ts` |
| CSV import with mapping | `routes/import.ts` (`/csv/preview`, `/csv`), `pages/Import.jsx` flow |
| Receipt OCR (stub) | `POST /import/ocr`, pluggable provider in `lib/receipt.ts` |
| Reports: summary, cash-flow line, category pie, budget burn | `routes/reports.ts`, `components/Charts.jsx` |
| Dashboard: KPIs, add-transaction form, recent transactions | `pages/Dashboard.jsx` |
| PWA: manifest, service worker, add to home screen, offline | `public/manifest.webmanifest`, `public/sw.js`, `lib/offlineQueue.js` |
| Docker Compose (db, api, web) | `docker-compose.yml` (+ `worker`) |
| Tests (Jest + Supertest, frontend tests), CI | `apps/api/tests`, `apps/web/src/test`, `.github/workflows/ci.yml` |
| Security: Helmet, CORS whitelist, rate limiting, hashed passwords, input validation | `server.ts`, `config.ts` |

## Added on top of the brief

- **Learns from you**: a per-user Naive Bayes model trained on your own categorised history is the fallback when no keyword rule matches (confidence-gated, so it abstains when unsure). The add form shows a live "Looks like Food" suggestion while you type.
- **Idempotent imports**: every CSV row and every recurring posting has a fingerprint, so re-importing a bank file or re-running the worker never duplicates data. Bank-style files work (debit/credit columns, Dr/Cr suffixes, `(250.00)`, `1,23,456.78`, European decimals, many date formats).
- **Smart CSV sign handling**: all-positive files are treated as expenses (and you're told), otherwise sign/type columns decide.
- **Offline-first writes**: transactions added offline are queued locally and synced on reconnect; the service worker also serves cached reads. Caches are cleared on logout.
- **Insights engine**: month-end forecast, category movers vs. the same point last month, savings rate, budget risk and **subscription detection** (`/reports/insights`).
- **Budget "pace" hero** on the dashboard: how much is left to spend and whether your spend is ahead of the calendar.
- **Real-time budget alerts** right after you add an expense (not only the daily job), deduplicated per budget/window/level, with an email stub (`sendEmailStub`) ready for SES/SendGrid.
- **Recurring back-fill**: if the worker was down, missed occurrences are posted with their original dates. Cron parser is built in (no dependency), plus friendly `daily`, `weekly:N`, `monthly:N`, `yearly:MM-DD`.
- **Accounts** with balances and net position, notifications centre, CSV export (formula-injection safe), change password, base-currency switch that re-expresses history, live FX (`FX_PROVIDER=live`, cached, with static fallback).
- **Ops**: `/health` and `/health/ready`, request IDs, graceful shutdown, separate worker container, env validation (refuses weak `JWT_SECRET` in production), consistent JSON error shape.

## Design decisions (worth knowing)

1. **Signed amounts.** The brief's schema stored positive amounts but the reports treated negative values as spend. To make that coherent, expenses are stored **negative** and income **positive**. The API still accepts a positive `amount` plus `type: "EXPENSE" | "INCOME"` (default: the category's type, else expense). Recurring rules store a positive `amount` and a `type`.
2. **Dates are UTC.** Date-only values are stored at 12:00 UTC so they never slide a calendar day. Monthly budgets and reports use UTC calendar months; add a per-user timezone if you need local boundaries.
3. **Monthly budgets = calendar month**; weekly budgets are 7-day windows anchored on `startOn`.
4. **Schema sync.** Docker starts with `prisma db push` if no `prisma/migrations` folder exists. For real deployments run `npm run db:migrate -w apps/api` once, commit the generated migrations, and the container will use `migrate deploy`.
5. **OCR is a stub** returning fixed lines; the parser (items, tax, total, currency, category suggestion) is real. Implement `OcrProvider` (Tesseract, Google Vision, Textract…) in `lib/receipt.ts`.
6. **Single-currency per transaction** with the FX rate stored at booking time (`fxRate`), so historical reports don't move when rates change.

## API reference (all routes except `/auth/*`, `/rates`, `/health*` need `Authorization: Bearer <token>`)

| Method & path | Purpose |
|---|---|
| `POST /auth/register`, `POST /auth/login` | → `{ token, user }` |
| `GET/PATCH /auth/me`, `POST /auth/change-password` | profile, base currency |
| `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/:id` | list filters: `page,size,q,categoryId,accountId,type,from,to,min,max,sort,order` |
| `GET /transactions/export`, `POST /transactions/bulk-delete`, `GET /transactions/suggest-category` | CSV export, bulk delete, live suggestion |
| `GET/POST/PATCH/DELETE /categories` · `/accounts` · `/budgets` · `/recurring` | CRUD |
| `GET /reports/summary?period=week\|month\|year` | KPIs, previous period, forecast, budget pace |
| `GET /reports/cashflow?interval=day\|month&from&to` | zero-filled series for charts |
| `GET /reports/categories`, `/reports/budget-burn`, `/reports/insights`, `/reports/top-merchants` | charts & nudges |
| `POST /import/csv/preview`, `POST /import/csv`, `POST /import/ocr` | multipart uploads |
| `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/:id/read` | alert centre |
| `GET /rates` | supported currencies and rates |

## Configuration (`apps/api/.env`)

`DATABASE_URL`, `JWT_SECRET` (≥ 24 chars, required in production), `JWT_EXPIRES_IN` (7d), `CORS_ORIGINS` (comma list), `FX_PROVIDER` (`static`|`live`), `RUN_WORKER`, `CRON_SCHEDULE` (budget evaluation, default `0 6 * * *`), `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`.

## Roadmap ideas
Refresh tokens / httpOnly cookies, email verification & password reset, per-user timezone, shared household accounts, bank aggregator import (Plaid/Account Aggregator), real OCR provider, Web Push for alerts.
