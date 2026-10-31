# Master prompt delivery status

_Branch: `feat/production-readiness` · Updated 2026-10-31_

This tracks implementation against the Carrie Marketplace master development prompt. Claims below are code-complete on this branch unless marked **blocked** or **not started**. Automated E2E against a live DB was not run in this environment (local Postgres test port unavailable).

## Phase progress

| Phase | Status | Notes |
| --- | --- | --- |
| 1 Audit | In progress | Living matrix below; prior Oct 31 browser audit + source review still apply |
| 2 Chat overhaul | Partial | Handoff + admin inbox + emoji picker shipped; attachments/storage/polling remaining |
| 3 Google Sign-In | Not started | Needs Integration Center + OAuth models |
| 4 WhatsApp | Not started | Credential-gated; scaffold next |
| 5 Homepage builder | Not started | Current CMS: promos/testimonials/blogs only |
| 6 Integration center | Not started | |
| 7 P0/P1 fixes | Partial | Password reset + refund settlement recovery shipped; email/CI/503 remaining |
| 8 UI/UX overhaul | Partial | Incremental chat/inbox polish only |
| 9 SEO/perf | Not started | |
| 10 Security | Ongoing | Follow existing authz patterns for new APIs |
| 11 E2E | Not started this branch | Suite exists; needs DB |
| 12 Deploy | Blocked | Do not merge to production until checks pass + owner auth |
| 13 Docs | Partial | This file |

## Shipped on this branch

- **Password recovery (F07 / Phase 7.3):** `/forgot-password`, `/reset-password`, hashed single-use tokens, rate limits, non-enumerating response, session invalidation, email template `user.password_reset`.
- **Refund recovery (G02/G03):** settlement plan + processing lease before provider I/O; pending Stripe refunds not marked PROCESSED; `reconcileRefunds` job; provider status polling hook.
- **Support chat handoff:** conversation statuses, human-request detection, admin inbox with filters/search, conversation detail, agent reply, assign/resolve/close APIs.
- **Emoji picker:** lightweight categorized picker on customer chat (no heavy dependency).
- **Migrations:** `PasswordResetToken`, support chat status/assignment/attachments schema (attachment upload API not wired yet).

## Blocked / external

- Stripe live keys, Resend/domain, Google OAuth client, WhatsApp/Meta credentials, object storage (S3/R2) for durable chat attachments, CI green on GitHub, Render admin password rotation (already disclosed historically).

## Next implementation order

1. Chat attachment upload + signed download (requires persistent storage driver config).
2. Integration Center + Google OAuth (mockable without live credentials).
3. Homepage builder (sections + hero slides) on top of existing CMS.
4. WhatsApp scaffolding (disabled until verified).
5. Playwright coverage for password reset + handoff; restore CI.
