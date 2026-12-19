// Precomputes the 18-hole Back 9 course (2 to 5 stacked hazards per hole) into src/data/back9.ts.
// Uses a single-source BFS sweep on `friendly` per (start, hazards) to find all valid goals in one pass.
// Usage: npm run build:back9
import { writeFileSync } from "node:fs";
import { COMMON, DICTIONARY, FRIENDLY, KNOWN } from "../src/data/words";
import {
  WordGraph,
  canonicalHazards,
  compileHazards,
  countHazardRoutes,
  edgesOf,
  encodeHazards,
  getIndex,
  hashString,
  hazardBestPath,
  hazardMinDist,
  inspectHazardPlayability,
  knownRank,
  mulberry32,
  nth,
  rootKeyOf,
  stem,
  stepKey,
  traceRound,
  type BfsNode,
  type HazardKind,
  type HazardSpec,
  type StepCtx,
  type Word,
} from "../src/domain";

const BLUEPRINT: readonly (readonly HazardKind[])[] = [
  // Holes 1-5: 2 rules
  ["water", "no_putts"],
  ["dogleg", "cart_path"],
  ["hot", "water"],
  ["bunker", "dogleg"],
  ["hot", "no_putts"],
  // Holes 6-11: 3 rules
  ["bunker", "water", "cart_path"],
  ["dogleg", "hot", "no_putts"],
  ["water", "dogleg", "cart_path"],
  ["bunker", "hot", "water"],
  ["bunker", "no_putts", "cart_path"],
  ["water", "hot", "cart_path"],
  // Holes 12-15: 4 rules
  ["bunker", "water", "dogleg", "no_putts"],
  ["water", "dogleg", "hot", "cart_path"],
  ["bunker", "dogleg", "no_putts", "cart_path"],
  ["bunker", "water", "hot", "no_putts"],
  // Holes 16-18: 5 rules
  ["bunker", "water", "dogleg", "no_putts", "cart_path"],
  ["water", "dogleg", "hot", "no_putts", "cart_path"],
  ["bunker", "water", "dogleg", "hot", "no_putts"],
];

const full = new WordGraph(DICTIONARY);
const friendly = new WordGraph(FRIENDLY);
const known = new WordGraph(KNOWN);
const rank = knownRank(known);
const commonSet = new Set<Word>(COMMON);
const friendlyIx = getIndex(friendly);
const bfsCache = new Map<Word, Map<Word, BfsNode>>();
const knownNeighborStats = new Map<Word, { hasSwap: boolean; nonSwap: number }>();

const friendlyBfs = (w: Word) => {
  let hit = bfsCache.get(w);
  if (!hit) bfsCache.set(w, (hit = friendly.bfs(w)));
  return hit;
};

function getKnownStats(w: Word): { hasSwap: boolean; nonSwap: number } {
  let hit = knownNeighborStats.get(w);
  if (!hit) {
    let hasSwap = false;
    let nonSwap = 0;
    for (const n of known.neighbors(w)) {
      if (n.length === w.length) hasSwap = true;
      else nonSwap++;
    }
    hit = { hasSwap, nonSwap };
    knownNeighborStats.set(w, hit);
  }
  return hit;
}

const DOGLEG_POOL = "cdfghklmprtvwybjn";
const WATER_POOL = "eariotnslcud";

function pick<T>(arr: readonly T[], rng: () => number): T {
  return nth(arr, Math.floor(rng() * arr.length));
}

function sampleHazards(kinds: readonly HazardKind[], start: Word, rng: () => number): HazardSpec[] | null {
  const partial: HazardSpec[] = [];
  let bunkerIdx = -1;
  let doglegCh = "";

  if (kinds.includes("bunker")) {
    if (start.length < 3) return null;
    bunkerIdx = 1 + Math.floor(rng() * (start.length - 2));
    partial.push({ kind: "bunker", index: bunkerIdx });
  }
  if (kinds.includes("hot")) {
    const cands: number[] = [];
    for (let i = 0; i < start.length; i++) if (i !== bunkerIdx) cands.push(i);
    if (!cands.length) return null;
    partial.push({ kind: "hot", index: pick(cands, rng), turn: rng() < 0.5 ? 2 : 3 });
  }
  if (kinds.includes("dogleg")) {
    const pool = [...DOGLEG_POOL].filter((c) => !start.includes(c));
    if (!pool.length) return null;
    doglegCh = pick(pool, rng);
    partial.push({ kind: "dogleg", letter: doglegCh });
  }
  if (kinds.includes("water")) {
    const pool = [...WATER_POOL].filter((c) => !start.includes(c) && c !== doglegCh);
    const want = kinds.length <= 2 ? 3 : 2;
    const picked: string[] = [];
    while (picked.length < want && pool.length) {
      const idx = Math.floor(rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0]!);
    }
    if (!picked.length) return null;
    partial.push({ kind: "water", letters: picked.sort().join("") });
  }
  if (kinds.includes("no_putts")) partial.push({ kind: "no_putts" });
  if (kinds.includes("cart_path")) partial.push({ kind: "cart_path" });
  return canonicalHazards(partial);
}

