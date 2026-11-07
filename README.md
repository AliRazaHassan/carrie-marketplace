# Multivendor Marketplace (working name — brand pending client confirmation)

A custom multivendor marketplace: customers buy from many independent shops in one cart and one checkout; each shop
fulfils its own part of the order; the marketplace takes a commission and pays vendors out through a ledger. It includes
a catalog-grounded AI shopping assistant and an AI-assisted vendor recruitment workspace where every outreach message
needs human approval.

Built for Carrie Miller. Current delivery status, verified vs. blocked items, and open decisions are in
[`docs/status.md`](docs/status.md).

## Stack

Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · MySQL 8 + Prisma migrations ·
zod validation · Stripe adapter (sandbox gateway for development) · Vitest · Playwright.

## Quick start (local)

Requirements: Node 20.18+ (22 recommended) and MySQL 8 — either Docker Desktop (`docker compose up -d`) or a local
MySQL install. `npm run db:start` prefers Docker Compose and falls back to local `mysqld`.

```bash
npm install
cp .env.example .env          # then replace the three "replace-with-…" secrets
npm run db:start              # MySQL on localhost:3306 (keep this terminal open if using local mysqld)
npx prisma migrate deploy     # create tables
npm run db:seed               # labeled demo data (fictitious shops, customers, orders)
npm run dev                   # http://localhost:3000
```

Demo accounts (Health + Wellness + Fitness seed — development / staging only):

| Role     | Email                               | Password                                   | Dashboard |
| -------- | ----------------------------------- | ------------------------------------------ | --------- |
| Admin    | `admin@example.com`                 | `AdminPass-2026!` (or `SEED_ADMIN_PASSWORD`) | `/admin` |
| Vendor   | `jordan@peak-form.example.com`      | `DemoPass-2026!`                           | `/vendor` |
| Vendor   | `priya@vital-roots.example.com`     | `DemoPass-2026!`                           | `/vendor` |
| Vendor   | `maya@lotus-breath.example.com`     | `DemoPass-2026!`                           | `/vendor` |
| Vendor   | `sam@restore-lab.example.com`       | `DemoPass-2026!`                           | `/vendor` |
| Customer | `ava@example.com`                   | `DemoPass-2026!`                           | `/account` |
| Customer | `ben@example.com`                   | `DemoPass-2026!`                           | `/account` |
| Customer | `chloe@example.com`                 | `DemoPass-2026!`                           | `/account` |

All demo businesses, people, leads and orders are fictitious and use reserved `example`/`.test` domains.
Niche: **Health + Wellness + Fitness**.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js development server, production build, production server |
| `npm run db:start` | Local MySQL 8 for development (creates `marketplace`, `marketplace_test`, `marketplace_e2e`) |
| `npm run db:migrate` | Create a new migration during development (`prisma migrate dev`) |
| `npm run db:deploy` | Apply migrations (production / CI) |
| `npm run db:seed` | Seed demo data into an **empty** database (`-- --reset` wipes a localhost DB first) |
| `npm run typecheck` / `lint` | TypeScript and ESLint |
| `npm test` | Unit + integration tests (Vitest, against `marketplace_test`) |
| `npm run test:e2e` | Playwright on desktop (1440px) and mobile (375px) + a 320–1440px overflow matrix; run `npm run build` first |
| `npm run jobs:run` | Run background jobs once (release expired stock reservations, deliver queued notifications, prune expired sessions) |
| `npx tsx scripts/smoke.ts [baseUrl]` | HTTP smoke sweep across guest/customer/vendor/admin pages |

Integration tests read `.env.test` (same keys as `.env`, but `DATABASE_URL` must end in `_test`).

## Documentation

- [`docs/status.md`](docs/status.md) — delivery status and handover (start here)
- [`docs/architecture.md`](docs/architecture.md) — modules, data model, money flow, security model
- [`docs/use-cases.md`](docs/use-cases.md) — UC-01…UC-16 and the tests that prove each
- [`docs/qa-report.md`](docs/qa-report.md) — latest test results and how to reproduce them
- [`docs/deployment.md`](docs/deployment.md) — production setup, Stripe go-live checklist, operations
- [`docs/configuration.md`](docs/configuration.md) — every placeholder default that needs a client decision
