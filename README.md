# Word Golf

A daily word game. You're given a start word and a goal word. Each move changes the
current word by exactly **one edit** (Levenshtein distance 1): swap a letter, add a letter,
or remove a letter. Every word along the way must be a real word. Reach the goal in as few
moves as you can. **Par** is the true minimum **+ 1**, so finding the shortest route beats par (a birdie).

```
farms → forms → form → worm → word → lord
```

## Bunker mode

A second daily puzzle. One tile of the start word is **stuck in the bunker**: it can't be swapped or removed, but you can
add letters on either side, so it slides along the word and ends up in the goal too. Switch with the Classic | Bunker pills in the header: animated, no page reload, and each mode keeps its in-progress game while you play the other
(`#bunker` / `#classic` in the URL; the last mode played is remembered). Each mode keeps its own streak and stats.

- `lockStep` / `checkBunkerMove` / `lockedSearch` / `dailyBunker` in `src/domain/`: the tile's index is tracked through every edit;
  par is the shortest *locked* route + 1, so it can't be beaten. Puzzles prefer starts where the bunker changes the route.
- The draft is empty like Classic: type the whole next word. On submit the move is checked against every position the tile could be in (an equal letter added beside it leaves two candidates), and the tile stays highlighted in the committed rows.
- `src/data/bunkers.ts` – pre-computed with Classic by `npm run build:daily` (400 days). Later dates compute at runtime.

## Undo and Restart (mulligans)

A tray above the keyboard holds **Undo** (take back the last stroke) and **Restart** (back to the tee word), plus a live chip: **✓ Clean** until the first one is used, then **Mulligan Used** (never a count).
Both are two-tap: the first tap arms the button (**Confirm**, red, 3 s) and the second does it; a stroke, a mode flip or arming the other button cancels it.
Both are free: the **score stands**, so streaks, stats and par are untouched. What changes is the record: the scorecard says `✓ Clean card` or `Mulligan Used`, the share text carries the same line, the share image gets a `MULLIGAN USED` line under the score line (clean runs are unchanged), and history marks those holes "mulligan".

- `state.tb` is the mulligan count (restarts + undos); the UI only shows used / not used, but the count is kept for later logging. It is saved with the game (`oea:game:*`, field `tb`) so a reload cannot launder a clean card. Bunker works because the lock list is reset with the path.
- The draft and flag rows glide to their new spots (`remount` in `src/ui/tray.ts`) rather than jumping. `restart` / `syncTray` hold the rest.

## Share card

The result dialog's **Share** button draws a 1080×1350 PNG scorecard (`src/ui/card.ts`, canvas, no dependencies): the verdict (gold-foil
birdie, silver par, bronze bogey, slate beyond) over the route as a golf-shot trace, one arc per edit (low bump-and-run = remove, medium = swap,
high lob = add), a ball per word, the flag at the goal, only the tee and pin words as tiles (Bunker mode turns the whole hill to sand), as large as fits so they read in a thumbnail; one pip per stroke in that edit's colour (gold swap, green add, red remove), the streak, and the game's link in a solid pill.
**It never draws the words in between**: that would leak the solution, so it shows no more than the emoji recap does.
The share text leads with the verdict, using the same names as the card (`scoreName`: "In the rough" from +4): `⛳ Word Golf #3 · Birdie −1`, `SLOT → LUNG`, the emoji recap in the same colours (🟡 swap, 🟢 add, 🔴 remove), `4 strokes · par 5` (+ `🔥 N-day streak` from 2 days), the clean-card / mulligan line, then the link (`shareUrl()` in `src/ui/result.ts`: this page, `#bunker` in Bunker mode, never a `?date=` query). It goes through the share sheet where files are supported, otherwise to the clipboard as an image, otherwise it downloads.

## Scorecard: best path

The win card shows a best route (one, even when several tie). `bestPath` in `src/domain/search.ts` searches over the full dictionary, so it is always a
true-minimum route, and among routes of that length picks the one with the fewest words outside the known (`FRIENDLY`) list, then the most common words.
Whenever a known-words-only route of minimum length exists, that is the one shown. It is built on first win (graph ~0.3 s) and cached per puzzle.

## Hosting and stats

Optional and off by default. A Cloudflare Worker + D1 database (`worker/`, same project as the site) can collect anonymous play events (counts and scores, never words or identity)
so you can see retention and difficulty; Cloudflare builds and serves the game straight from GitHub (`wrangler.jsonc`).
Players can switch stats off in Settings, and Do Not Track is honoured. Setup and the privacy statement: `docs/BACKEND.md`.

## Run

Vite + TypeScript. The production build is one self-contained `dist/index.html` (font inlined, no external requests).

```bash
npm install
npm run dev        # http://localhost:5173 with hot reload
npm run check      # type check, lint, formatting, logic + golden tests (the one command before a commit)
npm run test:e2e   # builds, then drives the real page in Chromium
npm run build      # dist/index.html
```

Open `/#classic&date=YYYY-MM-DD` (or `/?date=YYYY-MM-DD`) to play any past day's puzzle.

## How it works

