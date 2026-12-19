# GreenGeeks deployment review — pinned revision `189fcf6`

Reviewed 19 Dec 2026 against `189fcf6a4a35f7e9ea24d2d18c0681475bcc2bd7` (identical to `main` at review time).
Everything below was run in an isolated Linux container with dummy values only. Nothing touched
GreenGeeks, Render, production data, DNS, Stripe or email.

## 0. Urgent: the repository appears to be public

The handoff treats the repo as private. This session's GitHub proxy cloned it **anonymously, as a public
repository** (no credentials were attached). Check *GitHub → Settings → General → Danger zone → Change
visibility*. No secrets were found in the tracked files (`.env*` is ignored; `.env.example`,
`docker-compose.yml` and CI use dev-only placeholder passwords), but `.env.example` does name the SMTP
host, and the full source is exposed.

## 1. Answer in one paragraph

**It's the build approach, not a bug in the app.** Next.js 15.5.29 sizes its build worker pool from
`os.cpus().length - 1`, and on a shared server that counts the whole machine's cores, not your account's
share. Each worker is a Node process with roughly 10 or more threads, and SWC and Tailwind's oxide
compiler add a Rayon thread pool per process, again sized to the host's cores. CloudLinux counts every
thread against NPROC. I reproduced this under a real 150-thread limit: the default build needs about
**1,078 threads** when the host reports 48 cores, and it fails with `EAGAIN`. The same build with the
worker cap plus `RAYON_NUM_THREADS=1` peaks at **45 threads** and succeeds. **The prebuilt ZIP is the
right approach.** I simulated it end to end: production install → `prisma generate` → boot under the
150 cap → health `database: ok` on **MariaDB 10.11**. Runtime has its own, separate risk: Prisma's Tokio
pool is also sized to the host's cores, so set `TOKIO_WORKER_THREADS`.

## 2. Findings (prioritised)

Legend: **C** = confirmed by reproduction or source · **L** = likely · **H** = untested hypothesis

| # | Finding | Status | Evidence |
|---|---|---|---|
| 1 | Next build workers default to `os.cpus()-1`. The source comment says it falls back to 4, but that only happens if `cpus` is 0. | **C** | `node_modules/next/dist/server/config-shared.js:160`, `build/index.js:311-323` (`getNumberOfWorkers`) |
| 2 | The default build exceeds a 150 task limit. Peak was 111 threads on a real 4-core box and about 1,078 with 48 cores reported. Under `ulimit -u 150` it fails: `spawn node EAGAIN`. | **C** | Runs A, B, C (table §3) |
| 3 | `RAYON_NUM_THREADS` *is* honoured: both `@next/swc` and `@tailwindcss/oxide` binaries contain it, and the measured peak drops from 99 to 45. `UV_THREADPOOL_SIZE` only trims libuv. | **C** | Runs D vs E |
| 4 | `cpus: 1` alone isn't enough on a many-core host. Rayon in the main process still scales with the host's cores (99 threads with 48 reported). This explains why the 20:29 UTC retry still failed. | **C** (mechanism) / **L** (for the 20:29 event) | Run D; handoff timeline |
| 5 | Other processes on the same cPanel account count toward the same 150: the live Passenger app, PHP, cron, an SSH session. A build that peaks at 99 can still fail while the live site is running. | **L** | CloudLinux LVE semantics |
| 6 | Runtime: each Node app process holds about 20 threads plus Prisma's Tokio workers (= host cores by default). Measured: **109 threads** with Tokio at 48, **19–25** with Tokio at 4. If Passenger runs two app instances on a 48-core host, it hits 150 at runtime. The GreenGeeks Tokio suggestion is valid **for runtime only**. | **C** (thread counts) / **H** (GreenGeeks core count and instance count) | Runs R1–R3 |
| 7 | `npm ci --omit=dev` **keeps** the pinned Prisma CLI (`prisma` 6.19.3 is in `dependencies`), and `prisma generate` and `migrate status` work. It **drops `tsx`**, so `npm run db:bootstrap-admin` and `db:seed` will **not** run after a production-only install. | **C** | §3 stage simulation |
| 8 | All 8 migrations apply on **MariaDB 10.11.14**. `prisma migrate diff` shows no drift, and **all 38 test files / 230 unit and integration tests pass** on MariaDB. They use `utf8mb4_unicode_ci`, not MySQL-8-only `0900` collations. `JSON_ARRAYAGG` needs MariaDB ≥ 10.5. | **C** for 10.11 / **H** for the version GreenGeeks actually runs: check it with `SELECT VERSION();` | §3 |
| 9 | `/api/health` returned a bare **500** (not its JSON 503) when the database was down. The integration lookups (`managedIntegration`) query the DB outside the try/catch. That's why Render showed 500. | **C** — fixed in patch | `src/app/api/health/route.ts:17-24` |
| 10 | `robots.txt` is the only prerendered route that bakes `APP_URL` in at build time (`Sitemap:` line). **The existing ZIP's `.next/server/app/robots.txt.body` will contain whatever `APP_URL` its build used.** There are no `NEXT_PUBLIC_*` variables. Firebase config is read server-side at runtime. | **C** — fixed in patch | grep of `.next` output; `src/app/robots.ts` |
| 11 | The `instrumentation.ts` scheduler (Stripe Connect and email jobs, every 60 s) starts in **every** app process. With several Passenger instances, ticks run concurrently. It doesn't spawn processes, so it's not an NPROC issue. | **C** (behaviour) / **L** (whether it matters depends on the jobs being idempotent) | `src/instrumentation.ts`, `src/features/payouts/connect-scheduler.ts:14-33` |
| 12 | On an empty DB, the first concurrent requests race on `marketplaceSettings.upsert` (`P2002 PRIMARY`). It heals itself once the row exists. Cosmetic, but it shows up in the first Passenger log. | **C** | `src/features/settings/service.ts:71`; seen on first boot |
| 13 | CI is red only because `upload-artifact` hits the account's storage quota on every run (`if: always()`). | **C** — fixed in patch | `.github/workflows/ci.yml:77-84` |
| 14 | Firebase's `>=24.12` engine warning: the `firebase` package is imported only by a `"use client"` component and is compiled into the browser bundle off-host. The server verifies tokens without the SDK. Node 22 on the server is not affected. | **C** | `src/components/client/firebase-google-button.tsx`; `src/lib/auth/firebase-token.ts` |
| 15 | No build or start lifecycle hooks; `cpanel.cjs` only does `prepare()` + listen. No build, migrate or seed runs at startup. | **C** | `package.json`, `cpanel.cjs` |
| 16 | The Prisma engine is generated for the build host (`debian-openssl-3.0.x`). CloudLinux needs `rhel-openssl-*`, so **`prisma generate` must run on GreenGeeks** after install. It needs outbound access to Prisma's engine CDN, which worked on 15 Dec. | **C** (engine target) / **L** (still reachable) | `prisma --version` in the stage |

