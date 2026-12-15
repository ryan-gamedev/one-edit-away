// Frozen snapshot of puzzle generation, so a refactor can prove it changed nothing.
//   node test/golden/generate.js --write   regenerate golden.json (only on purpose: this changes shipped puzzles)
// Three parts: runtime generation with no history (what the browser does for dates outside the prebuilt tables),
// a short stateful replay of build-daily (history, use counts and the "taken" set carried across days), and scorecard routes.
import { writeFileSync } from "node:fs";
import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "../../data/words.js";
import {
  WordGraph,
  dailyPuzzle,
  dailyBunker,
  contextFor,
  bestPath,
  knownRank,
  puzzleNumber,
  EPOCH,
} from "../../src/game.js";

const RUNTIME_DAYS = 24,
  REPLAY_DAYS = 3;

const dayAfter = (key, n) => {
  const d = new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function generate() {
  const full = new WordGraph(DICTIONARY),
    friendly = new WordGraph(FRIENDLY),
    known = new WordGraph(KNOWN),
    rank = knownRank(known);

  const runtime = {};
  for (let i = 0; i < RUNTIME_DAYS; i++) {
    const key = dayAfter("2027-02-01", i * 3);
    runtime[key] = {
      classic: dailyPuzzle(key, friendly, COMMON, full, known),
      bunker: dailyBunker(key, friendly, COMMON, full, new Set(), known),
    };
  }

  const replay = {},
    hist = [],
    uses = new Map(),
    taken = new Set();
  const bump = (a, b) => {
    for (const w of [a, b]) uses.set(w, (uses.get(w) ?? 0) + 1);
  };
  for (let i = 0; i < REPLAY_DAYS; i++) {
    const key = dayAfter(EPOCH, i),
      day = puzzleNumber(key);
    const c = dailyPuzzle(key, friendly, COMMON, full, known, uses, contextFor(hist, day));
    hist.push(c.profile);
    bump(c.start, c.goal);
    const b = dailyBunker(key, friendly, COMMON, full, taken, known, uses, contextFor(hist, day));
    hist.push(b.profile);
    bump(b.start, b.goal);
    taken.add(b.start + b.goal);
    replay[key] = { classic: c, bunker: b };
  }

  const routes = {};
  for (const [start, goal] of [
    ["slot", "lung"],
    ["swim", "fits"],
    ["forum", "tired"],
    ["modem", "farm"],
    ["think", "stop"],
  ])
    routes[`classic:${start}>${goal}`] = bestPath(full, start, goal, rank);
  for (const [start, goal, lock] of [["picks", "track", 2]])
    routes[`bunker:${start}>${goal}@${lock}`] = bestPath(full, start, goal, rank, lock);

  return JSON.parse(JSON.stringify({ runtime, replay, routes }));
}

if (process.argv.includes("--write")) {
  writeFileSync(new URL("./golden.json", import.meta.url), JSON.stringify(generate(), null, 1) + "\n");
  console.log("wrote test/golden/golden.json");
}
