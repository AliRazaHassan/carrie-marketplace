# Architecture

## Layout

```
prisma/            schema.prisma, migrations/, seed.ts (labeled demo data, built through the real services)
scripts/           dev-db.ts (embedded PostgreSQL), run-jobs.ts, smoke.ts
src/app/           Next.js App Router: storefront, /account, /vendor, /admin pages and /api route handlers
src/features/      Domain services — all business rules live here, one folder per area
src/lib/           Infrastructure: db, auth/session, http wrapper, payments, email, ai, storage, rate limiting, audit
src/components/    Server UI primitives (ui.tsx) and client components (components/client/*)
tests/unit         Pure logic: money, pricing/commission, refund math, state machines, payment mode, SSRF guards
tests/integration  Services against a real PostgreSQL test database
tests/e2e          Playwright journeys (desktop + mobile) and the responsive overflow matrix
```

Route handlers are thin: they parse input, resolve the signed-in **actor**, and call a feature service through the
`api()` wrapper (`src/lib/http.ts`), which maps `AppError`s and Prisma "not found" to consistent JSON errors and logs
everything else. Pages are server components that read through the same services/queries, so the browser never
decides prices, permissions, commission or stock.

## Roles and access

`GUEST`, `CUSTOMER`, `VENDOR`, `ADMIN`. Every service takes an `Actor` and checks it (`requireAdmin`,
`requireOperatingVendor`, ownership filters on every vendor/customer query). Cross-tenant reads return 404, not 403, so
IDs cannot be probed. Page-level guards redirect guests to `/login` and show 403 for the wrong role.

- Sessions: random token in an HttpOnly, SameSite=Lax cookie (`mp_session`, Secure on HTTPS); only a hash is stored.
- Passwords: bcrypt (cost 12); account lockout after repeated failures.
- CSRF: state-changing requests with a foreign `Origin` are rejected (403). Webhooks and cron opt out and authenticate
  with signatures / bearer secrets instead.
- Rate limits (PostgreSQL buckets): sign-in 30/15 min per IP, registration 10/h per IP, vendor applications 5/h per IP,
  checkout 20/10 min per user, support 10/h, uploads 60/h, cart writes 120/min, AI assistant per-client hourly limit
  (admin setting) plus a per-IP cap for guests, vendor research 30/h per admin.
- Uploads: images only (type sniffed from bytes, size-capped), stored under `UPLOAD_DIR`, served through a route.
- Vendor research fetches only public http(s) URLs; private, loopback and link-local addresses are refused (SSRF guard).

## Vendor lifecycle

`APPLIED → UNDER_REVIEW → APPROVED | REJECTED`, `APPROVED → ACTIVE` on first published product,
`ACTIVE ⇄ SUSPENDED`. Transitions are enforced in `features/vendors/lifecycle.ts`, audited, and notify the vendor.
Suspended vendors' products disappear from the storefront and cannot be bought.

Products: `DRAFT → PENDING_REVIEW → PUBLISHED` (when moderation is on; otherwise publish directly), plus `REJECTED`
and `ARCHIVED`. Inventory is per variant; every change writes an `InventoryMovement` (sale, reservation release,
manual adjustment with note, refund restock).

## Orders and payments

A checkout creates one `Order` with one `VendorOrder` per shop. Prices, sale prices, shipping (flat per vendor with an
optional free-shipping threshold), tax and commission are computed on the server from the database
(`features/checkout/pricing.ts`). Stock is reserved for `reservationMinutes`; a job releases expired reservations.

Payment goes through a provider adapter (`src/lib/payments`):

- **sandbox** — built-in simulated gateway. Its "pay / decline" page triggers an HMAC-signed webhook to the same
  endpoint real providers use. Refused in production unless `ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION=true`.
- **stripe** — Stripe Checkout Sessions; webhooks verified with `stripe.webhooks.constructEvent`.

An order becomes `PAID` **only** inside the webhook handler after signature verification. Webhook events are stored
with a unique `(provider, eventId)` so retries are idempotent; amount and currency are checked against the order.
Order statuses: `PENDING_PAYMENT → PAID → PROCESSING / PARTIALLY_FULFILLED → SHIPPED → DELIVERED`, plus `CANCELLED`,
`REFUNDED` and `PARTIALLY_REFUNDED`; payment status is tracked separately (`PENDING`, `PAID`, `FAILED` — a failed
payment can be retried — `REFUNDED`, `PARTIALLY_REFUNDED`, `CANCELLED`). Each vendor sub-order moves independently
through `AWAITING_PAYMENT → AWAITING_FULFILLMENT → PROCESSING → SHIPPED → DELIVERED` (or `CANCELLED` / refunded); the
allowed transitions are a table in `features/orders/states.ts`, and the parent order's status is derived from its
sub-orders.

## Money

All amounts are integer cents. Commission rate resolution (`features/commissions/engine.ts`): vendor override → override on
the product's exact category → marketplace default (10% placeholder). Category rates are not inherited by
subcategories. The rate and amount are **snapshotted on each order item** at payment time, so
later rule changes never rewrite history.

The vendor ledger (`VendorLedgerEntry`) is append-only with a unique `dedupeKey` per business event:

- `SALE` / `SHIPPING` credits at payment confirmation, available after `payoutHoldDays`;
- `REFUND` debits (with proportional commission reversal) when an admin approves a refund;
- `PAYOUT` debits when an admin records a completed manual transfer.

Payouts are **manual**: vendor requests (≥ minimum, ≤ cleared balance, one open request at a time) → admin approves →
admin pays outside the system and records method + reference. The UI labels these as manually recorded; nothing
transfers money automatically.

## AI

- **Shopping assistant** (`features/ai-concierge`): answers only from catalog search results the server fetched
  (published products from operating vendors), returns real product links, and says so when nothing matches. With
  `AI_PROVIDER=openai` an LLM phrases the answer and can call the catalog tools; with `none` it runs a deterministic
  intent parser over the same tools. Daily and hourly caps are admin settings.
- **Vendor recruitment** (`features/vendor-recruitment`): an admin pastes shop URLs (or adds a lead manually); the server
  fetches the public page, extracts only what is actually on it (name, description, public email, socials, product
  signals) and stores it as evidence. Scoring uses admin-weighted criteria and shows the breakdown. Outreach drafts
  (LLM or template) must be **edited/approved by an admin**; sending by email requires a configured provider and the
  lead's public email; otherwise the admin copies the message and marks it sent manually. There is no bulk send.

## Notifications and jobs

Notifications are rows in `Notification` (queued → sent/failed with error). With `EMAIL_PROVIDER=log` they stay queued
and are written to the log — the admin System page says so. `POST /api/cron/run` (bearer `CRON_SECRET`) or
`npm run jobs:run` releases expired reservations, delivers queued notifications and prunes expired sessions.

## Observability

Structured JSON logs (`src/lib/logger.ts`), an audit log for every admin/vendor-sensitive action (`/admin/audit`), and
`GET /api/health` reporting database, payment mode, email and AI status (503 if the database is unreachable).
