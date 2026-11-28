# Admin operations, product SEO and vendor shipping

## Integrations

Admin → Integrations manages Stripe checkout, Stripe vendor payouts, SMTP/Resend
and OpenAI without changing deployment variables or restarting the app. Existing
deployment credentials remain in use until an administrator saves a managed
configuration. Blank credential fields retain saved/deployment values. Secrets
are encrypted at rest and never returned to the browser or included in audit data.

Save settings, select Enable after successful verification, then use Test
connection. Changes to credentials or configuration invalidate prior verification.
Payment, email and AI providers cannot be manually marked verified through the UI
or API. Disabling a managed provider stops its runtime use. Test keys are required
while the deployment's separate live-mode authorization remains off.

- Stripe: secret key, optional publishable key and checkout webhook signing secret.
- Vendor payouts: automatic-transfer switch and separate connected-account webhook
  signing secret. The card shows the exact callback URL. Complete Connect setup
  in the matching Stripe sandbox and vendor bank/KYC onboarding in Stripe.
- Email: SMTP host, port, TLS, mailbox username/password and editable sending name
  and address, or Resend API key. Verification authenticates without sending mail.
  Verified managed email with automatic sending enabled processes order/shipping
  notifications every minute. Automatic delivery excludes example.com/net/org
  (including subdomains), .test and .local demo recipients; it does not drain demo mail.
- OpenAI: API key and model. The endpoint is restricted to api.openai.com. The
  verification request checks the selected model and tool-calling support with a
  small test request. It consumes a small amount of API usage. ChatGPT subscription
  access does not itself supply an API key. Until credentials are verified, the
  concierge remains in catalog-search mode.

Admin → Settings retains commission/payout hold/minimum, shipping fees, policies,
AI enable switch, usage budgets and system guidance. Payout hold is measured after
payment, matching existing accounting. Stripe transfers require a funded platform
Stripe balance; review the platform payout schedule so funds remain available
for vendor settlement after the hold. Review uncertain transfers/refunds in Stripe
before any manual correction; do not release reserved funds blindly.

## Product SEO

Every published product automatically receives a unique title/description,
canonical URL, social preview tags, Product/AggregateOffer data and breadcrumbs.
Offers use actual active variant prices, sale prices, stock and seller. Ratings
are emitted only when real published reviews exist. No GTIN, brand, reviews or
delivery guarantees are invented. Structured JSON escapes script-closing input.

Admin → Product SEO previews metadata and supports per-product title, description
and noindex overrides. Fill missing product metadata processes up to 100 missing
records per click and preserves existing overrides; automatic fallback already
covers products outside that batch. Vendors can edit SEO for their own products.
Unpublished/ineligible vendor products and noindex products are excluded from the
product sitemap. Search engines determine indexing and rich result display.

## Vendor-managed shipping

The selling vendor arranges carrier shipping. The marketplace does not buy labels
or claim to fulfil vendor orders. Vendors update their own shipment through
processing → shipped → delivered; marking shipped requires carrier and tracking.
Tracking URLs require HTTPS. Customers see updates in their order and email
notifications are queued for the configured delivery channel. A vendor cannot
update another vendor's shipment or ship an unpaid order. Existing multi-vendor
checkout allocates shipping to each vendor shipment and passes that shipping
revenue to its vendor.

## Validation boundary

Automated tests cover encrypted/hidden secrets, admin authorization, verification
invalidation, runtime switches, sandbox guards, OpenAI endpoint restrictions,
grounded tools, metadata/JSON-LD escaping, sitemap/noindex behavior and exclusion
of demo recipients. External Connect activation, vendor identity/bank verification
and actual OpenAI API access still require valid provider configuration. Do not
equate simulated integration tests with a real bank payout.
