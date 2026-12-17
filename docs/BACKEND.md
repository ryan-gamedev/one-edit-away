# Backend: anonymous play stats on Cloudflare

Every command here runs from the **project root**; none needs `cd worker`.

## What it records
Counts and scores only: `view`, `first_stroke`, `finish` (strokes, par, mulligans), `undo`, `restart`, `replay`, `share`,
with the mode, puzzle number, and a random per-device id. Never a word, a path, an IP address or an account.
Off unless a build sets `VITE_TELEMETRY_URL`; off for Do Not Track / Global Privacy Control; off with the Settings switch.

## One-time setup
1. Create a free Cloudflare account.
2. `npm run worker:install`
3. `npm run worker:login`
4. `npm run worker:db:create`, then paste the printed `database_id` into `worker/wrangler.toml`.
5. `npm run worker:db:init` (creates the `events` table).
6. `npm run worker:secret` (enter a long random string; it protects `/admin/summary`).
7. `npm run worker:deploy`, and note the Worker URL it prints.

## Ship the game with logging on
```bash
VITE_TELEMETRY_URL=https://<your-worker>.workers.dev/e npm run build
```
Upload `dist/index.html` to Cloudflare Pages. After the domain is attached, set `ALLOWED_ORIGIN` in `worker/wrangler.toml`
to `https://<your-domain>` and run `npm run worker:deploy` again. Add a Cloudflare rate-limiting rule on `POST /e`.

## Reading the data
`GET /admin/summary?days=30` with `Authorization: Bearer <ADMIN_TOKEN>`, or the SQL in `worker/queries.sql`.
