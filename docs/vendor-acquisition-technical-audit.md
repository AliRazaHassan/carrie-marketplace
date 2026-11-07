# Vendor Acquisition — Phase 0 Technical Audit

**Repository:** AliRazaHassan/carrie-marketplace  
**Audited from:** local VM checkout of `main` (2026-10-31)  
**Auditor agent:** bc-20302fd4-210a-5f5b-91d4-e5a816aeb62e  
**Constraint:** Extend existing marketplace; no duplicate DBs; pre-launch honesty (no fake traffic/sales/leads).

---

## 1. Existing implementation

### Stack
- **Frontend/backend:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind CSS v4
- **Data:** PostgreSQL + Prisma 6 (`prisma/schema.prisma`, 7 migrations)
- **Auth:** Cookie sessions (`mp_session`), bcrypt passwords, roles `CUSTOMER | VENDOR | ADMIN`
- **Payments:** Sandbox gateway (default) + Stripe adapter; integer cents throughout
- **Jobs:** `POST /api/cron/run` + `npm run jobs:run` (reservations, notifications, session prune)
- **Hosting blueprint:** Render free staging demo (`render.yaml`) — ephemeral disk, sandbox payments
- **Tests:** Vitest unit/integration, Playwright e2e (desktop + mobile + overflow matrix)
- **CI:** `.github/workflows/ci.yml`

### Marketplace domains already present
| Area | Location | Notes |
| --- | --- | --- |
| Vendor apply / lifecycle | `src/features/vendors/*`, `/sell`, `/vendor/*` | APPLIED → UNDER_REVIEW → APPROVED → ACTIVE; invite tokens link leads |
| Products / inventory | `src/features/catalog/*` | Draft → moderation → publish; per-variant stock |
| Orders / fulfillment | `src/features/orders/*`, `checkout/*` | Multi-vendor cart; vendor ships own sub-orders |
| Commissions / payouts | `src/features/commissions/*`, `payouts/*` | Ledger + manual payouts |
| AI shopping assistant | `src/features/ai-concierge/*` | Catalog-grounded; `AI_PROVIDER=none\|openai` |
| **Vendor recruitment (seed)** | `src/features/vendor-recruitment/*`, `/admin/recruitment` | Manual URL research, scoring, outreach drafts w/ human approval, invite links |
| Admin shell | `/admin/*` + `GlassShell` | Live badges from DB counts |
| Notifications | `src/features/notifications/*` | Queued; `EMAIL_PROVIDER=log\|resend` |

### Existing recruitment data model
- `VendorLead` — domain-deduped leads, evidence JSON, score + breakdown, status enum (`NEW|QUALIFIED|REJECTED|CONTACTED|REPLIED|ONBOARDING|CONVERTED`)
- `OutreachDraft` / `OutreachActivity` — human-approved messaging trail
- `VendorInvite` — hashed invite token → `/sell?invite=…` → links application to lead
- `MarketplaceSettings.recruitmentCategories`, `recruitmentTargetLocation`, `recruitmentWeights`

### Environment variables (names only; secrets not read)
`DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `PAYMENT_PROVIDER`, `ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION`, `SANDBOX_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `STORAGE_DRIVER`, `UPLOAD_DIR`, `CRON_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_ALLOW_PRODUCTION`, `DEV_DB_PORT`

**Missing for acquisition engine (to add as optional):** Google Places API key, Meta/TikTok approved APIs, WhatsApp Business tokens, web search provider — none present today.

### Incomplete / blocked marketplace items that affect vendor onboarding
- No password reset / email verification (needs email provider)
- Automatic lead discovery unavailable (`searchDiscoveryStatus()` returns not configured)
- Email outreach send blocked without Resend
- AI outreach drafts fall back to templates without OpenAI
- Payouts are manual (by design); Stripe Connect not implemented
- Free Render disk is ephemeral — local uploads lost on restart

---

## 2. Reusable components

- **Service pattern:** thin API routes → `features/*/service.ts` with `Actor` + `requireAdmin`
- **HTTP wrapper:** `src/lib/http.ts` (`api()`, CSRF, AppError mapping)
- **SSRF-safe fetch:** `src/lib/net/safe-fetch.ts` (reuse for Places-adjacent URL enrichment & catalog URLs)
- **UI primitives:** `Card`, `EmptyState`, `Notice`, `PageHeader`, `StatusBadge`, `JsonForm`, `ActionButton`, `GlassShell`
- **Scoring + extract:** `scoring.ts`, `extract.ts` — extend rather than replace
- **Audit + rate limits + jobs:** existing patterns for agent actions and discovery jobs
- **Vendor apply + invite linking:** already connects recruitment → seller account
- **Commission engine:** use for Founding Seller promotional rate rules (vendor-scoped `CommissionRule`)

