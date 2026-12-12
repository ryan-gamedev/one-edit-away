# Word Golf

A daily word game. You're given a start word and a goal word. Each move changes the
current word by exactly **one edit** (Levenshtein distance 1): swap a letter, add a letter,
or remove a letter. Every word along the way must be a real word. Reach the goal in as few
moves as you can; **par** is the true minimum.

```
farms → forms → form → worm → word → lord
```

## Run

Static site, no build step (ES modules need an HTTP server):

```bash
npm start        # http://localhost:8000
npm test         # logic tests
```

Open `/?date=YYYY-MM-DD` to play any day's puzzle.

## How it works

- `src/game.js` – pure logic: one-edit check, word graph + BFS, seeded daily puzzle, move validation, share text.
- `src/main.js` – UI, streaks in `localStorage`. Updates the DOM surgically (persistent tile elements, no row rebuilds).
- `src/fx.js` – motion layer on the Web Animations API (transform/opacity only, FLIP glides, reduced-motion aware).
- `data/puzzles.js` – pre-computed daily puzzles (`npm run build:puzzles`, 400 days from #1). Dates past the table fall back to
  computing at runtime after first paint. Re-run before it runs out.
- `data/words.js` – generated word lists (`npm i && npm run build:words`).
  - `DICTIONARY`: ~41k words (3–6 letters) accepted as moves.
  - `FRIENDLY` / `COMMON`: everyday words used to route puzzles and pick start/goal.
- Puzzles are deterministic from the local date (seeded RNG), so everyone gets the same one.
  Par is 4–6 edits, computed over the full dictionary so it can't be beaten.

Puzzle #1 is 2026-12-12. Known rough edge: the frequency list still lets a few names/abbreviations
through; extend `JUNK` in `scripts/build-words.mjs` to prune them.

## Feel / performance notes

- Boot: puzzles are pre-computed and validation is a plain `Set` lookup, so the page is playable in ~100 ms (was ~1.1 s of
  blocked main thread building word graphs).
- Input: keyboard acts on `pointerdown`; the key cap sinks via a JS `.down` class (iOS delays `:active`); physical keys also press the on-screen key.
- Typing never rebuilds the row: letters pop in, neighbours glide (FLIP), removed letters shrink out.
- A stroke locks the dashed draft tiles into solid ones in place; the draft row slides down; HUD numbers roll and pips pop; wrong words wobble + haptic; winning does a tile wave, confetti and a result card.
- Round 2: draft tiles/label are *moved* into the committed row (same elements), keyboard slides away into a "Show scorecard" bar,
  touch key-preview bubble, culprit-tile jolt on bad words, par/bogey/worse win tiers, count-up stats + streak badge,
  skeleton while an un-prebuilt puzzle computes. Help and scorecard are native `<dialog>` modals (`openModal`/`closeModal` in `main.js`).