## 3. Reproduction evidence

Non-root user, `ulimit -u 150` (Linux counts threads against RLIMIT_NPROC, like CloudLinux NPROC).
A large shared host was simulated by patching `os.cpus()` to 48 entries (inherited by the workers) and
setting Rayon/Tokio to 48. The peak is all of the user's threads, polled every 0.2 s.

| Run | Settings | Limit | Result | Peak threads |
|---|---|---|---|---|
| A | defaults, real 4 cores | none | pass | 111 |
| B | defaults, 48 cores reported | none | pass | **1,078** |
| C | defaults, 48 cores reported | 150 | **FAIL `EAGAIN`** | — |
| D | `NEXT_BUILD_CPUS=1`, Rayon 48 | 150 | pass | 99 |
| E | `NEXT_BUILD_CPUS=1 RAYON_NUM_THREADS=1 UV_THREADPOOL_SIZE=2` | 150 | pass, 69 pages | **45** |
| P | E settings, with the patch below | 150 | pass | 45 |
| R2 | runtime, Tokio 48 | 150 | boots | 109 per process |
| R3 | runtime, `TOKIO_WORKER_THREADS=4` | 150 | boots | 19–25 per process |

Prebuilt-ZIP simulation (allowlist: `.next` minus `cache`, `public`, `prisma`, `package*.json`,
`cpanel.cjs`, `next.config.ts`; 35 MB before install), under the limit:
`npm ci --omit=dev` ✓ → `.bin/prisma` present, `tsx` absent → `prisma generate` ✓ →
`migrate status: up to date` ✓ → `node cpanel.cjs` → `/api/health` **200 `database: ok`**, `/` 200
`<title>Abundance Exchange`, compiled `/_next/static/chunks/*.js` 200.

Not reproduced: the real GreenGeeks core count, Passenger's instance count, CloudLinux memory (PMEM)
limits, the MariaDB version GreenGeeks actually runs, checkout, email delivery, uploads after a restart.
**I did not have the delivered ZIP** (`6deaad11…`), so I rebuilt an equivalent one. To verify the real
archive, supply its listing, `START-HERE-cPanel.txt` and `.next/server/app/robots.txt.body`.

## 4. Minimal patch (in the working tree, not committed)

1. **`next.config.ts`**: opt-in low-resource build. When `NEXT_BUILD_CPUS` is set: `cpus`, and
   webpack build worker / parallel compiles / parallel traces off. If it isn't set, behaviour is
   unchanged (`experimental: {}`).
2. **`src/app/api/health/route.ts`**: integration lookups can't throw. A DB outage returns JSON
   `503 {"status":"degraded","database":"unavailable"}` instead of a bare 500.
3. **`src/app/robots.ts`**: `dynamic = "force-dynamic"` so the `Sitemap:` URL follows runtime `APP_URL`.
4. **`.github/workflows/ci.yml`**: upload reports only on failure, `continue-on-error`.

