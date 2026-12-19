import { need, nth } from "./util";
import type { WordGraph } from "./graph";
import { hazardBestPath } from "./hazard-search";
import { lockStep } from "./moves";
import type { BestRoute, BfsNode, HazardSpec, Word } from "./types";

/** True if some shortest start→goal route in `g` (length `d`) contains an add or remove, not only letter swaps. */
export function hasLengthChange(g: WordGraph, start: Word, goal: Word, d: number): boolean {
  const a = g.bfs(start),
    b = g.bfs(goal);
  for (const [w, x] of a) {
    const y = b.get(w);
    if (!y || x.d + y.d !== d) continue;
    for (const n of g.neighbors(w))
      if (n.length !== w.length && a.get(n)?.d === x.d + 1 && b.get(n)?.d === y.d - 1) return true;
  }
  return false;
}

/** Everyday-word neighbours of `w` in the known graph (0 if `w` isn't a known word). Memoised per graph. */
const degCache = new WeakMap<WordGraph, Map<Word, number>>();
export function knownDegree(known: WordGraph, w: Word): number {
  let m = degCache.get(known);
  if (!m) degCache.set(known, (m = new Map()));
  let d = m.get(w);
  if (d === undefined) m.set(w, (d = known.has(w) ? known.neighbors(w).length : 0));
  return d;
}

const rankCache = new WeakMap<WordGraph, Map<Word, number>>();
/** Word -> frequency rank (the KNOWN list order), as the app's scorecard uses it. */
export function knownRank(known: WordGraph): Map<Word, number> {
  let r = rankCache.get(known);
  if (!r) rankCache.set(known, (r = new Map([...known.words].map((w, i): [Word, number] => [w, i]))));
  return r;
}

/** Number of distinct shortest start→goal routes in `g` (0 if unreachable). */
export function countRoutes(g: WordGraph, start: Word, goal: Word): number {
  const a = g.bfs(start),
    b = g.bfs(goal),
    D = a.get(goal)?.d;
  if (D === undefined) return 0;
  const dist = (m: Map<Word, BfsNode>, w: Word) => need(m.get(w)).d;
  const on = [...a]
    .filter(([w, x]) => b.get(w) && x.d + dist(b, w) === D)
    .map(([w]) => w)
    .sort((p, q) => dist(a, p) - dist(a, q));
  const onS = new Set(on),
    n = new Map<Word, number>([[start, 1]]);
  for (const w of on) {
    if (w === start) continue;
    let c = 0;
    for (const p of g.neighbors(w)) if (onS.has(p) && dist(a, p) === dist(a, w) - 1) c += n.get(p) ?? 0;
    n.set(w, c);
  }
  return n.get(goal) ?? 0;
}

interface LockedState {
  w: Word;
  l: number;
  d: number;
  prev: LockedState | null;
}
export interface LockedRoute {
  d: number;
  path: Word[];
}

/**
 * BFS over (word, lock index) states. With `goal`, returns {d, path} for the shortest locked route (or null); without it,
 * returns Map word -> shortest locked distance (searching no deeper than maxD).
 */
export function lockedSearch(
  graph: WordGraph,
  start: Word,
  L: number,
  opts: { goal: Word; maxD?: number },
): LockedRoute | null;
export function lockedSearch(graph: WordGraph, start: Word, L: number, opts?: { maxD?: number }): Map<Word, number>;
export function lockedSearch(
  graph: WordGraph,
  start: Word,
  L: number,
  { goal = null, maxD = 99 }: { goal?: Word | null; maxD?: number } = {},
): LockedRoute | Map<Word, number> | null {
  const sk = (w: Word, l: number) => w + "|" + l,
    root: LockedState = { w: start, l: L, d: 0, prev: null };
  const seen = new Set([sk(start, L)]),
    q = [root],
    dist = new Map<Word, number>([[start, 0]]);
  for (let h = 0; h < q.length; h++) {
    const s = nth(q, h);
    if (s.d >= maxD) continue;
    for (const n of graph.neighbors(s.w))
      for (const l of lockStep(s.w, s.l, n)) {
        const k = sk(n, l);
        if (seen.has(k)) continue;
        seen.add(k);
        const o: LockedState = { w: n, l, d: s.d + 1, prev: s };
        q.push(o);
        if (!dist.has(n)) dist.set(n, o.d);
        if (n === goal) {
          const path: Word[] = [];
          for (let x: LockedState | null = o; x; x = x.prev) path.push(x.w);
          return { d: o.d, path: path.reverse() };
        }
      }
  }
  return goal ? null : dist;
}

interface RouteState {
  w: Word;
  l: number;
  d: number;
  c: number;
  prev: RouteState | null;
}

/**
 * The best route for the scorecard: always a true-minimum route over the full dictionary (nothing shorter exists), and among the
 * routes of that length, the one that leans hardest on everyday words. `rank` maps known words to their frequency rank; a word
 * not in it costs far more than any known one, so a route made only of known words wins whenever one exists, and ties go to the
 * more common words (then to whichever the search reached first, so the answer is deterministic). `lock` (Bunker) is the stuck
 * tile's index in `start`. Returns {path, locks} (locks[i] = the stuck tile's index in path[i]) or null.
 */
export function bestPath(
  graph: WordGraph,
  start: Word,
  goal: Word,
  { rank, lock = -1, hazards }: { rank: Map<Word, number>; lock?: number; hazards?: readonly HazardSpec[] },
): BestRoute | null {
  if (hazards?.length) return hazardBestPath(graph, start, goal, { hazards, rank });
  const bunker = lock >= 0,
    sk = (w: Word, l: number) => w + "|" + l;
  const SWAP = 0.15; // a small cost per letter swap: among equal routes, show the one that adds/removes letters
  const cost = (w: Word) => {
    const r = rank.get(w);
    return r !== undefined ? 1 + r / 1e5 : 1000;
  };
  const root: RouteState = { w: start, l: lock, d: 0, c: 0, prev: null };
  const seen = new Map<string, RouteState>([[sk(start, lock), root]]),
    q = [root];
  let best: RouteState | null = null,
    limit = Infinity;
  for (let h = 0; h < q.length; h++) {
    // BFS order: every state of layer d is settled before any of layer d+1 expands
    const s = nth(q, h);
    if (s.d >= limit) break;
    for (const n of graph.neighbors(s.w))
      for (const l of bunker ? lockStep(s.w, s.l, n) : [-1]) {
        const k = sk(n, l),
          c = s.c + (n === goal ? 0 : cost(n)) + (n.length === s.w.length ? SWAP : 0);
        const old = seen.get(k);
        if (!old) {
          const o: RouteState = { w: n, l, d: s.d + 1, c, prev: s };
          seen.set(k, o);
          q.push(o);
          if (n === goal) {
            limit = o.d;
            if (!best || c < best.c) best = o;
          }
        } else if (old.d === s.d + 1 && c < old.c) {
          old.c = c;
          old.prev = s;
          if (n === goal && (!best || c < best.c)) best = old;
        }
      }
  }
  if (!best) return null;
  const path: Word[] = [],
    locks: number[] = [];
  for (let x: RouteState | null = best; x; x = x.prev) {
    path.push(x.w);
    locks.push(x.l);
  }
  return { path: path.reverse(), locks: locks.reverse() };
}

/** A hint path from `from` to `goal`: everyday words if possible, else any word. */
export function hintPath(from: Word, goal: Word, friendly: WordGraph, full: WordGraph): Word[] | null {
  return (friendly.has(from) && friendly.shortestPath(from, goal)) || full.shortestPath(from, goal);
}
