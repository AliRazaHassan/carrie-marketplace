# Use cases and the tests that prove them

> The UC numbering below is the mapping this codebase's tests use. Please confirm it against the original
> requirement list; if your numbering differs, only the labels change — the behaviour and tests stay the same.

E2E = Playwright, run on **desktop (1440×900)** and **mobile (375×812, touch)**. INT = Vitest integration test against
PostgreSQL. UNIT = pure logic test.

| UC | Use case | Proven by |
| --- | --- | --- |
| UC-01 | Customer registration, sign-in/out, wrong password, lockout | E2E `auth.spec.ts`; INT `vendor-catalog.test.ts` (UC-01 block, incl. lockout, non-Latin names) |
| UC-02 | Vendor application (with account creation) | E2E `vendor.spec.ts`; INT vendor lifecycle |
| UC-03 | Admin reviews and approves/rejects/suspends vendors | E2E `vendor.spec.ts`, `admin.spec.ts` (audit of `vendor.status_change`); UNIT `state-machines.test.ts` |
| UC-04 | Vendor lists products (variants, image upload), moderation, inventory history | E2E `vendor.spec.ts` (create → submit → admin approve → public; stock adjust with note) |
| UC-05 | Browse, search, filter; unpublished products stay private | E2E `storefront.spec.ts` |
| UC-06 | Product detail with variants; vendor storefront | E2E `storefront.spec.ts` |
| UC-07 | Multi-vendor cart and checkout, server-side totals, double-click safety | E2E `commerce.spec.ts`; INT `commerce.test.ts`; UNIT `pricing-commission.test.ts` |
| UC-08 | Payment confirmed only by signed webhook; decline + retry; idempotent events | E2E `commerce.spec.ts`, `security.spec.ts` (forged webhook); INT `commerce.test.ts` |
| UC-09 | Vendor sees only their sub-order; ships with tracking; delivers | E2E `commerce.spec.ts` |
| UC-10 | Customer tracks each vendor's shipment; cancels an unpaid order | E2E `commerce.spec.ts` |
| UC-11 | Return/refund request → admin decision → refund + ledger reversal | E2E `commerce.spec.ts`; INT `commerce.test.ts`; UNIT `refund-calc.test.ts` |
| UC-12 | Commission snapshot, vendor earnings, payout request → approve → record manual transfer | E2E `admin.spec.ts`; INT `commerce.test.ts`; UNIT `pricing-commission.test.ts`, `money.test.ts` |
| UC-13 | AI shopping assistant grounded in the catalog; no invented products | E2E `ai.spec.ts`; INT `ai-recruitment.test.ts` |
| UC-14 | AI vendor recruitment: evidence, scoring, drafts, human approval, manual send | E2E `ai.spec.ts`; INT `ai-recruitment.test.ts`; UNIT `ai-recruitment-security.test.ts` (SSRF guard, no invented contacts) |
| UC-15 | Permissions, cross-tenant isolation, price tampering, CSRF, webhook forgery | E2E `security.spec.ts`; UNIT `ai-recruitment-security.test.ts`, `payment-mode.test.ts` |
| UC-16 | Admin command center with live metrics, queues, CSV reports, audit log | E2E `admin.spec.ts` |
| — | Responsive layout at 320, 375, 390, 768, 1024 and 1440px (no horizontal overflow), list **and** detail pages for every role | E2E `responsive.spec.ts` |