- `src/domain/` – pure logic: one-edit check, word graph + BFS, seeded daily puzzle, move validation, share text.
- `src/ui/`, `src/state/`, `src/main.ts` – UI and streaks in `localStorage`. Updates the DOM surgically (persistent tile elements, no row rebuilds). See `CLAUDE.md` for the layout.
- `src/feedback/cues.ts` / `sounds.ts` / `haptics.ts` – feel layer (see **Sound and haptics** below).
- `src/feedback/fx.ts` – motion layer on the Web Animations API (transform/opacity only, FLIP glides, reduced-motion aware).
- `src/data/puzzles.ts` – pre-computed daily puzzles (`npm run build:daily`, 400 days from #1, built together with the Bunker table). Dates past the table fall back to
  computing at runtime after first paint. Re-run before it runs out.
- `src/data/words.js` – generated word lists (`npm i && npm run build:words`).
  - `DICTIONARY`: ~41k words (3–6 letters) accepted as moves.
  - `FRIENDLY` / `COMMON`: everyday words used to route puzzles and pick start/goal.
- Puzzles are deterministic from the local date (seeded RNG), so everyone gets the same one.
  The true minimum is 4–6 edits, computed over the full dictionary so nothing can beat it; par is that + 1 (`PAR_SLACK`), so the optimal route is a birdie.

Puzzle quality rules (`dailyPuzzle` / `dailyBunker`, enforced by the prebuilt-table test):
- Start and goal each need **2+ known-word neighbours** (`knownDegree`, `MIN_ENDS`), so the first and last moves always have a choice.
- No Classic par-7 with 2 or fewer shortest routes (`countRoutes`, `MAX_HARD_ROUTES`); no Bunker route that revisits a word (`meet>met>meet`).
- **No repeats for 30 days**: a start/goal word (a plural counts as the same word, `stem`) is never reused within `REPEAT_GAP` (30) days of its last use, across *both* modes. The builder keeps one history for Classic + Bunker (`contextFor`) and blocks those words; `test/unit/game.test.ts` checks the shipped tables. Beyond that, a word is the start or goal at most `MAX_USES` (3) times per mode.
- **Variety**: each day gathers up to `VARIETY_PICKS` (4) valid candidates and keeps the freshest by `varietyScore`: a different par from recent days, different word lengths, fresh first/last letters (vs the last ~4 days, both modes), a route mixing swaps/adds/removes whose dominant kind differs from yesterday, a word that grows or shrinks, and (Bunker) a different stuck-tile position. The seeded rng breaks near-ties, so it stays deterministic.
- Obscure words (`sen`, `wen`, `lire`…) live in `KNOWN_JUNK`: still accepted as moves, never on a best path.
- Already-played days are frozen: rebuild with `npm run build:daily -- --keep-through=YYYY-MM-DD` (currently 2026-12-16). Builds both tables in one pass.

Puzzle #1 is 2026-12-12. Known rough edge: the frequency list still lets a few names/abbreviations
through; extend `JUNK` in `scripts/build-words.ts` to prune them.

## Feel / performance notes

- Boot: puzzles are pre-computed and validation is a plain `Set` lookup, so the page is playable in ~100 ms (was ~1.1 s of
  blocked main thread building word graphs).
- Input: keyboard acts on `pointerdown`; the key cap sinks via a JS `.down` class (iOS delays `:active`); physical keys also press the on-screen key.
- Typing never rebuilds the row: letters pop in, neighbours glide (FLIP), removed letters shrink out.
- A stroke locks the dashed draft tiles into solid ones in place; the draft row slides down; HUD numbers roll and pips pop; wrong words wobble + haptic; winning does a tile wave, confetti and a result card.
- Round 2: draft tiles/label are *moved* into the committed row (same elements), keyboard slides away into a "Show scorecard" bar,
  touch key-preview bubble, culprit-tile jolt on bad words, par/bogey/worse win tiers, count-up stats + streak badge,
  skeleton while an un-prebuilt puzzle computes. Help and scorecard are native `<dialog>` modals (`openModal`/`closeModal` in `src/ui/modal.ts`).

## Sound and haptics

The game never plays a sound or vibrates directly. It fires a **cue** by event name, and a table decides what that feels like:

```js
import { cue, CUE } from "./feedback/cues";
cue(CUE.TILE_PLACE, { letter: "a" });          // options go to the sound: v (volume 0-1), delay (seconds), letter, tier, i, n …
```

- `src/feedback/cues.ts` – `CUE` (every game event) and `CUES`, the one table mapping each event to a `sound` and a `haptic`. Retune the game by editing a row.
- `src/feedback/sounds.ts` (voices in `voices.ts`, names in `sound-types.ts`) – `SOUND` (names) and `sounds`: ~30 synthesized voices (Web Audio, no files). `sounds.register(SOUND.CUP, (t, o, kit) => …)` swaps a voice;
  `sounds.registerSample(SOUND.CUP, "audio/cup.mp3")` swaps it for a recording. Everything pitched sits in D major pentatonic. Audio unlocks on the first tap or key,
  stops when the tab is hidden, and is switched by the Sound switch in the Settings dialog (`oea:sound`; Settings also holds the dark-mode switch).
- `src/feedback/haptics.ts` – `HAPTIC` (names) and `haptics`: vibrate patterns. `haptics.register(HAPTIC.REJECT, [30, 40, 30])` swaps one. Haptics are not affected by the sound button.
- `test/unit/feedback.test.ts` checks that every cue points at a sound and haptic that exist and that every sound is used.
- The full event list, with what each sound is meant to feel like, is `sound-plan/index.html`.
