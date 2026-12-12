# One Edit Away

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
- `src/main.js` – UI, per-day progress and streaks in `localStorage`.
- `data/words.js` – generated word lists (`npm i && npm run build:words`).
  - `DICTIONARY`: ~41k words (3–6 letters) accepted as moves.
  - `FRIENDLY` / `COMMON`: everyday words used to route puzzles and pick start/goal.
- Puzzles are deterministic from the local date (seeded RNG), so everyone gets the same one.
  Par is 4–6 edits, computed over the full dictionary so it can't be beaten.

Puzzle #1 is 2026-12-12. Known rough edge: the frequency list still lets a few names/abbreviations
through; extend `JUNK` in `scripts/build-words.mjs` to prune them.
