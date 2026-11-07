# Carrie MySQL handoff

Production database ownership stays with Carrie (GreenGeeks MySQL or equivalent). This app no longer requires PostgreSQL.

## What Carrie needs to create

In GreenGeeks (cPanel → MySQL Databases):

1. A MySQL 8 database (utf8mb4).
2. A database user with full privileges on that database.
3. Note: host (often `localhost` on GG Node, or the remote MySQL hostname GG support provides), database name, username, password.

Remote connections from another host (e.g. Render web service → GG MySQL) are allowed per GreenGeeks support; Carrie may need to enable remote MySQL / whitelist the app host IP.

## `DATABASE_URL` shape

```
mysql://USER:PASSWORD@HOST:3306/DATABASE_NAME
```

Example (placeholders only):

```
mysql://carrie_app:REDACTED@127.0.0.1:3306/carrie_marketplace
```

URL-encode special characters in the password (`@`, `#`, `/`, etc.).

## Deploy notes

1. Set `DATABASE_URL` on the Node host (GreenGeeks “Setup Node App”, or Carrie’s Render web service).
2. Run `npx prisma migrate deploy` then start the app (`npm start` honours `PORT`).
3. First empty DB: optional demo seed with `SEED_ALLOW_PRODUCTION=1` only for throwaway staging — not for real customer data.
4. Confirm `GET /api/health` shows `"database":"ok"`.

## What we do **not** need from Carrie

- FTP passwords in git or chat commits
- Shared PostgreSQL (GG does not offer managed Postgres for this stack)
- Dual-running Postgres + MySQL

## Fallback hosting

If GreenGeeks Node cannot run Next.js 15 reliably: keep the web app on Carrie-owned Render (or similar) and point `DATABASE_URL` at Carrie GreenGeeks MySQL.
