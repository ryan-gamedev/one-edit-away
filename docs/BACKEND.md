# Hosting and anonymous stats on Cloudflare

One Cloudflare project (`one-edit-away`, config in `wrangler.jsonc`) serves the game **and** the stats endpoint on `wordgolf.app`.
The game is static files from `pages-dist/`; a small Worker (`worker/src/index.ts`) handles only `POST /e` and `GET /admin/summary`
and stores events in a D1 database. Same origin, so no CORS.

## Share links
The same Worker answers `GET /s/<code>` (a landing page showing the shared round, with a "Play" button) and `GET /s/<code>.png` (that round's link preview).
The code is the mode, puzzle number and each stroke's edit type, e.g. `c6-ssssa`: no words, nothing stored. See `src/domain/share-link.ts` and `worker/src/share/`.
The game only hands out these links when built with `VITE_SHARE_LINKS=1` (`build:cloudflare` sets it); other builds share the image card.
Previews are painted by a small purpose-built renderer (`worker/src/share/raster.ts`) to fit the Workers Free plan's 10 ms CPU limit: at 900x473, about 5 ms for a typical round on a desktop, more for very long rounds or a cold isolate. A general SVG renderer took 24-50 ms. The Worker does ten throwaway renders at startup, because a first render before V8 has warmed up takes ~38 ms. Images are cached after the first request. After changing the preview's text, run `npm run build:glyphs`.

## How everyone did
`GET /h?n=<puzzle>&mode=classic|bunker` returns `{total, counts}`: how many devices finished that live hole in each stroke count (each device's best). Counts only, cached for two minutes. The scorecard shows it only with 50+ players, and not at all when stats are off, opted out, Do Not Track, or the request fails. `/h` is in `run_worker_first` in `wrangler.jsonc`; no schema change.

## What it records
Counts and scores only: `view`, `first_stroke`, `finish` (strokes, par, mulligans), `undo`, `restart`, `replay`, `share`, `reject` (a reason code such as `not_in_list`),
with the mode, puzzle number, and a random per-device id. Never a word, a path, an IP address or an account.
Off in any build without `VITE_TELEMETRY_URL`; off for Do Not Track / Global Privacy Control; off with the Settings switch.

## Deploy: Cloudflare builds from GitHub (no terminal needed)
In the dashboard: Workers & Pages → Create → Import a repository → `ryan-gamedev/one-edit-away`.
- **Project name:** `one-edit-away` (must match `name` in `wrangler.jsonc`)
- **Build command:** `npm run build:cloudflare` (builds the game with link previews for `wordgolf.app` and logging pointed at `/e`)
- **Deploy command:** `npx wrangler deploy` (the default)
- **Production branch:** the branch you want live (`master` once this is merged)

The first deploy creates the D1 database (`word-golf`) automatically and attaches the custom domain `wordgolf.app`
(it must be a domain on the same Cloudflare account). The Worker creates its table on first use. Every push to the production branch redeploys.

Then add one secret for the dashboard: project → Settings → Variables and Secrets → add secret `ADMIN_TOKEN` (a long random string).

If the first deploy complains about the database: D1 → Create database `word-golf`, copy its id into `d1_databases` in `wrangler.jsonc`, and push.

## From a terminal (optional)
`npm run deploy` builds and deploys with your own `wrangler login`; `npm run secret` sets `ADMIN_TOKEN`.

## Reading the data
Open **`https://wordgolf.app/dashboard`** and enter your `ADMIN_TOKEN` (kept in that browser only). It shows players, finish rate, average strokes vs par,
share rate, next-day and week-later return, a daily chart (with a table view), per-puzzle difficulty and feature use. The page itself holds no data.

Or read the raw numbers:
`GET https://wordgolf.app/admin/summary?days=30` with `Authorization: Bearer <ADMIN_TOKEN>`, or run the SQL in
`worker/queries.sql` from the D1 console (dashboard → Storage & Databases → D1 → `word-golf` → Console).

## Before you rely on it
- Add a rate-limiting rule on `POST /e` (dashboard → Security → WAF → Rate limiting rules).
- `ALLOWED_ORIGIN` in `wrangler.jsonc` refuses browsers posting from other origins (including the `*.workers.dev` preview address).
