import type { WordGraph } from "./graph";
import { compileHazards, edgesOf, getIndex, hazardMinDist, rootKeyOf, stepKey, type StepCtx } from "./hazard-search";
import type { HazardSpec, Word } from "./types";

/** Count distinct optimal Markov-DAG routes for `start -> goal` under `hazards`. */
export function countHazardRoutes(graph: WordGraph, start: Word, goal: Word, hazards: readonly HazardSpec[]): number {
  const D = hazardMinDist(graph, start, goal, { hazards });
  if (D <= 0) return D === 0 ? 1 : 0;
  const ix = getIndex(graph);
  const startId = ix.ids.get(start)!,
    goalId = ix.ids.get(goal)!;
  const hz = compileHazards(hazards);
  const rootKey = rootKeyOf(ix, hz, startId);
  if (rootKey < 0) return 0;
  const ctx: StepCtx = { ix, hz, goalId };

  const depth = new Map<number, number>([[rootKey, 0]]);
  const ways = new Map<number, number>([[rootKey, 1]]);
  const goalKeys: number[] = [];
  const qKey = [rootKey];
  for (let h = 0; h < qKey.length; h++) {
    const key = qKey[h]!,
      d = depth.get(key)!;
    if (d >= D) break;
    const sw = ways.get(key) ?? 0;
    for (const e of edgesOf(ix, key & 0xffff)) {
      const nKey = stepKey(ctx, key, e);
      if (nKey < 0) continue;
      const oldD = depth.get(nKey);
      if (oldD === undefined) {
        depth.set(nKey, d + 1);
        ways.set(nKey, sw);
        qKey.push(nKey);
        if (e.to === goalId && d + 1 === D) goalKeys.push(nKey);
      } else if (oldD === d + 1) {
        ways.set(nKey, (ways.get(nKey) ?? 0) + sw);
      }
    }
  }
  let total = 0;
  for (const k of goalKeys) total += ways.get(k) ?? 0;
  return total;
}

function canReach(ctx: StepCtx, rootKey: number, remD: number): boolean {
  if (remD <= 0) return false;
  const seen = new Set<number>([rootKey]);
  const qKey = [rootKey],
    qD = [0];
  for (let h = 0; h < qKey.length; h++) {
    const key = qKey[h]!,
      d = qD[h]!;
    if (d >= remD) break;
    for (const e of edgesOf(ctx.ix, key & 0xffff)) {
      const nKey = stepKey(ctx, key, e);
      if (nKey < 0) continue;
      if (e.to === ctx.goalId) return true;
      if (!seen.has(nKey)) {
        seen.add(nKey);
        qKey.push(nKey);
        qD.push(d + 1);
      }
    }
  }
  return false;
}

/** Check Hot Tile turn-X trap freedom & count distinct viable opening/closing moves in `graph`. */
export function inspectHazardPlayability(
  graph: WordGraph,
  start: Word,
  goal: Word,
  opts: { hazards: readonly HazardSpec[]; maxD: number },
): { openings: number; closings: number; hotTrapFree: boolean } {
  const { hazards, maxD } = opts;
  const ix = getIndex(graph);
  const startId = ix.ids.get(start),
    goalId = ix.ids.get(goal);
  if (startId === undefined || goalId === undefined) return { openings: 0, closings: 0, hotTrapFree: false };
  const hz = compileHazards(hazards);
  const rootKey = rootKeyOf(ix, hz, startId);
  if (rootKey < 0) return { openings: 0, closings: 0, hotTrapFree: false };
  const ctx: StepCtx = { ix, hz, goalId };

  const openingWords = new Set<number>();
  const d1Keys: number[] = [];
  for (const e of edgesOf(ix, startId)) {
    const nKey = stepKey(ctx, rootKey, e);
    if (nKey < 0) continue;
    d1Keys.push(nKey);
    if (e.to === goalId || canReach(ctx, nKey, maxD - 1)) openingWords.add(e.to);
  }

  let hotTrapFree = true;
  if (hz.hot >= 0) {
    if (hz.hotTurn === 2) {
      hotTrapFree =
        d1Keys.length > 0 && d1Keys.every((k1) => edgesOf(ix, k1 & 0xffff).some((e) => stepKey(ctx, k1, e) >= 0));
    } else {
      const d2Keys: number[] = [];
      for (const k1 of d1Keys) {
        for (const e of edgesOf(ix, k1 & 0xffff)) {
          const k2 = stepKey(ctx, k1, e);
          if (k2 >= 0) d2Keys.push(k2);
        }
      }
      const okCount = d2Keys.filter((k2) => edgesOf(ix, k2 & 0xffff).some((e) => stepKey(ctx, k2, e) >= 0)).length;
      hotTrapFree = d2Keys.length > 0 && okCount / d2Keys.length >= 0.85;
    }
  }

  const seen = new Set<number>([rootKey]);
  const qKey = [rootKey],
    qD = [0];
  const closingWords = new Set<number>();
  const closeLimit = Math.max(1, maxD - 1);
  for (let h = 0; h < qKey.length; h++) {
    const key = qKey[h]!,
      d = qD[h]!;
    if (d >= closeLimit) break;
    const id = key & 0xffff;
    for (const e of edgesOf(ix, id)) {
      const nKey = stepKey(ctx, key, e);
      if (nKey < 0) continue;
      if (e.to === goalId) {
        closingWords.add(id);
        continue;
      }
      if (!seen.has(nKey)) {
        seen.add(nKey);
        qKey.push(nKey);
        qD.push(d + 1);
      }
    }
  }

  return { openings: openingWords.size, closings: closingWords.size, hotTrapFree };
}
