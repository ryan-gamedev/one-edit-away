# Word Golf (one-edit-away)

A daily word game: turn a start word into a goal word one edit at a time (swap, add or remove a letter; every step a real word).
Two modes: **Classic**, and **Bunker** (one tile is stuck and can only be built around). Par = shortest route + 1.
TypeScript (strict), built by Vite into one self-contained `dist/index.html`.

## Where things live
Layers, lowest first. A layer may import only from layers below it (ESLint enforces this):
`domain` ← `data` ← `state` / `puzzles` ← `ui` / `feedback` ← `main.ts`

- `src/domain/` – pure game logic, no DOM, no storage. Import from `./domain` (the barrel), not the files.
  `types` (Word, DayKey, Mode, Puzzle…), `graph` (WordGraph), `calendar` (dateKey, puzzleNumber), `rng`, `moves` (checkMove, lockStep),
  `search` (bestPath, lockedSearch), `scheduling` (variety, no-repeat), `generation` (dailyPuzzle, dailyBunker), `util` (`nth`, `need`), `scoring` (scoreName, shareText), `rules` (`Rules` per mode: classic, bunker; PuzzleRow), `game` (the `Game` union, `Action`, pure `reduce`, `tryMove`), `events` (the anonymous play events a game action causes; no words), `practice` (the tutorial's practice puzzles and coach).
- `src/data/` – `words.js` (+ hand-written `words.d.ts`), `puzzles.ts`, `bunkers.ts`: **generated, never hand-edit**.
- `src/state/` – `game-store` (the one store: `game()`, `dispatch`, `subscribe`), `store` (read helpers over it + UI flags `S`), `effects` (saving after actions), `launch` (URL → mode/day/flags), `storage` (localStorage), `stats`, `outbox` (batching queue) + `telemetry` (sends play events when `VITE_TELEMETRY_URL` is set; opt-out and Do Not Track honoured).
- `src/puzzles/` – `PuzzleSource` interface and `local-source` (prebuilt tables, then a live search). A backend would be a second source.
- `src/ui/` – DOM. One file per concern: `draft-row` (the row being typed), `stroke` (a move lands + celebration), `keyboard`, `mount`/`mode-switch` (boot and switching), `render` (game → screen subscriber), `panels`/`banner` (hud, tray, banner), `sound-effects` (game → cues),
  `result`, `share` + `card`, `card-kit`, `card-route` (scorecard image), `load` (puzzle loading + error view), `dom-ids` (generated), `help`, `history`, `archive`, `settings`, `practice` (the coached practice hole; a `practice` game is never saved or counted), `tray` (restart/undo), `modal`, `hud`, `row`, `dom` (`$`, `el`).
- `src/feedback/` – `cues` (event → sound + haptic table), `sounds` + `voices` + `sound-types`, `haptics`, `fx` (animation helpers).
- `src/main.ts` – wires the modules together; calls each module's `initX()` and the three `start…` subscribers.
- `scripts/` – `build-words.ts`, `build-daily.ts` (run with tsx; they regenerate `src/data/`), `build-og.ts` (the preview image), `build-site.ts` (assembles `pages-dist/`, which `wrangler.jsonc` serves), `social-tags.ts` (link-preview tags).
- `worker/` – the Worker that stores the events in D1 (`schema.ts` creates the table; `validate.ts` is pure and tested from the main suite; own `package.json` only for its type-check). `site/` – static files served beside the game (`og.png`, `_headers`, `dashboard.html` = the token-gated stats page at `/dashboard`). `wrangler.jsonc` ties game + Worker into one Cloudflare project. See `docs/BACKEND.md`.
- `test/` – `unit/` (Vitest), `golden/` (frozen puzzle output + time-zone checks), `e2e/` (Playwright against the built file), `fixtures/` (saved-data samples).

## Commands
- `npm run dev` – Vite dev server
- `npm run check` – typecheck, lint, formatting, unit + golden tests (about 1 minute); run before every commit
- `npm run test:e2e` – builds, then drives the built page in Chromium (about 15 seconds)
- `npm run build` – single-file `dist/index.html`
- `npm run build:site` – build plus `pages-dist/` (`SITE_URL=https://…` adds link-preview tags; `VITE_TELEMETRY_URL=…` turns logging on). `npm run build:cloudflare` is what Cloudflare's Git build runs; `npm run deploy` does it from a terminal.

## Rules
- Puzzle generation must stay deterministic, including the order the seeded RNG is consumed. `test/golden/golden.json` freezes it; regenerate only on purpose (`npx tsx test/golden/generate.ts --write`) because it changes shipped puzzles.
- No DOM, `localStorage` or `Date.now()` in `src/domain/`.
- Named exports only. No `any`. Files under 300 lines, lines under 120 columns (Prettier formats; ESLint warns).
- Game state changes only through `dispatch(action)` into the reducer in `domain/game.ts`. Views read it (`game()`, `live()`, helpers in `state/store.ts`) and never assign to it. State used by one UI module stays private to it.
- Never ask which mode it is. Put the difference on the `Rules` object (`domain/rules.ts`) and call it (`rules().tracksLock`, `rules().checkMove`). A `Record<Mode, …>` is fine where a table is needed: the compiler lists missing modes.
- Element ids are typed: `$("id")` only accepts ids in `index.html` (or created at runtime). After changing an id run `npm run build:ids`; a test fails if `src/ui/dom-ids.ts` is stale.
- Tests are TypeScript. `npm run typecheck` checks `src` and `test/` (the latter with `noUncheckedIndexedAccess` off).
- Saved-game format changes must stay readable by old saves (see `test/fixtures/storage.ts`); saves are written with `v: 1`.
- Never hand-edit `src/data/`.
- Telemetry carries counts and scores only: never a word, a path or anything identifying. Keep it off by default, keep the opt-out, and keep `EVENT_NAMES` in `domain/events.ts` in step with `worker/src/validate.ts` (a test checks).

## Gotchas
- Day keys are local-time `YYYY-MM-DD` (`dateKey`, branded `DayKey`); `puzzleNumber` and `build-daily` read them as UTC dates. Tests run under several time zones.
- Mode and date come from the URL **hash** (`#classic&date=2026-12-13`) because the hosted viewer passes only a hash. `?reset` / `#reset` turn saving off. Keep hash routing and the single-file build.
- `localStorage` can throw (private mode); every access is wrapped.
- The build is one self-contained file (font inlined, no external requests); a Vite plugin fails the build otherwise.
- Importing a module never touches the page. Each `ui/` module with listeners exports an `initX()`; `main.ts` calls them, so a new one must be called there. `startEffects`, `startFeedback` and `startViews` subscribe to the game, in that order: saving and stats first, then sounds, then the screen.
- Handlers only `dispatch`. The screen change for each action is in `ui/render.ts`, the sound in `ui/sound-effects.ts`, saving and the address bar in `state/effects.ts`.
