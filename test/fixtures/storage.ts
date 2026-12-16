// Hand-written localStorage contents, built from restore()/recordStats() in src/main.js (there is no real saved data to copy).
// The game under test runs on 2026-12-16 (puzzle #5): Classic block -> yarn (par 6).
export const DAY = "2026-12-16";

/** Classic, mid-game: two strokes played. */
export const savedClassicMid = {
  d: DAY,
  start: "block",
  goal: "yarn",
  path: ["block", "lock", "clock"],
  locks: [[-1], [-1], [-1]],
  done: false,
  tb: 0,
  stats: null,
};

/** Classic, mid-game with one mulligan already used, and no `locks` array (Classic does not need it). */
export const savedClassicMulligan = {
  d: DAY,
  start: "block",
  goal: "yarn",
  path: ["block", "lock"],
  done: false,
  tb: 2,
  stats: null,
};

/** A save for a different day: must be ignored. */
export const savedStaleDay = { ...savedClassicMid, d: "2026-12-15" };

/** Garbage: must be ignored without throwing. */
export const savedCorrupt = { d: DAY, start: "block", goal: "yarn", path: "block", done: false };

/** Stats in the original shape: no `birdies` or `perfect` keys yet. */
export const statsOld = { played: 3, streak: 2, best: 3, lastDay: "2026-12-15" };

/** Stats in the current shape. */
export const statsNew = { played: 5, streak: 1, best: 4, lastDay: "2026-12-15", perfect: 2, birdies: 1 };

export const history = [
  { d: "2026-12-14", m: "c", n: 3, s: 5, p: 5 },
  { d: "2026-12-15", m: "c", n: 4, s: 4, p: 6, t: 1 },
];
