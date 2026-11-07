# Deployment and operations

**Status: not deployed.** No hosting account or credentials were provided, and no paid infrastructure has been created.
This document is the runbook for whoever deploys.

## Recommended shape

One Node.js web service plus **MySQL 8** (Carrie GreenGeeks MySQL or equivalent), on a host with a **persistent disk**
(uploads are stored on local disk): e.g. GreenGeeks Node app, Render web + remote MySQL, Railway, Fly.io or a small VPS.
Serverless hosts (e.g. Vercel) would need an object-storage driver, which is not implemented.

Carrie owns the production MySQL billing. Ask her for host, database name, user, password, and whether “Setup Node App”
is enabled. Wire `DATABASE_URL` on the host she pays for — see [`mysql-handoff.md`](mysql-handoff.md).

## Render staging demo (Blueprint)

`render.yaml` defines a **demo** web service on a free plan with sandbox payments and the labeled demo seed. It does
**not** provision Render Postgres — set `DATABASE_URL` to Carrie’s MySQL when applying the Blueprint. Enter a strong
`SEED_ADMIN_PASSWORD` when prompted. `APP_URL` is optional; the app falls back to Render's `RENDER_EXTERNAL_URL`.

Free-plan limits: the service sleeps after about 15 minutes idle (the first request then takes about a minute), and
uploaded images are lost on each deploy (the demo placeholders are restored automatically). Demo vendor and customer
accounts use the public demo password from the README, so treat this deployment as public test data only.

## Steps

1. Create a MySQL 8 database (utf8mb4). Note its connection string (`mysql://user:pass@host:3306/dbname`).
2. Set environment variables from `.env.example`:
   - `DATABASE_URL`, `APP_URL` (the public **https** URL — cookies become `Secure` automatically)
   - `SESSION_SECRET`, `CRON_SECRET` — 48 random bytes each
   - `UPLOAD_DIR` pointing at the persistent disk
   - Payments: see the Stripe section. Until then the app **refuses** sandbox payments in production and checkout shows
     "temporarily unavailable". For a private staging demo only, set `ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION=true`.
3. Build and migrate:
   ```bash
   npm ci
   npx prisma migrate deploy
   npm run build
   npm start            # honours PORT
   ```
4. Create the first admin. For a staging demo: `SEED_ALLOW_PRODUCTION=1 SEED_ADMIN_PASSWORD=… npm run db:seed`
   (empty database only). For a real launch, do **not** seed demo data — create the admin account directly and remove
   demo accounts.
5. Schedule jobs every 5 minutes:
   `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR_HOST/api/cron/run`
6. Verify: `GET /api/health` must return `{"status":"ok","database":"ok", …}` and show the expected `payments`, `email`
   and `ai` modes. Then run the smoke sweep from a workstation: `npx tsx scripts/smoke.ts https://YOUR_HOST`
   (expects the demo accounts; skip on a real launch).

## Stripe go-live checklist

Live collection must be explicitly authorized by the client. Use **test** keys first.

1. In Stripe (test mode) create a webhook endpoint `https://YOUR_HOST/api/webhooks/payment` for
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
   and `checkout.session.expired`. (Refunds are created through the Stripe API when an admin approves them, so no
   refund webhook is needed.)
2. Set `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_WEBHOOK_SECRET=whsec_…`.
3. Place a test order with card `4242 4242 4242 4242`; confirm the order turns **Paid** only after the webhook arrives,
   and that a declined card (`4000 0000 0000 0002`) leaves the order unpaid. Approve a refund and confirm it in Stripe.
4. Only after written authorization: switch to `sk_live_…` and the live webhook secret. `/api/health` will report
   `paymentsLive: true`.

Payouts to vendors stay **manual** (recorded transfers). Automated payouts (e.g. Stripe Connect) are not implemented.

## Operations

- Logs are JSON lines on stdout; errors include an event name (e.g. `checkout_payment_session_failed`).
- Admin → System shows payment/email/AI mode and the notification queue, and can run jobs on demand.
- Admin → Audit log records every sensitive admin and vendor action.
- Backups: enable your database provider's daily backups and back up the upload disk.
