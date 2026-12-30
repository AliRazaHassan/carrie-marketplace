# Vendor acquisition safety release — 2026-12-30

## What changed
- Same-domain website/contact-page enrichment for existing leads, evidence timestamps and contact type hints, without granting permission or replacing reviewed contacts.
- Recipient-bound contact permission + draft approval, suppression controls, fail-closed legacy permission migration, blocked repeat sends, and provider acceptance IDs.
- SMTP (TLS) and Resend transport options. Live email is disabled unless EMAIL_OUTREACH_ENABLED=true. The admin Settings test sends only to the owner-configured OUTREACH_TEST_EMAIL; acceptance is not delivery.
- Due-date cron creates at most one unanswered follow-up draft seven days after a recorded initial email. Replies stop the sequence. Human approval is always required. No automatic sending.
- Legacy status updates use the guarded CRM path. Commercial-term changes revoke campaign approval; live activation requires onboarding checks; closed leads stay closed.
- Catalog dollar prices use explicit USD-to-cents conversion. Catalog rows with issues remain in review; no auto-publish.
- Pipeline analytics report current counts, not misleading stage-to-stage conversion ratios; reply percentage is based on unique leads with recorded sends and replies.
- Places persistence paused by default pending confirmation of permitted source/retention; raw provider payload is no longer retained in new result rows. First-party URL research, manual entry and inbound forms remain available.
- Seller registration links go to the marketplace, but conversion attribution is explicitly not connected.

## Deployment prerequisites
1. Back up the production database and verify the restoration plan before release. The migration is additive but intentionally revokes legacy contact grants (recipient is unknown), clears the outreach-eligible flag, and resets unsent previously approved drafts to Draft. It preserves historic activity and suppression records. In-flight/uncertain sends remain locked for review.
2. Set the authorized transport in Render (do not commit credentials):
   - Resend: EMAIL_PROVIDER=resend, RESEND_API_KEY, EMAIL_FROM.
   - SMTP: EMAIL_PROVIDER=smtp, SMTP_HOST, SMTP_PORT (465 implicit TLS or authenticated STARTTLS), SMTP_USER, SMTP_PASSWORD, EMAIL_FROM. Verify the hosting plan permits outbound SMTP before using it.
   - Set OUTREACH_TEST_EMAIL to an owner-controlled mailbox. Keep EMAIL_OUTREACH_ENABLED=false until the recipient confirms end-to-end receipt.
3. In Settings send one test. Inspect the mailbox, spam folder, sender identity and provider logs; acceptance alone is not delivery. Configure verified sending-domain authentication separately.
4. Enable live email only after the controlled test and client approval. Re-record verified recipient consent and review drafts before any actual outreach. No auto-send.
5. Verify CRON_SECRET and the scheduled execution. Existing GitHub schedule on the standalone branch will not automatically run unless the workflow is also present on the default branch. Add the isolated workflow to the default branch or provision an approved scheduled job. Run one authorized cron request and verify the result. A free web service may sleep.
6. Keep PLACES_PERSISTENCE_APPROVED=false until the intended persistent dataset use and retention rights are confirmed. Review existing stored Places records separately; no historical records are deleted in this change.
7. Use https://abundancexchange.com/sell for direct registration. Marketplace bridge (authenticated conversion status, token attribution), inbox synchronization, provider delivery/bounce/complaint webhooks and WhatsApp remain incomplete; do not claim automation for those functions.

## Tests
- `npm run typecheck`
- `npm test` (17 unit tests, isolated PostgreSQL test skipped by default)
- `npm run lint`
- Isolated DB journey: set RUN_ISOLATED_DB_TESTS=true with a clean local PostgreSQL DB at 127.0.0.1:55439/acq_test, apply both migrations, then run `npx vitest run tests/unit/outreach-db.test.ts`. Uses synthetic lead data and stubbed Resend transport: no external communications.
