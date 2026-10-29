# QA report

Run on 2026-10-29, Windows 11, Node 22, PostgreSQL 18 (embedded, UTF8), Chromium (Playwright 1.64), against the
**production build** (`next build && next start`) with sandbox payments, `AI_PROVIDER=none`, `EMAIL_PROVIDER=log`.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass (0 errors) |
| `npm run lint` | Pass (0 problems) |
| `npm test` — Vitest unit + integration | **58 / 58 passed** (9 files: 6 unit, 3 integration) |
| `npm run build` | Pass |
| `npm run test:e2e` — Playwright | **52 passed, 0 failed, 4 skipped** (details below) |
| `scripts/smoke.ts` HTTP sweep (guest, customer, vendor, admin pages and APIs) | All requests OK |
| `GET /api/health` | `200 {"status":"ok","database":"ok","payments":"sandbox","paymentsLive":false,"email":"not_configured","ai":"catalog-search"}` |

E2E breakdown: 4 sign-in setup steps + 26 scenarios on desktop (1440×900) + 22 on mobile (375×812, touch). The 4 skips
are the responsive-matrix tests in the mobile project, skipped by design because that matrix already drives all six
widths (320, 375, 390, 768, 1024, 1440) itself. The matrix covers 9 guest pages, 5 customer pages, 9 vendor pages and
20 admin pages — including order, product, vendor, ticket and lead **detail** pages — at every width, and attaches
full-page screenshots at 320px and 1440px to the HTML report (`playwright-report/`).

The CI workflow (`.github/workflows/ci.yml`) runs the same steps on PostgreSQL 16 but has **not been executed yet**
because the repository has no remote.

## Defects found and fixed in this QA pass

| Defect | Fix |
| --- | --- |
| Vendor order page was 666px wide on a 375px phone: the line-item table pushed its grid column wider than the screen | Grid children may now shrink (`min-width: 0`), so wide tables scroll inside their card. Overflow matrix extended to detail pages so this class of bug is caught. |
| Subcategories could be listed away from their parent in category dropdowns (ordering by sort order only) | Category options are ordered parent → its children everywhere (`categoryOptions`) |
| Floating "Ask" assistant button covered part of the Add-to-cart button at 320px | Icon-only 48px button on phones (full accessible name kept) |
| `/api/health` reported `payments: "sandbox"` even when production refuses the sandbox | Health now reports the effective mode (`stripe`, `sandbox` or `unavailable`) |
| Earlier in the build: demo seed failed on a non-UTF8 database; admin overview returned 500 when payments were not configured in production | Dev databases are created as UTF8; payment status is read through a non-throwing check and shown as "Checkout is disabled" |

Test-side corrections made while running the suite (selectors only — no assertions were weakened or removed): exact
label for "Category" on the recruitment page, labels with a required `*` suffix, the real product slug
`sea-salt-and-sage-soap`, and the subcategory label `— Ceramics`.

## Not covered by automated tests

Rendered and smoke-checked (HTTP 200, no overflow) but without an end-to-end interaction test: review moderation,
support ticket replies, homepage promo editing, settings edits, category create/edit, vendor invites, vendor customer
inquiries. Stripe, Resend and OpenAI adapters are type-checked only (no credentials).

## Reproduce

```bash
npm run db:start           # separate terminal
npm run typecheck && npm run lint && npm test
npm run build && npm run test:e2e     # reseeds the marketplace_e2e database each run
npx playwright show-report
```