interface SweepOpts {
  minD: number;
  maxD: number;
  usedStems: Set<string>;
}

function sweepFriendlyGoals(start: Word, hazards: readonly HazardSpec[], opts: SweepOpts): Map<Word, number> {
  const reached = new Map<Word, number>();
  const startId = friendlyIx.ids.get(start);
  if (startId === undefined) return reached;
  const hz = compileHazards(hazards);
  const root = rootKeyOf(friendlyIx, hz, startId);
  if (root < 0) return reached;

  const ctx: StepCtx = { ix: friendlyIx, hz, goalId: -1 };
  const seen = new Set<number>([root]);
  const qKey = [root],
    qD = [0];
  const sStem = stem(start),
    sPlural = /s$/.test(start);

  for (let h = 0; h < qKey.length; h++) {
    const key = qKey[h]!,
      d = qD[h]!;
    if (d >= opts.maxD) break;
    const dogReady = ((key >>> 25) & 1) === 1;
    const nd = d + 1;
    for (const e of edgesOf(friendlyIx, key & 0xffff)) {
      const nKey = stepKey(ctx, key, e);
      if (nKey < 0) continue;
      if (!seen.has(nKey)) {
        seen.add(nKey);
        qKey.push(nKey);
        qD.push(nd);
      }
      if (nd < opts.minD || !dogReady || ((nKey >>> 22) & 7) !== 0) continue;
      const w = nth(friendlyIx.words, e.to);
      if (reached.has(w) || !commonSet.has(w)) continue;
      if (opts.usedStems.has(stem(w)) || stem(w) === sStem || (sPlural && /s$/.test(w))) continue;
      if (hz.doglegBit && ((friendlyIx.masks[e.to] ?? 0) & hz.doglegBit) !== 0) continue;
      if (hz.noPutts && (e.kind === 0 || !getKnownStats(w).hasSwap || getKnownStats(w).nonSwap < 2)) continue;
      if (hz.bunker >= 0) {
        const endLock = (nKey >>> 16) & 7;
        if (endLock <= 0 || endLock >= w.length - 1) continue;
      }
      reached.set(w, nd);
    }
  }
  return reached;
}

interface AblationOpts {
  start: Word;
  goal: Word;
  hazards: readonly HazardSpec[];
  d: number;
  getBaseRoutes: () => number;
}

function passesAblation(graph: WordGraph, { start, goal, hazards, d, getBaseRoutes }: AblationOpts): boolean {
  for (let i = 0; i < hazards.length; i++) {
    const without = hazards.filter((_, idx) => idx !== i);
    if (hazardMinDist(graph, start, goal, { hazards: without, maxD: d - 1 }) >= 0) continue;
    const ab = hazardBestPath(graph, start, goal, { hazards: without, rank, maxD: d });
    if (!ab) return false;
    const blockedPreferred = traceRound({ start, goal, hazards }, ab.path) === null;
    if (blockedPreferred) continue;
    if (countHazardRoutes(known, start, goal, without) > getBaseRoutes()) continue;
    return false;
  }
  return true;
}

