import type { WordGraph } from "./graph";
import { editsBetween } from "./moves";
import type { BestRoute, HazardSpec, Word } from "./types";
import { nth } from "./util";

export interface Edge {
  readonly to: number;
  /** 0 = "~", 1 = "+", 2 = "-" */
  readonly kind: 0 | 1 | 2;
  readonly at: number;
}

export interface IndexedWords {
  readonly words: Word[];
  readonly ids: Map<Word, number>;
  readonly masks: Uint32Array;
  readonly edges: (Edge[] | undefined)[];
  readonly graph: WordGraph;
}

export interface CompiledHazards {
  readonly bunker: number;
  readonly waterMask: number;
  readonly doglegBit: number;
  readonly hot: number;
  readonly hotTurn: number;
  readonly noPutts: boolean;
  readonly cartPath: boolean;
}

export interface StepCtx {
  readonly ix: IndexedWords;
  readonly hz: CompiledHazards;
  readonly goalId: number;
}

const indexCache = new WeakMap<WordGraph, IndexedWords>();

export function wordLetterMask(w: string): number {
  let m = 0;
  for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97);
  return m;
}

export function getIndex(graph: WordGraph): IndexedWords {
  let hit = indexCache.get(graph);
  if (hit) return hit;
  const words = [...graph.words];
  const ids = new Map<Word, number>();
  const masks = new Uint32Array(words.length);
  for (let i = 0; i < words.length; i++) {
    const w = nth(words, i);
    ids.set(w, i);
    masks[i] = wordLetterMask(w);
  }
  hit = { words, ids, masks, edges: new Array<Edge[] | undefined>(words.length), graph };
  indexCache.set(graph, hit);
  return hit;
}

export function edgesOf(ix: IndexedWords, id: number): Edge[] {
  const cached = ix.edges[id];
  if (cached) return cached;
  const w = nth(ix.words, id);
  const out: Edge[] = [];
  for (const n of ix.graph.neighbors(w)) {
    const to = ix.ids.get(n);
    if (to === undefined) continue;
    for (const op of editsBetween(w, n)) {
      out.push({ to, kind: op.kind === "~" ? 0 : op.kind === "+" ? 1 : 2, at: op.at });
    }
  }
  ix.edges[id] = out;
  return out;
}

export function compileHazards(hazards: readonly HazardSpec[]): CompiledHazards {
  let bunker = -1,
    waterMask = 0,
    doglegBit = 0,
    hot = -1,
    hotTurn = 0,
    noPutts = false,
    cartPath = false;
  for (const h of hazards) {
    if (h.kind === "bunker") bunker = h.index;
    else if (h.kind === "water") waterMask |= wordLetterMask(h.letters);
    else if (h.kind === "dogleg") doglegBit = wordLetterMask(h.letter);
    else if (h.kind === "hot") {
      hot = h.index;
      hotTurn = h.turn;
    } else if (h.kind === "no_putts") noPutts = true;
    else if (h.kind === "cart_path") cartPath = true;
  }
  return { bunker, waterMask, doglegBit, hot, hotTurn, noPutts, cartPath };
}

function slide(idx: number, kind: 0 | 1 | 2, at: number): number {
  if (kind === 0) return at === idx ? -1 : idx;
  if (kind === 1) return at <= idx ? idx + 1 : idx;
  return at === idx ? -1 : at < idx ? idx - 1 : idx;
}

export function rootKeyOf(ix: IndexedWords, hz: CompiledHazards, startId: number): number {
  const sMask = ix.masks[startId] ?? 0;
  if (hz.waterMask && (sMask & hz.waterMask) !== 0) return -1;
  const lock0 = hz.bunker >= 0 ? hz.bunker : 6;
  const hot0 = hz.hot >= 0 ? hz.hot : 6;
  const hotRem0 = hz.hot >= 0 ? Math.min(7, hz.hotTurn) : 0;
  const dog0 = !hz.doglegBit || (sMask & hz.doglegBit) !== 0 ? 1 : 0;
  return startId | (lock0 << 16) | (hot0 << 19) | (hotRem0 << 22) | (dog0 << 25) | (6 << 26);
}

/** Zero-allocation state transition on a packed 29-bit Markov key. Returns -1 if illegal. */
export function stepKey(ctx: StepCtx, key: number, e: Edge): number {
  const { ix, hz, goalId } = ctx;
  const mask = ix.masks[e.to] ?? 0;
  if (hz.waterMask && (mask & hz.waterMask) !== 0) return -1;

  let lock = (key >>> 16) & 7;
  if (lock !== 6) {
    lock = slide(lock, e.kind, e.at);
    if (lock < 0) return -1;
  }

  let hot = (key >>> 19) & 7,
    hotRem = (key >>> 22) & 7;
  if (hotRem > 1) {
    hot = slide(hot, e.kind, e.at);
    if (hot < 0) return -1;
    hotRem--;
  } else if (hotRem === 1) {
    if (e.kind !== 0 || e.at !== hot) return -1;
    hot = 6;
    hotRem = 0;
  }

  const prevLast = (key >>> 26) & 7;
  let last = 6;
  if (hz.cartPath) {
    if (prevLast !== 6 && e.at === prevLast) return -1;
    last = e.at;
  }

  const prevDog = (key >>> 25) & 1;
  if (e.to === goalId && (hotRem > 0 || !prevDog || (hz.noPutts && e.kind === 0))) return -1;
  const dog = prevDog || (!hz.doglegBit || (mask & hz.doglegBit) !== 0 ? 1 : 0);
  return e.to | (lock << 16) | (hot << 19) | (hotRem << 22) | (dog << 25) | (last << 26);
}

