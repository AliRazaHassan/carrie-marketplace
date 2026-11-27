# Stripe Connect vendor settlement and security

Customers pay the platform once through Stripe Checkout. Existing order snapshots
split item revenue into marketplace commission and vendor net earnings. Shipping
passes to the vendor; tax remains on the platform. Stripe processing fees are borne
by the platform. This integration uses separate charges and transfers, not a
single-destination Checkout payment.

## Configuration

Render service environment is authoritative; these values are not in render.yaml:

- STRIPE_CONNECT_ENABLED=true enables vendor onboarding, reconciliation and UI.
- STRIPE_CONNECT_AUTO_TRANSFERS=true enables automatic cleared-balance transfers.
- STRIPE_CONNECT_ALLOW_LIVE=false prevents accidental live transfers. Sandbox is
  the authorized deployment mode. Live requires a separate explicit change.
- STRIPE_CONNECT_WEBHOOK_SECRET is the signing secret of the **connected accounts**
  event destination at `/api/webhooks/stripe-connect`. Do not reuse the Checkout
  webhook secret. Listen for account.updated and payout.created/updated/paid/failed/canceled.

Enable Connect for the platform in the Stripe sandbox dashboard. Vendors then use
Vendor → Earnings → Connect Stripe. Stripe collects bank details, identity and
agreement acceptance directly. The application never accepts those agreements or
stores bank account numbers. A return from onboarding is not evidence of readiness:
the server retrieves account capabilities, ownership metadata and payout status.

The existing Node web service runs a minute scheduler via Next instrumentation;
no new paid service or publicly accessible scheduler endpoint is required. It runs
only when Connect is enabled. The admin jobs endpoint can also run reconciliation.
The application must remain running for automatic transfers; a suspended/stopped
web service resumes work on startup. Database locks and journals coordinate instances.

## Accounting and operations

Only new, verified Stripe payment ledger entries are eligible for automatic
transfers. Seed/demo earnings, sandbox-provider simulations and old unreviewed
ledger balances are excluded by the migration. Review historical balances before
any manual settlement; do not mark demo balances eligible. The vendor hold period
and minimum payout remain in force. Active/approved stores with completed Stripe
onboarding receive their eligible cleared net balance automatically. Existing
manual payout reservations reduce that amount.

`TRANSFERRED` means funds reached the connected Stripe balance. It is distinct
from the bank payout statuses pending/in_transit/paid/failed/canceled. Stripe may
batch transfers into one bank payout. The vendor dashboard and admin payout page
show both. Bank payout failures do not reverse the platform transfer or make the
same earnings payable again. Correct bank details through Stripe's dashboard.

Every outbound transfer has an immutable destination, amount, currency and mode,
a durable reservation, a stable provider idempotency key and a transfer group.
Concurrent workers cannot create two open intents for the same vendor. A timeout
or uncertain provider response enters REVIEW and retains the reservation. Later
polls find the transfer by its group and verify its exact destination, amount,
currency and mode before posting one ledger debit. They never blindly resend an
unknown transfer, even after Stripe's idempotency retention expires. A definite
Stripe validation rejection releases the reservation and can be retried with a new
intent. REVIEW without a matching provider record requires support investigation;
do not cancel the reservation unless Stripe confirms no transfer occurred.

Processed refunds create per-transfer recovery journals. Reversals have separate
idempotency keys and only credit the payout reversal ledger once. New transfers
pause while refunds or recoveries remain unsettled. A recovery failure or timeout
retains REVIEW; the vendor may have already withdrawn funds and support must
resolve the Stripe balance/reversal. Never treat an unresolved recovery as success.

## Security checks

Automated tests cover owner/role/status enforcement, exact-origin CSRF, rejected
client account/destination injection, rate limits, no-store onboarding links,
server-owned account metadata, sandbox/live guards, signed/tampered/expired
webhooks, event mode and tenant matching, duplicate webhook delivery, held/demo
earnings, concurrent settlement, lost provider responses, receipt mismatch,
refund recovery and separate bank receipt status.

Connect endpoints accept no vendor/account/destination/amount/return URL from the
browser. Links are short-lived and exposed only to the authenticated vendor owner;
redirect hosts are restricted to Stripe. Webhooks queue an authoritative provider
refresh instead of applying stale event object balances. Raw Connect webhook
payloads and sensitive onboarding links are not retained in logs or audit records.

Provider operations are mocked in CI; a real sandbox vendor onboarding and Stripe
transfer/reversal/payout test remain separate verification steps. Automated tests
do not prove bank delivery or vendor identity verification. Platform Connect
activation and each vendor's bank/KYC onboarding cannot be replaced by code.

## Dependency and input hardening

Production dependency audit after patching: zero reported advisories (`npm audit
--omit=dev`, 2026-11-27). Next.js 15.5.29 and Zod 4.6.7 are pinned; patched
transitive grpc-js, PostCSS, Effect and DeepmergeTS versions are enforced through
npm overrides. Vendor terms validation and partial recruitment weight records
retain their earlier behavior under Zod 4. Full CI validates the dependency changes.

JSON input and signed payment/Connect webhooks are streamed with a 256 KiB bound.
JSON schema input is additionally limited to 5,000 nodes and depth 32 before
validation. Multipart uploads retain their separate existing size/type controls.
Zero known dependency advisories is not a guarantee against unknown vulnerabilities.