function buildHole(holeNum: number, kinds: readonly HazardKind[], usedStems: Set<string>): string {
  const rng = mulberry32(hashString(`one-edit-away:back9:v1:${holeNum}`));
  const minD = 4;
  const maxD = kinds.length <= 2 ? 6 : kinds.length === 3 ? 7 : 8;
  const maxSweeps = 3000;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    const startPool = sweep < 2000 ? COMMON : FRIENDLY;
    const start = pick(startPool, rng);
    if (usedStems.has(stem(start))) continue;

    const hazards = sampleHazards(kinds, start, rng);
    if (!hazards) continue;

    const reached = sweepFriendlyGoals(start, hazards, { minD, maxD, usedStems });
    if (!reached.size) continue;

    const free = friendlyBfs(start);
    const lengthened: Word[] = [],
      other: Word[] = [];
    for (const [w, fd] of reached) {
      if (fd > (free.get(w)?.d ?? 0)) lengthened.push(w);
      else other.push(w);
    }
    // Shuffle within priority buckets using rng and sample up to 12 candidates
    const cands: Word[] = [];
    for (const bucket of [lengthened, other]) {
      for (let i = bucket.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bucket[i], bucket[j]] = [bucket[j]!, bucket[i]!];
      }
      for (const w of bucket) if (cands.length < 12) cands.push(w);
    }

    for (const goal of cands) {
      const d = hazardMinDist(known, start, goal, { hazards, maxD });
      if (d < minD) continue;

      const knownRoute = hazardBestPath(known, start, goal, { hazards, rank, maxD: d });
      if (!knownRoute || knownRoute.path.length - 1 !== d) continue;
      if (new Set(knownRoute.path).size !== knownRoute.path.length) continue;
      if (!knownRoute.path.some((w, i) => i > 0 && w.length !== nth(knownRoute.path, i - 1).length)) continue;

      const bunker = hazards.find((h) => h.kind === "bunker");
      if (bunker) {
        const endLock = knownRoute.locks.at(-1) ?? -1;
        if (endLock <= 0 || endLock >= goal.length - 1) continue;
      }

      const play = inspectHazardPlayability(known, start, goal, { hazards, maxD: d + 2 });
      if (play.openings < 2 || play.closings < 2 || !play.hotTrapFree) continue;

      let cachedRoutes: number | null = null;
      const getBaseRoutes = () => (cachedRoutes ??= countHazardRoutes(known, start, goal, hazards));
      if (d >= 6 && kinds.length <= 3 && getBaseRoutes() < 3) continue;
      if (!passesAblation(known, { start, goal, hazards, d, getBaseRoutes })) continue;

      // Verify exact parity & ablation on the full 41k dictionary.
      if (hazardMinDist(full, start, goal, { hazards, maxD: d - 1 }) >= 0) continue;
      const fullRoute = hazardBestPath(full, start, goal, { hazards, rank, maxD: d });
      if (!fullRoute || fullRoute.path.length - 1 !== d) continue;
      if (bunker) {
        const endLock = fullRoute.locks.at(-1) ?? -1;
        if (endLock <= 0 || endLock >= goal.length - 1) continue;
      }
      if (!passesAblation(full, { start, goal, hazards, d, getBaseRoutes })) continue;

      const finalHazards = hazards.map((h): HazardSpec => {
        if (h.kind !== "bunker") return h;
        const ch = nth(start, h.index);
        const count = [...goal].filter((c) => c === ch).length;
        if (count <= 1) return h;
        return { ...h, goalIndex: fullRoute.locks.at(-1) };
      });

      usedStems.add(stem(start));
      usedStems.add(stem(goal));
      const par = d + 1;
      const spec = encodeHazards(finalHazards);
      console.error(
        `Hole #${holeNum} (${kinds.length} rules, sweep ${sweep + 1}): ${start} -> ${goal} (par ${par}, ${spec}) | ${knownRoute.path.join(" -> ")}`,
      );
      return `${start} ${goal} ${par} ${spec}`;
    }
  }
  throw new Error(`No valid Back 9 puzzle found for hole #${holeNum} (${kinds.join(",")})`);
}

const usedStems = new Set<string>();
const entries = BLUEPRINT.map((kinds, i) => buildHole(i + 1, kinds, usedStems));

writeFileSync(
  new URL("../src/data/back9.ts", import.meta.url),
  `// generated by scripts/build-back9.ts — never hand-edit. Entry i is Hole #(i+1): "start goal par spec".\nexport const BACK9_TABLE: readonly string[] = ${JSON.stringify(entries, null, 2)};\n`,
);
console.log(`wrote ${entries.length} Back 9 holes to src/data/back9.ts`);
