# Carrie Vendor Acquisition

Standalone AI Vendor Acquisition & Marketplace Growth Engine for [Carrie Marketplace](https://github.com/AliRazaHassan/carrie-marketplace).

Owns its own Next.js app, Prisma schema, Postgres database, and admin UI. Optional bridge to Carrie via `CARRIE_API_URL` / `CARRIE_API_TOKEN` (unused until configured).

## Stack

- Next.js 15 (App Router) · React 19 · Prisma · PostgreSQL · Zod · Vitest
- Bind: `0.0.0.0:$PORT` (see `npm start` / Render)

## Local setup

```bash
cp .env.example .env
# point DATABASE_URL at a Postgres instance
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Admin UI: `/login` → `/admin/acquisition`  
Public founding sellers: `/founding-sellers`  
Health: `/api/health`

## Deploy (Render)

1. Push this repo to GitHub.
2. In Render: **New → Blueprint** and select the repo (uses `render.yaml`), **or** create a Web Service + Postgres manually with the same build/start commands.
3. Set `ADMIN_PASSWORD` (and optionally `APP_URL`, OpenAI/Resend keys).
4. After deploy, sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

See `/cursor/stores/self/docs/vendor-acquisition-standalone-deploy.md` in the agent store for the current push/hosting status.

## Safety

- No silent live outreach: campaigns stay draft/pending until explicitly approved.
- Discovery/research uses SSRF-safe fetch; scores never invent positive evidence for unknown fields.
- Demo/admin passwords must be rotated before shared staging.
