# Vendor acquisition safety release — 2026-12-30

## What changed
- Same-domain website/contact-page enrichment for existing leads, evidence timestamps and contact type hints, without granting permission or replacing reviewed contacts.
- Recipient-bound contact permission + draft approval, suppression controls, fail-closed legacy permission migration, blocked repeat sends, and provider acceptance IDs.
- SMTP (TLS) and Resend transport options. Live email is disabled unless EMAIL_OUTREACH_ENABLED=true. The admin Settings test sends only to the owner-configured OUTREACH_TEST_EMAIL; acceptance is not delivery.
- Due-date cron creates at most one unanswered follow-up draft seven days after a provider-confirmed delivered or manually recorded initial email. Provider acceptance alone does not qualify. Replies stop the sequence. Human approval is always required. No automatic sending.
- Legacy status updates use the guarded CRM path. Commercial-term changes revoke campaign approval; live activation requires onboarding checks; closed leads stay closed.
- Catalog dollar prices use explicit USD-to-cents conversion. Catalog rows with issues remain in review; no auto-publish.
- Pipeline analytics report current counts, not misleading stage-to-stage conversion ratios; reply percentage is based on unique leads with recorded sends and replies.
- Places persistence paused by default pending confirmation of permitted source/retention; raw provider payload is no longer retained in new result rows. First-party URL research, manual entry and inbound forms remain available.
- Work queue, review tabs and delivery report show real database counts; email delivery and replies are distinct from provider acceptance.
- Signed Resend events are idempotent, match the provider message and approved recipient, and prevent regression from bounce/complaint to delivered. Bounces and complaints suppress the affected email. Authenticated threaded replies stop follow-ups; ambiguous replies require review.
- Seller registration links go to the marketplace. Admins manually reconcile the actual marketplace account reference with evidence and complete the required checklist before activation; automatic marketplace status synchronization/attribution is not connected.

## Deployment prerequisites
1. An independent encrypted database backup remains recommended. The existing free Render PostgreSQL plan has no point-in-time recovery and external access is disabled. The release therefore captures the exact pre-reset columns for affected permissions, lead eligibility and unsent approvals in the private schema `acq_recovery_20261230` before any reset, in one transaction with write locks and count assertions. This is a limited same-database recovery snapshot, not a disaster-recovery backup. The delivery/inbox migration is also transactional. No public networking or database plan changes are required. The migration is additive but intentionally revokes legacy contact grants (recipient is unknown), clears the outreach-eligible flag, and resets unsent previously approved drafts to Draft. It preserves historic activity and suppression records. In-flight/uncertain sends remain locked for review.
2. Set the authorized transport in Render (do not commit credentials):
   - Resend: EMAIL_PROVIDER=resend, RESEND_API_KEY, EMAIL_FROM.
   - SMTP: EMAIL_PROVIDER=smtp, SMTP_HOST, SMTP_PORT (465 implicit TLS or authenticated STARTTLS), SMTP_USER, SMTP_PASSWORD, EMAIL_FROM. Verify the hosting plan permits outbound SMTP before using it.
   - Set OUTREACH_TEST_EMAIL to an owner-controlled mailbox. Keep EMAIL_OUTREACH_ENABLED=false until the recipient confirms end-to-end receipt.
3. In Settings send one test. Inspect the mailbox, spam folder, sender identity and provider logs; acceptance alone is not delivery. Configure verified sending-domain authentication separately.
4. Enable live email only after the controlled test and client approval. Re-record verified recipient consent and review drafts before any actual outreach. No auto-send.
5. Verify CRON_SECRET and the scheduled execution. Existing GitHub schedule on the standalone branch will not automatically run unless the workflow is also present on the default branch. Add the isolated workflow to the default branch or provision an approved scheduled job. Run one authorized cron request and verify the result. A free web service may sleep.
6. Keep PLACES_PERSISTENCE_APPROVED=false until the intended persistent dataset use and retention rights are confirmed. Review existing stored Places records separately; no historical records are deleted in this change.
7. For Resend delivery/inbox events, set RESEND_WEBHOOK_SECRET to the provider webhook signing secret, subscribe to email.sent, email.delivered, email.delivery_delayed, email.bounced, email.complained, email.failed and email.received at /api/webhooks/resend. Configure a dedicated inbound mailbox/domain with EMAIL_REPLY_TO and a receiving-capable RESEND_RECEIVING_API_KEY. Verify its MX separately; do not change the primary mail domain MX. Test the full signed webhook and an authenticated reply from the owner's test mailbox. SMTP currently records acceptance only; its delivery and mailbox events are not synced. Use EMAIL_DAILY_CAP (default 15 UTC-day provider attempts) for the initial pilot.
8. Use https://abundancexchange.com/sell for direct registration and manually reconcile marketplace vendor ID & checklist evidence. Authenticated marketplace API status, token attribution, SMTP inbox sync and WhatsApp remain incomplete. Do not claim automatic verification. Unresolved provider attempts need reconciliation, not blind resend. Unmatched or unauthenticated replies require manual review; only authenticated, matched explicit opt-outs automatically suppress.
9. Rollout with a small reviewed cohort and measure delivered, replies, seller activation and first orders separately. Pause if complaints, bounces or unresolved delivery events accumulate. Verify how existing active sellers will be reviewed; historical data remains preserved.

## Tests
- `npm run typecheck`
- `npm test` (unit tests; isolated PostgreSQL test skipped by default)
- `npm run lint`
- Isolated DB journey: set RUN_ISOLATED_DB_TESTS=true with a clean local PostgreSQL DB at 127.0.0.1:55439/acq_test, apply all migrations, then run `npx vitest run tests/unit/outreach-db.test.ts`. Uses synthetic lead data and stubbed Resend transport: no external communications.

## Migration recovery
- A failed transaction rolls back its own changes, including its snapshot. Do not mark an unsuccessful migration applied; inspect the error before retry.
- After successful deployment, inspect only counts with `SELECT * FROM acq_recovery_20261230."SnapshotSummary";` using an authorized private database connection. Compare preserved IDs and values if a reconciliation is required. Do not automatically regrant legacy consent or restore approval; those records lack verified recipient identity. Use the snapshot as historical evidence, and re-review affected records individually. Restrict access to the schema; remove it only with explicit authorization after the retention period.
- Roll back application code only after checking compatibility with the new schema and keeping outbound delivery paused. The database snapshot and reset remain intact even if application deployment is rolled back.
