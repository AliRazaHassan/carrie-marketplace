# Placeholder defaults that need a client decision

Nothing below was provided by the client, so each value is a clearly labeled, configurable default. Most can be changed
by an admin at **Admin → Settings** (stored in `MarketplaceSettings`); the rest are environment variables.

| Area | Current default | Where to change |
| --- | --- | --- |
| Marketplace name / brand | "Abundance Exchange" (Health + Wellness + Fitness niche), slate palette, no client logo yet | Admin → Settings (name, tagline, hero text); colours in `src/app/globals.css` |
| Categories | Fitness Equipment, Activewear, Supplements & Nutrition, Yoga & Mindfulness, Recovery & Self-Care, Wellness Essentials | Admin → Categories |
| Support email | support@example.com | Admin → Settings |
| Currency | USD | `MarketplaceSettings.currency` (single currency) |
| Default commission | 10% (demo category override: Jewelry 12%; demo vendor override: Northwind 8%) | Admin → Commissions / Categories / vendor page |
| Shipping | $5.99 flat per vendor; free when a vendor's subtotal ≥ $75 | Admin → Settings |
| Tax | 0% (no tax engine; jurisdiction unknown) | Admin → Settings (single flat rate). A real tax service is out of scope until jurisdiction is known. |
| Product moderation | On (new listings need admin approval) | Admin → Settings |
| Payout hold | 7 days after payment; minimum payout $25.00 | Admin → Settings |
| Stock reservation | 30 minutes during checkout | Admin → Settings |
| Return window | 30 days | Admin → Settings |
| Shipping / return policy text | Marked "PLACEHOLDER — pending client policy" | Admin → Settings |
| Terms, privacy, cookies, vendor terms, vendor returns | Draft template pages under `/policies/*` (accordion UI); still need counsel-approved text | Edit `src/lib/policies.ts`; shipping/returns body also via Admin → Settings |
| AI assistant | Enabled; 500 messages/day, 30 per client per hour; catalog-search mode until a model key is set | Admin → Settings; `AI_PROVIDER`, `OPENAI_*` |
| Recruitment scoring weights | category, product fit, website quality, catalog, location, contact, differentiation | Admin → Settings |
| Payment gateway | Built-in sandbox (no money moves) | `PAYMENT_PROVIDER=stripe` + keys (see deployment.md) |
| Email delivery | `log` — notifications are queued, not delivered | `EMAIL_PROVIDER=smtp` + `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`; or Resend + `RESEND_API_KEY`, `EMAIL_FROM` |
| File storage | Local disk (`UPLOAD_DIR`) | Needs a persistent disk; object storage is not implemented |

## SMTP mailbox setup

Set `SMTP_HOST=mail.abundancehub.life`, `SMTP_PORT=465`, `SMTP_SECURE=true`,
`SMTP_USER` to the full mailbox address, and `SMTP_PASS` to its password in the host's environment settings.
Set `EMAIL_PROVIDER=smtp` only when the mailbox credentials and SMTP-capable hosting are ready.
`EMAIL_FROM` is optional for SMTP: omit it to send as **Abundance Exchange** from `SMTP_USER`.
If setting a custom sender, use a mailbox or alias authorized by the mail host.
Never commit credentials. TLS certificate validation remains enabled.

Render Free blocks outbound ports 465 and 587. Use a paid instance, another SMTP-capable host,
or the existing HTTPS Resend provider. Saving credentials alone does not remove that hosting restriction.
After deploying, run `npm run email:verify` on the actual host to check connection, TLS and authentication
without sending a message. `/api/health` reports configuration presence, not a successful mailbox connection.

Notifications continue through the existing outbox and retry mechanism. Schedule `npm run jobs:run`
or call the authenticated `/api/cron/run` endpoint regularly to deliver queued messages.
SMTP uses a stable Message-ID on retries, but does not guarantee exactly-once delivery.

## Firebase Google sign-in for customers

The login and registration pages show Continue with Google when `FIREBASE_AUTH_ENABLED=true` and `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, and `FIREBASE_APP_ID` are all set. Manage these values in the Render service Environment panel/API; they are intentionally omitted from the Blueprint so it does not override the selected Firebase project. The four web-app values are public configuration, not service-account credentials. Do not supply a Realtime Database URL or privileged private key for this sign-in flow.

Enable the Google provider in Firebase Authentication and authorize the marketplace hostname. A project shares its Firebase Authentication settings and user directory across registered apps; register a distinct marketplace web app even when using an existing project. Google consent branding/support email is project-wide.

The browser uses the Firebase SDK popup with in-memory token persistence. The server exchanges the Firebase ID token through the authenticated `accounts:lookup` endpoint, then checks the expected project/issuer, current user, verified email, Google provider, expiry, recent authentication and revocation boundary. It creates the existing HttpOnly marketplace session and merges the guest cart. Tokens are neither logged nor stored in the database.

New users are verified CUSTOMER accounts. Existing verified customers can link Google without duplicate accounts. Unverified email accounts must complete verification/recovery first. The customer Firebase flow rejects ADMIN/VENDOR accounts; their existing sign-in methods remain available. Firebase identity links include the project ID, preventing UID collisions after a configuration change. Turn off `FIREBASE_AUTH_ENABLED` to hide the Firebase option and disable the exchange endpoint.

Verification: unit tests cover rejected/forged tokens, wrong project/provider/email, disabled or revoked Firebase users, expiry and stale authentication; MySQL integration tests cover signup, repeat sign-in, linking, concurrency, and privileged-role rejection. A real Google consent/login must also be checked in the deployed browser; automated tests do not claim to replace that step.

