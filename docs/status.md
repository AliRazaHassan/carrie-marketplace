# Delivery status and handover

_Last updated 2026-10-31. Evidence for every "verified" claim is in [`qa-report.md`](qa-report.md). Storefront design audit: [`storefront-audit.md`](storefront-audit.md). Active build tracking: [`master-prompt-status.md`](master-prompt-status.md) on branch `feat/production-readiness` (PR #2)._

**Summary:** the marketplace runs end to end locally on its production build: four roles, multi-vendor checkout with
signed payment webhooks (sandbox gateway), vendor fulfilment, refunds, commission snapshots, a payout ledger with manual
payouts, a catalog-grounded AI assistant, AI-assisted vendor recruitment with human approval, and an admin command
center. Live demo also exists on Render; production-readiness work continues on `feat/production-readiness` and must not
be treated as fully shipped until that PR is merged and verified.

## Classification

### VERIFIED COMPLETE (automated tests on desktop and mobile, local production build)

- Registration, sign-in/out, wrong-password handling, lockout, role-based access (UC-01, UC-15)
- Vendor application → admin review/approval → active on first publish; suspension rules (UC-02, UC-03)
- Product listing with variants, image upload, moderation queue, inventory adjustments with history (UC-04)
- Catalog search and filters, product detail with variants and sale prices, vendor storefronts (UC-05, UC-06)
- Multi-vendor cart and checkout with server-computed totals, stock reservation, double-submit protection (UC-07)
- Payment confirmation only via signed, idempotent webhook; decline and retry; cancel unpaid order (UC-08, UC-10) — **sandbox gateway**
- Vendor sees and fulfils only their sub-order (carrier + tracking, delivered); customer tracks each shipment (UC-09, UC-10)
- Refund request → admin approval → refund, restock and ledger reversal (UC-11)
- Commission engine (default + category + vendor overrides, integer cents, snapshotted per item) and payout ledger with
  request → approve → **manually recorded** transfer (UC-12)
- AI shopping assistant answering only from real catalog data, with links, and saying when nothing matches (UC-13) — **catalog-search mode**
- Vendor recruitment: manual leads, evidence, weighted scoring, outreach drafts that require approval, no send without
  an email provider, "mark sent manually" (UC-14)
- Data isolation between vendors and between customers, ignored client prices, CSRF and forged-webhook rejection (UC-15)
- Admin command center with live metrics and queues, CSV reports, audit log (UC-16)
- No horizontal overflow at 320, 375, 390, 768, 1024 and 1440px on list and detail pages for every role
- MySQL 8 schema (Prisma `provider = "mysql"`) with baseline migration; `/api/health`; structured logging; labeled demo seed

### IMPLEMENTED BUT NOT VERIFIED

- Admin screens checked only for rendering (HTTP 200 and layout), without interaction tests: review moderation,
  support ticket replies, homepage promo editor, settings editor, category management, vendor invites, vendor
  customer inquiries
- Recruitment research against **live** shop websites (covered by tests with fixtures and SSRF guards, not against the
  real internet)
- GitHub Actions CI workflow (written; the repository has no remote yet, so it has never run)

### BLOCKED BY EXTERNAL DEPENDENCY

| Item | Needed | Current behaviour |
| --- | --- | --- |
| Deployment | Carrie-owned Node host + her MySQL 8 (`DATABASE_URL`), persistent disk for uploads | Local MySQL works; prod waits on Carrie credentials. Runbook: [`deployment.md`](deployment.md), [`mysql-handoff.md`](mysql-handoff.md) |
| Real payments | Stripe **test** keys and webhook secret (live keys only with written authorization) | Stripe adapter is implemented; sandbox gateway in use, labeled in the admin banner and `/api/health` |
| Email delivery | Resend API key and a verified sender domain | Notifications are queued and logged, not sent; the admin System page says so |
| LLM answers and drafts | OpenAI-compatible API key | Assistant runs in deterministic catalog-search mode; outreach drafts use templates |
| Automatic lead discovery | A web search API | Admins paste shop URLs or add leads manually |
| Brand, policies, legal text, tax, shipping rules | Client decisions | Labeled placeholders — see [`configuration.md`](configuration.md) |

### NOT IMPLEMENTED / STILL OPEN (see also master-prompt-status.md)

- Email verification (welcome mail can queue; verification flow not built).
- Durable object storage (S3/R2) for chat attachments across Render deploys (local private disk works; ephemeral without storage integration).
- Full Playwright CI green on GitHub Actions (suite expanded; run evidence still needed in CI).
- Automated vendor payouts (e.g. Stripe Connect). Payouts are recorded manually by design.
- Tax calculation service; object storage beyond local disk for serverless hosting.
- Full WhatsApp outbound + inbox ingest (webhook scaffold only).

### IMPLEMENTED ON `feat/production-readiness` (pending merge)

- Password reset (forgot/reset tokens, rate limits, non-enumerating response).
- Support chat human handoff + admin inbox reply/assign/resolve; emoji picker; attachment upload/download; agent-reply polling.
- Integrations center (encrypted secrets) + Google OAuth when Connected; WhatsApp webhook verify/ack; automated Test connection probes.
- Homepage builder admin + storefront driven by HomepageSection/HeroSlide.
- Refund settlement recovery (provider pending + reconcile job).

## Open decisions for the client

1. Brand name, logo and colours; support email.
2. Commission rate(s), shipping rules, return window, tax jurisdiction.
3. Policy, terms and privacy text (counsel-approved).
4. Hosting provider and budget (no paid infrastructure has been created).
5. Stripe account (test keys first), email provider and an AI provider.

## Notes

- The UC-01…UC-16 labels are the mapping used by the test suite ([`use-cases.md`](use-cases.md)). Please confirm it
  matches your original list.
- All demo data is fictitious, uses `example`/`.test` domains, and the seed refuses to run in production unless
  explicitly allowed.
