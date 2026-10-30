# Marketplace audit fixes — 30 October 2026

Branch: `fix/marketplace-audit-2026-10-30`.
Base: `d8d058f2605ecf1afc1701c432cbf95e696b8076` (includes the latest dashboard redesign).

## Delivered in this branch

- One clear homepage headline/action, lighter wellness layout, two supporting live catalog tiles, and shared display currency formatting.
- Consistent, clearly labelled SVG demo product illustrations instead of mismatched lifestyle/bedroom photos. These are sample illustrations, not photographs of actual inventory. Real sellers still supply their own photography.
- Product detail uses the same selected display currency as catalog, quick view and bag. Checkout continues charging the store currency. Currency conversion remains an explicitly approximate, fixed-rate display feature.
- Product variant specifications, delivery and return information appear alongside the purchase controls. Existing product/policy text is preserved; draft business policies have not been represented as approved.
- Buy now goes directly toward checkout. Gateway-session failure restores missing cart lines without overwriting subsequent cart edits; retry uses a new checkout key after a confirmed provider error.
- Stripe session expiry cannot outlive stock reservations. Stripe orders reserve at least 35 minutes; retries require 31 minutes remaining.
- Refund settlement freezes the quote, claims a processing lease, persists the provider reference before accounting, and resumes interrupted approvals with the original idempotency key. Pending provider refunds never trigger ledger, order or stock reversals. Reconciliation retrieves their current provider state.
- Unknown refund attempts older than 23 hours require manual provider reconciliation rather than risk another refund after the provider's idempotency retention window. Migration timestamps existing unfinished approvals conservatively. Never create a replacement refund for an unknown outcome without checking the provider.
- Duplicate refund item selections are rejected. Open refund creation is serialized per vendor sub-order.
- S3-compatible durable upload storage with private bucket access through the existing `/uploads/` routes and a dedicated `marketplace-uploads/` object prefix. Existing local storage remains supported.
- Demo reseeding preserves uploaded vendor images and customized brand settings. Product-card load failures use an honest local placeholder.
- Maintenance reconciles unfinished refunds, releases expired stock and delivers queued email. Render demo configuration enables the optional Node maintenance loop; the authenticated cron endpoint remains available.
- CI separates independent unit tests from PostgreSQL integration tests, supports manual workflow dispatch, and retains database and desktop/mobile E2E checks.

## Verification executed in this session

| Check | Actual result |
| --- | --- |
| Unit tests | **53 passed, 0 failed**, 9 files. Includes mocked provider/database interruption, pending refund, idempotency, expiry and S3 boundaries. |
| TypeScript check | Passed |
| ESLint | Passed |
| Production build | Passed |
| Prisma schema validation | Passed |
| PostgreSQL integration tests | **Blocked before execution**: local PostgreSQL could not start under this execution environment's user/socket restrictions; Prisma migration setup failed. No integration PASS claim. |
| Desktop/mobile E2E | Added regression scenarios; runtime execution remains blocked by the isolated database prerequisite. Discovery passed: **60 tests in 10 files**. No E2E PASS claim. |
| Stripe/Resend/S3 live integration | Not executed: provider account configuration is required. Adapter unit tests use mocks. |

New real-PostgreSQL scenarios cover provider-success/database-failure recovery, pending refunds, network-unknown retries, concurrent approvals, and gateway outage/cart recovery. They must pass in CI before merging the financial changes.

## GitHub CI result

PR #1 triggered [run 41029157297](https://github.com/AliRazaHassan/carrie-marketplace/actions/runs/41029157297) for commit `6772e3bf34c064033d3046dd4b626d056e41cb6f`. GitHub returned a failed `verify` job (123974431597) with no steps or log URL. The cause is not established; this is not evidence that the new regression tests executed or passed. The PR remains a draft until the CI execution blocker is resolved and PostgreSQL/E2E checks run successfully.

## Deployment configuration still required

This branch does not enable real payments or send email by inventing credentials. On the existing Render service:

1. Apply migrations with `npx prisma migrate deploy` before starting the new application version. Back up first using the existing database provider's normal process.
2. For real payments, set `PAYMENT_PROVIDER=stripe`, the Stripe account key, and the secret for `/api/webhooks/payment`. Verify test-mode success, decline, expiry, retry and refund first. Live-mode activation remains an operator decision.
3. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and a verified `EMAIL_FROM` sender. Verify actual delivery.
4. For durable media set `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT`, and both S3 credentials (or the host's IAM role). Keep the bucket private. Use a dedicated bucket or the dedicated prefix.
5. Before changing storage drivers, copy existing local uploads while they are still available: `node --import tsx scripts/migrate-uploads-to-s3.ts` previews counts; append `--apply` to copy. The script does not delete originals. Then switch the driver and verify existing image URLs. Already-lost files cannot be reconstructed.
6. Set `RUN_MAINTENANCE_JOBS=true` on the long-running Render web service, or schedule authenticated POSTs to `/api/cron/run` at least once per minute. The in-process loop runs only while the web process is awake; free-plan sleep can delay processing. Multiple workers are protected by row claims and refund leases.
7. Review and supply final legal/business policy text, shipping rules, support contact and real product photography.

The optional OpenAI adapter remains available; absent its configuration, the assistant continues honest catalog-search mode.

## Intentionally excluded

The public demo-login/P0 finding was explicitly excluded by the user. Demo account presentation and existing passwords/sessions were not changed.

No merge, production deployment, credential rotation, paid infrastructure provisioning, or real financial transaction was performed.

