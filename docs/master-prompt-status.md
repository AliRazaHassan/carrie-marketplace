# Master prompt delivery status

_Branch: `feat/production-readiness` · Updated 2026-10-31_

This tracks implementation against the Carrie Marketplace master development prompt. Claims below are code-complete on this branch unless marked **blocked** or **not started**.

**Verified this session:** `tsc --noEmit` pass; `npm run build` pass; unit tests **45/45** pass; Playwright desktop smoke: SEO robots/sitemap, forgot-password, Google hidden when disconnected, human handoff, executable attachment rejection — all pass after Chromium install + local embedded Postgres.

## Phase progress

| Phase | Status | Notes |
| --- | --- | --- |
| 1 Audit | In progress | Living matrix below; prior Oct 31 browser audit + source review still apply |
| 2 Chat overhaul | Partial | Handoff + inbox + emoji + attachments + agent-reply polling + conversation history/search on `/chat` |
| 3 Google Sign-In | Partial | OAuth start/callback + account linking; requires Connected Google integration |
| 4 WhatsApp | Scaffold | Admin config + webhook verify/ack + connection probe; messaging/inbox ingest not live |
| 5 Homepage builder | Partial | Admin builder + storefront driven by HomepageSection/HeroSlide (enable/order/copy/slides) |
| 6 Integration center | Partial | Encrypted secrets + automated Test connection for Google/Stripe/email/WhatsApp/AI/storage/analytics/pixel |
| 7 P0/P1 fixes | Partial | Password reset + refund settlement recovery shipped; email/CI/503 remaining |
| 8 UI/UX overhaul | Partial | Incremental chat/inbox polish only |
| 9 SEO/perf | Partial | robots.txt + sitemap.xml + OG defaults + noindex private layouts; Core Web Vitals not measured |
| 10 Security | Ongoing | Follow existing authz patterns for new APIs |
| 11 E2E | Not started this branch | Suite exists; needs DB |
| 12 Deploy | Blocked | Do not merge to production until checks pass + owner auth |
| 13 Docs | Partial | This file |

## Shipped on this branch

- **Password recovery (F07 / Phase 7.3):** `/forgot-password`, `/reset-password`, hashed single-use tokens, rate limits, non-enumerating response, session invalidation, email template `user.password_reset`.
- **Refund recovery (G02/G03):** settlement plan + processing lease before provider I/O; pending Stripe refunds not marked PROCESSED; `reconcileRefunds` job; provider status polling hook.
- **Support chat handoff:** conversation statuses, human-request detection, admin inbox with filters/search, conversation detail, agent reply, assign/resolve/close APIs.
- **Emoji picker:** lightweight categorized picker on customer chat (no heavy dependency).
- **Integrations center:** `/admin/integrations` with encrypted secrets, statuses, Google/WhatsApp/Stripe/email/AI/storage fields.
- **Google OAuth:** `/api/auth/google` + callback; verified-email required; links existing accounts; never elevates role; button only when integration Connected.
- **WhatsApp webhook:** verify challenge + POST ack when Connected (no outbound sends).
- **Homepage builder:** `/admin/homepage` section toggles/reorder/publish + hero slide CRUD; DB seed of section keys.
- **Storefront homepage wiring:** `/` renders enabled sections in admin order; hero slides carousel when published; section titles/CTAs from builder.
- **Chat attachments:** MIME/signature validation (JPG/PNG/WebP/PDF/DOC/DOCX/TXT), private storage keys, authenticated download for participants + admins, upload UI + admin preview/download links. Local disk until storage integration Connected (ephemeral on Render).
- **Integration Test connection:** automated probes for Google OAuth, Stripe, Resend, WhatsApp Graph, AI provider, storage field presence, GA4/Meta Pixel format checks.
- **Migrations:** password reset; support chat; integrations/homepage/OAuth; nullable `User.passwordHash`.

## Blocked / external

- Stripe live keys, Resend/domain, Google OAuth client secrets, WhatsApp/Meta credentials, object storage (S3/R2) for durable chat attachments across deploys, CI green on GitHub, Render admin password rotation (historically disclosed), owner approval to merge/deploy.

## Next implementation order

1. Run full Playwright suite in CI (browsers installed locally; suite not fully green-reported this session).
2. Core Web Vitals measurement + further UI polish.
3. Staging deploy with owner auth after PR review.
4. Wire S3/R2 driver when storage credentials are provided.
