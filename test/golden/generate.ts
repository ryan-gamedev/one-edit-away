// Frozen snapshot of puzzle generation, so a refactor can prove it changed nothing.
//   tsx test/golden/generate.ts --write   regenerate golden.json (only on purpose: this changes shipped puzzles)
// Three parts: runtime generation with no history (what the browser does for dates outside the prebuilt tables),
// a short stateful replay of build-daily (history, use counts and the "taken" set carried across days), and scorecard routes.
import { writeFileSync } from "node:fs";
import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "../../src/data/words";
import {
  WordGraph,
  dailyPuzzle,
  dailyBunker,
  contextFor,
  bestPath,
  knownRank,
  puzzleNumber,
  EPOCH,
  type DayKey,
  type Profile,
} from "../../src/domain";

const RUNTIME_DAYS = 24,
  REPLAY_DAYS = 3;

const dayAfter = (key: string, n: number): DayKey => {
  const d = new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10) as DayKey;
};

export function generate() {
  const full = new WordGraph(DICTIONARY),
    friendly = new WordGraph(FRIENDLY),
    known = new WordGraph(KNOWN),
    rank = knownRank(known),
    words = { friendly, common: COMMON, full, known };

  const runtime: Record<string, unknown> = {};
  for (let i = 0; i < RUNTIME_DAYS; i++) {
    const key = dayAfter("2027-02-01", i * 3);
    runtime[key] = {
      classic: dailyPuzzle(key, words),
      bunker: dailyBunker(key, words),
    };
  }

  const replay: Record<string, unknown> = {},
    hist: Profile[] = [],
    uses = new Map<string, number>(),
    taken = new Set<string>();
  const bump = (a: string, b: string) => {
    for (const w of [a, b]) uses.set(w, (uses.get(w) ?? 0) + 1);
  };
  for (let i = 0; i < REPLAY_DAYS; i++) {
    const key = dayAfter(EPOCH, i),
      day = puzzleNumber(key);
    const c = dailyPuzzle(key, words, { uses, ctx: contextFor(hist, day) });
    hist.push(c.profile as Profile);
    bump(c.start, c.goal);
    const b = dailyBunker(key, words, { taken, uses, ctx: contextFor(hist, day) });
    hist.push(b.profile as Profile);
    bump(b.start, b.goal);
    taken.add(b.start + b.goal);
    replay[key] = { classic: c, bunker: b };
  }

  const routes: Record<string, unknown> = {};
  const classicRoutes: [string, string][] = [
    ["slot", "lung"],
    ["swim", "fits"],
    ["forum", "tired"],
    ["modem", "farm"],
    ["think", "stop"],
  ];
  for (const [start, goal] of classicRoutes) routes[`classic:${start}>${goal}`] = bestPath(full, start, goal, { rank });
  const bunkerRoutes: [string, string, number][] = [["picks", "track", 2]];
  for (const [start, goal, lock] of bunkerRoutes)
    routes[`bunker:${start}>${goal}@${lock}`] = bestPath(full, start, goal, { rank, lock });

  return JSON.parse(JSON.stringify({ runtime, replay, routes }));
}

if (process.argv.includes("--write")) {
  writeFileSync(new URL("./golden.json", import.meta.url), JSON.stringify(generate(), null, 1) + "\n");
  console.log("wrote test/golden/golden.json");
}