---

## 3. Missing capabilities (vs master prompt)

| Capability | Gap |
| --- | --- |
| Command Center funnel metrics | Recruitment list only; no funnel analytics from persisted stages |
| Full CRM pipeline (17 stages) | 7 coarse statuses; no Kanban, ownership, tasks, tags, bulk actions |
| Multi-source discovery | Manual URL + manual entry only; no Places/directories/social/inbound/referral modules |
| Contact permissions / suppression | No consent timestamps, DNC, channel eligibility, quiet hours, frequency caps |
| Campaigns (Founding 50) | No campaign entity, approval gates, or public Founding Seller landing |
| Vendor 360 / AI intelligence conclusions | Score factors only; no confidence/verified/unknown classification schema |
| Master scoring criteria | Different factor set than demand/margin/fulfillment/readiness weights |
| Catalog import pipeline | Vendor products via UI only; no CSV/XLSX/PDF intake + margin engine |
| Partnership Model B (supplier-fulfilled) | Only conventional self-ship seller path |
| Onboarding checklist concierge | Application exists; no persisted checklist / resume steps |
| Agent job orchestration | Cron jobs only; no discovery/qualification/catalog agent queue UI |
| Referrals | Not implemented |
| Product-first supplier hunt | Not implemented |
| Acquisition admin nav IA | Single “Recruitment” item |

---

## 4. Architectural risks

1. **Enum expansion of `LeadStatus`** — must migrate existing rows and update UI/tests carefully.
2. **Places API storage restrictions** — cache only permitted fields; no permanent prohibited export; mark Blocked without key.
3. **Outreach compliance** — phone-on-website ≠ consent; must gate WhatsApp/email sends.
4. **Demo seed pollution** — seed creates fictitious leads for local demo; production must never present them as real acquisition metrics. Prefer empty metrics over seed confusion in acquisition dashboards when `NODE_ENV=production` or document clearly.
5. **Ephemeral filesystem** — catalog upload files need durable storage plan for production (currently `STORAGE_DRIVER=local`).
6. **Scope creep vs marketplace rebuild** — keep all acquisition models in same Prisma schema/DB; do not fork admin chrome.

---

## 5. Required changes (implementation plan)

**Priority order (per assignment):**
1. Extend schema: pipeline stages, campaigns, consent/suppression, discovery jobs, catalog imports, onboarding checklist, referrals, agent jobs, supplier partnerships, audit-friendly activity types.
2. CRM Kanban + Command Center metrics from real counts.
3. Founding Seller campaign entity + admin controls + public landing (terms gated as draft until commercial approval).
4. Onboarding checklist + deepen Approved → seller link (reuse invites / `convertedVendorId`).
5. Discovery: Places client interface + config UX; inbound Become-a-Vendor → lead; referral links; keep web URL research.
6. Scoring weights aligned to master criteria + AI intelligence conclusions with evidence confidence.
7. Catalog CSV import + contribution margin calculator.
8. Outreach eligibility / suppression / reply classification.
9. Agent job table + runner hooks + admin Agent Activity.
10. Remaining: product-first hunt UI, supplier partnership Model B controls, analytics, tests, docs.

**Env additions (optional, documented):** `GOOGLE_PLACES_API_KEY`, `WHATSAPP_*` (stubs), discovery provider flags.

---

## 6. Deployment considerations

- Feature branch + PR only; **do not** silently deploy or enable live outbound messaging.
- New Prisma migration with forward SQL + documented rollback (drop new tables / revert enum carefully).
- Staging Render blueprint remains sandbox; new secrets stay empty → integrations show Blocked/config UX.
- After merge authorization: `prisma migrate deploy`, set optional keys, verify `/api/health`, run jobs worker for agent queue.
- Health check should surface Places/email/AI/acquisition worker readiness without leaking secrets.

---

## 7. Proceed decision

**Proceed with implementation on branch `cursor/vendor-acquisition-engine-b62e`**, extending `features/vendor-recruitment` into a fuller `vendor-acquisition` module set while preserving UC-14 behavior and existing seller flows.