/** Fast unweighted minimum distance under `hazards`, or -1 if unreachable within `maxD`. */
export function hazardMinDist(
  graph: WordGraph,
  start: Word,
  goal: Word,
  { hazards, maxD = 12 }: { hazards: readonly HazardSpec[]; maxD?: number },
): number {
  const ix = getIndex(graph);
  const startId = ix.ids.get(start),
    goalId = ix.ids.get(goal);
  if (startId === undefined || goalId === undefined) return -1;
  if (startId === goalId) return 0;
  const hz = compileHazards(hazards);
  const root = rootKeyOf(ix, hz, startId);
  if (root < 0) return -1;
  const ctx: StepCtx = { ix, hz, goalId };
  const seen = new Set<number>([root]);
  const qKey = [root],
    qD = [0];
  for (let h = 0; h < qKey.length; h++) {
    const key = qKey[h]!,
      d = qD[h]!;
    if (d >= maxD) break;
    for (const e of edgesOf(ix, key & 0xffff)) {
      const nKey = stepKey(ctx, key, e);
      if (nKey < 0) continue;
      if (e.to === goalId) return d + 1;
      if (!seen.has(nKey)) {
        seen.add(nKey);
        qKey.push(nKey);
        qD.push(d + 1);
      }
    }
  }
  return -1;
}

interface BfsState {
  key: number;
  d: number;
  c: number;
  prev: BfsState | null;
}

function hasVisited(s: BfsState, id: number): boolean {
  for (let p: BfsState | null = s; p; p = p.prev) if ((p.key & 0xffff) === id) return true;
  return false;
}

export interface HazardSearchOpts {
  hazards: readonly HazardSpec[];
  rank?: Map<Word, number>;
  maxD?: number;
}

/** Shortest-stroke route under stacked hazards, tie-broken by everyday `rank` and length-changing edits. */
export function hazardBestPath(
  graph: WordGraph,
  start: Word,
  goal: Word,
  { hazards, rank, maxD = 12 }: HazardSearchOpts,
): BestRoute | null {
  const ix = getIndex(graph);
  const startId = ix.ids.get(start),
    goalId = ix.ids.get(goal);
  if (startId === undefined || goalId === undefined) return null;
  const hz = compileHazards(hazards);
  const rootKey = rootKeyOf(ix, hz, startId);
  if (rootKey < 0) return null;
  const ctx: StepCtx = { ix, hz, goalId };
  const root: BfsState = { key: rootKey, d: 0, c: 0, prev: null };
  const seen = new Map<number, BfsState>([[rootKey, root]]);
  const q: BfsState[] = [root];
  const costOf = (id: number) => {
    if (!rank) return 1;
    const r = rank.get(nth(ix.words, id));
    return r !== undefined ? 1 + r / 1e5 : 1000;
  };

  let best: BfsState | null = null,
    limit = maxD;
  for (let h = 0; h < q.length; h++) {
    const s = nth(q, h);
    if (s.d >= limit) break;
    for (const e of edgesOf(ix, s.key & 0xffff)) {
      const nKey = stepKey(ctx, s.key, e);
      if (nKey < 0) continue;
      const c =
        s.c + (e.to === goalId ? 0 : costOf(e.to)) + (e.kind === 0 ? 0.15 : 0) + (hasVisited(s, e.to) ? 0.5 : 0);
      const old = seen.get(nKey);
      if (!old) {
        const o: BfsState = { key: nKey, d: s.d + 1, c, prev: s };
        seen.set(nKey, o);
        q.push(o);
        if (e.to === goalId) {
          limit = o.d;
          if (!best || c < best.c) best = o;
        }
      } else if (old.d === s.d + 1 && c < old.c) {
        old.c = c;
        old.prev = s;
        if (e.to === goalId && (!best || c < best.c)) best = old;
      }
    }
  }
  if (!best) return null;
  const path: Word[] = [],
    locks: number[] = [],
    hots: number[] = [];
  for (let x: BfsState | null = best; x; x = x.prev) {
    path.push(nth(ix.words, x.key & 0xffff));
    const l = (x.key >>> 16) & 7,
      ht = (x.key >>> 19) & 7;
    locks.push(l === 6 ? -1 : l);
    hots.push(ht === 6 ? -1 : ht);
  }
  return { path: path.reverse(), locks: locks.reverse(), hots: hots.reverse() };
}