Typecheck and lint pass. Verified: patched build under the 150 cap (run P); health 503 with the DB down
and 200 with it up; robots shows the runtime URL.

Recommended off-host build command (CI or any Linux box, Node 22.24.x):
```bash
NEXT_BUILD_CPUS=1 RAYON_NUM_THREADS=1 UV_THREADPOOL_SIZE=2 npm run build
```
The env vars are optional off-host. They are what makes an **emergency** on-host build possible, but
on-host builds are still not recommended (finding 5).

Optional next step (not done): add a CI job that runs the build and uploads the allowlisted archive and
its SHA-256 as a release artifact, so the ZIP comes from a reviewed commit and not from a laptop.

## 5. Staging runbook (cPanel, nothing live)

Preconditions: new subdomain (e.g. `staging.`), **new** Node 22 app root outside the live docroot,
**new** empty database and user (grant only on that DB). The live app, its Git checkout and its DB are
left alone.

1. **Build off-host** at the reviewed commit with the patch, and record the SHA-256.
   Before shipping, check `.next/BUILD_ID` exists and `.next/server/app/robots.txt.body` is absent
   (after the patch it is dynamic).
2. Upload and extract into `$STAGING_APP_ROOT`. Check the checksum. Startup file: `cpanel.cjs`.
   **Do not run `npm run build`.**
3. cPanel env (staging values only): `NODE_ENV=production`, `APP_URL=https://staging…`,
   `DATABASE_URL` (staging DB), `SESSION_SECRET` (≥32 chars), `CRON_SECRET` (≥16),
   `PAYMENT_PROVIDER=sandbox`, `SANDBOX_WEBHOOK_SECRET` (≥16), `ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION=true`,
   `EMAIL_PROVIDER=log`, `AI_PROVIDER=none`, **`TOKIO_WORKER_THREADS=2`**, **`UV_THREADPOOL_SIZE=2`**,
   and `UPLOAD_DIR` set to an absolute path inside the staging root.
4. In the app's virtualenv terminal (confirm the path first):
   ```bash
   cd "$STAGING_APP_ROOT" && test -f .next/BUILD_ID && test -f cpanel.cjs || exit 1
   npm ci            # dev deps included so tsx exists for the admin bootstrap; installs worked on 15 Dec
   ./node_modules/.bin/prisma generate
   echo "$DATABASE_URL" | sed 's#//[^@]*@#//***@#'   # confirm it is the STAGING db
   ./node_modules/.bin/prisma migrate deploy
   BOOTSTRAP_ADMIN_EMAIL=… BOOTSTRAP_ADMIN_NAME=… BOOTSTRAP_ADMIN_PASSWORD=… npm run db:bootstrap-admin
   ```
   (If cPanel only allows `--omit=dev`, everything works except the bootstrap. Install `tsx` at the
   locked version with `npm i --no-save tsx@4.23.15` just for that step.)
5. Restart **the staging app** from the cPanel UI. In cPanel → Resource Usage, record NPROC and memory
   before and after.
6. Checks: see §6.

## 6. Pass / fail criteria

| Check | Pass | Fail → action |
|---|---|---|
| DB engine | `SELECT VERSION();` ≥ MariaDB 10.5 (10.6/10.11 ideal) or MySQL 8 | < 10.5 → stop; `JSON_ARRAYAGG` migration will fail |
| Migrations | `migrate status` = up to date, 8 applied | failed migration → capture the error, `migrate resolve` only on staging |
| Health | `curl --fail-with-body $URL/api/health` → 200, `"database":"ok"` | 503 `degraded` → DB credentials, grants or host; **don't rebuild** |
| Real app served | HTML `<title>` contains *Abundance Exchange*, and a `/_next/static/…js` from that HTML → 200 | Node starter text → wrong app root or startup file |
| robots | `Sitemap:` shows the staging URL | other URL → patch #3 missing from the build |
| Resources | NPROC peak stays well under 150 (target < 60) for 15 min of browsing; no new faults | faults → lower `TOKIO_WORKER_THREADS` to 1, ask GreenGeeks how many Passenger instances run, stop |
| Functional | buyer / vendor / admin sign-in and role boundaries; CMS save and reopen; upload → restart → still renders; product → cart → sandbox order → status; queued notification visible in log | any failure → fix on staging before any cutover discussion |

Stripe test mode, webhooks, Connect payouts and real email are **separate** later steps with their own
test keys and endpoints. They are not covered by the sandbox gateway.

## 7. Rollback

Staging is additive, so rollback means: stop and delete the staging Node app, drop the staging DB and
user, remove the subdomain. Live is never touched.

For the later cutover (needs Ali/Carrie approval): keep the current app root, DB and DNS as they are;
deploy to a new app root; switch only the domain → app-root mapping; keep the previous mapping and a
DB dump from immediately before the switch. Rolling back means pointing the mapping back and restarting
the old app. If production migrations have run, restore the dump. Migrations are forward-only, so the
dump is required.
