import { checkMove, editsBetween, slideIndex } from "./moves";
import type { WordGraph } from "./graph";
import type { AlignmentBranch, EditOp, HazardKind, HazardSpec, MoveResult, Puzzle, StepState, Word } from "./types";
import { need, nth } from "./util";

export const HAZARD_ORDER: readonly HazardKind[] = ["bunker", "water", "dogleg", "hot", "no_putts", "cart_path"];

const ORDER_INDEX: Record<HazardKind, number> = {
  bunker: 0,
  water: 1,
  dogleg: 2,
  hot: 3,
  no_putts: 4,
  cart_path: 5,
};

export interface MoveContext {
  readonly cur: Word;
  readonly goal: Word;
  readonly nextStroke: number;
  readonly state: StepState;
}

/** Sort hazards into canonical order (`b -> w -> d -> h -> n -> c`). */
export function canonicalHazards(hazards: readonly HazardSpec[]): HazardSpec[] {
  return [...hazards].sort((a, b) => ORDER_INDEX[a.kind] - ORDER_INDEX[b.kind]);
}

/** Compact `.`-separated spec string (`b1.weo.dk.h23.n.c`). */
export function encodeHazards(hazards: readonly HazardSpec[]): string {
  return canonicalHazards(hazards)
    .map((h) => {
      switch (h.kind) {
        case "bunker":
          return `b${h.index}${h.goalIndex !== undefined ? h.goalIndex : ""}`;
        case "water":
          return `w${[...new Set(h.letters)].sort().join("")}`;
        case "dogleg":
          return `d${h.letter}`;
        case "hot":
          return `h${h.index}${h.turn}`;
        case "no_putts":
          return "n";
        case "cart_path":
          return "c";
      }
    })
    .join(".");
}

/** Parse a compact `.`-separated spec string produced by `encodeHazards`. */
export function decodeHazards(spec: string): HazardSpec[] {
  if (!spec) return [];
  return spec.split(".").map((tok): HazardSpec => {
    const tag = tok[0];
    if (tag === "b") {
      const index = Number(tok[1]);
      const goalIndex = tok.length > 2 ? Number(tok[2]) : undefined;
      return goalIndex !== undefined ? { kind: "bunker", index, goalIndex } : { kind: "bunker", index };
    }
    if (tag === "w") return { kind: "water", letters: tok.slice(1) };
    if (tag === "d") return { kind: "dogleg", letter: tok.slice(1) };
    if (tag === "h") return { kind: "hot", index: Number(tok[1]), turn: Number(tok.slice(2)) };
    if (tag === "n") return { kind: "no_putts" };
    if (tag === "c") return { kind: "cart_path" };
    throw new Error(`Unknown hazard token: ${tok}`);
  });
}

type PuzzleLike = Pick<Puzzle, "bunker" | "lock" | "hazards">;

export function hazardsOf(p: PuzzleLike): readonly HazardSpec[] {
  if (p.hazards?.length) return p.hazards;
  if (p.bunker) return [{ kind: "bunker", index: need(p.lock, "bunker lock") }];
  return [];
}

export const bunkerHazard = (p: PuzzleLike) => hazardsOf(p).find((h) => h.kind === "bunker") ?? null;
export const waterHazard = (p: PuzzleLike) => hazardsOf(p).find((h) => h.kind === "water") ?? null;
export const doglegHazard = (p: PuzzleLike) => hazardsOf(p).find((h) => h.kind === "dogleg") ?? null;
export const hotHazard = (p: PuzzleLike) => hazardsOf(p).find((h) => h.kind === "hot") ?? null;
export const hasHazard = (p: PuzzleLike, kind: HazardKind): boolean => hazardsOf(p).some((h) => h.kind === kind);

export function startStepState(p: PuzzleLike): StepState {
  const b = bunkerHazard(p),
    h = hotHazard(p),
    d = doglegHazard(p);
  return {
    branches: [{ lock: b ? b.index : -1, hot: h ? h.index : -1, lastAt: -1 }],
    doglegMet: !d,
  };
}

export const locksOf = (s: StepState): number[] => [...new Set(s.branches.map((b) => b.lock).filter((i) => i >= 0))];
export const hotsOf = (s: StepState): number[] => [...new Set(s.branches.map((b) => b.hot).filter((i) => i >= 0))];

export function cartBlockedAt(s: StepState, active: boolean): number {
  if (!active || !s.branches.length) return -1;
  const first = nth(s.branches, 0).lastAt;
  if (first < 0) return -1;
  return s.branches.every((b) => b.lastAt === first) ? first : -1;
}

interface Pair {
  b: AlignmentBranch;
  op: EditOp;
}

function dedupeBranches(branches: AlignmentBranch[]): AlignmentBranch[] {
  const seen = new Set<string>(),
    out: AlignmentBranch[] = [];
  for (const b of branches) {
    const k = `${b.lock}|${b.hot}|${b.lastAt}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(b);
    }
  }
  return out;
}

function findByKind<K extends HazardKind>(
  hazards: readonly HazardSpec[],
  kind: K,
): Extract<HazardSpec, { kind: K }> | undefined {
  return hazards.find((h): h is Extract<HazardSpec, { kind: K }> => h.kind === kind);
}

/** Validate a move against a stack of hazards using joint `(lock, hot, lastAt)` alignment branches. */
export function evaluateMove(
  hazards: readonly HazardSpec[],
  ctx: MoveContext,
  rawNext: string,
  dict: Pick<WordGraph, "has">,
): MoveResult {
  const base = checkMove(ctx.cur, rawNext, dict);
  if (!base.ok) return base;
  const next = base.word;

  const water = findByKind(hazards, "water");
  if (water) {
    const at = [...next].findIndex((c) => water.letters.includes(c));
    if (at >= 0) {
      return {
        ok: false,
        code: "water_letter",
        reason: `Letter ${nth(next, at).toUpperCase()} is in the water`,
        culpritAt: at,
      };
    }
  }

  const bunker = findByKind(hazards, "bunker");
  const hot = findByKind(hazards, "hot");
  const cart = findByKind(hazards, "cart_path");
  const dogleg = findByKind(hazards, "dogleg");
  const noPutts = findByKind(hazards, "no_putts");

  const ops = editsBetween(ctx.cur, next);
  let pairs: Pair[] = ctx.state.branches.flatMap((b) => ops.map((op) => ({ b, op })));

  if (bunker) {
    pairs = pairs.flatMap((p) => {
      const lock = slideIndex(p.b.lock, p.op);
      return lock === null ? [] : [{ b: { ...p.b, lock }, op: p.op }];
    });
    if (!pairs.length) {
      return {
        ok: false,
        code: "bunker_letter",
        reason: "Cannot edit bunker letter",
        lock: true,
        lockAt: locksOf(ctx.state),
        culpritAt: -1,
      };
    }
  }

  if (hot && ctx.nextStroke <= hot.turn) {
    if (ctx.nextStroke < hot.turn) {
      pairs = pairs.flatMap((p) => {
        const nextHot = slideIndex(p.b.hot, p.op);
        return nextHot === null ? [] : [{ b: { ...p.b, hot: nextHot }, op: p.op }];
      });
      if (!pairs.length) {
        return {
          ok: false,
          code: "hot_early",
          reason: `Wait for stroke ${hot.turn} to swap hot letter`,
          lock: true,
          lockAt: hotsOf(ctx.state),
          culpritAt: -1,
        };
      }
    } else {
      pairs = pairs
        .filter((p) => p.op.kind === "~" && p.op.at === p.b.hot)
        .map((p) => ({ b: { ...p.b, hot: -1 }, op: p.op }));
      if (!pairs.length) {
        return {
          ok: false,
          code: "hot_missed",
          reason: "Swap the hot letter this stroke",
          lock: true,
          lockAt: hotsOf(ctx.state),
          culpritAt: -1,
        };
      }
    }
  }

  if (cart) {
    const blocked = cartBlockedAt(ctx.state, true);
    pairs = pairs
      .filter((p) => p.b.lastAt < 0 || p.op.at !== p.b.lastAt)
      .map((p) => ({ b: { ...p.b, lastAt: p.op.at }, op: p.op }));
    if (!pairs.length) {
      return next.length < ctx.cur.length
        ? {
            ok: false,
            code: "cart_path",
            reason: "Cart path — edit a different spot",
            culpritAt: -1,
            ...(blocked >= 0 ? { lockAt: [blocked] } : {}),
          }
        : {
            ok: false,
            code: "cart_path",
            reason: "Cart path — edit a different spot",
            ...(blocked >= 0 ? { culpritAt: blocked } : {}),
          };
    }
  }

  if (next === ctx.goal) {
    if (hot && ctx.nextStroke < hot.turn) {
      return {
        ok: false,
        code: "hot_early",
        reason: `Swap hot letter on stroke ${hot.turn} first`,
        lock: true,
        lockAt: hotsOf(ctx.state),
        culpritAt: -1,
      };
    }
    if (dogleg && !ctx.state.doglegMet) {
      return {
        ok: false,
        code: "dogleg_missed",
        reason: `Use letter ${dogleg.letter.toUpperCase()} before the pin`,
        culpritAt: -1,
      };
    }
    if (noPutts) {
      const nonSwaps = pairs.filter((p) => p.op.kind !== "~");
      if (!nonSwaps.length) {
        return {
          ok: false,
          code: "no_putts",
          reason: "No putts — add or remove to win",
          culpritAt: pairs[0]?.op.at ?? -1,
        };
      }
      pairs = nonSwaps;
    }
  }

  const branches = dedupeBranches(pairs.map((p) => p.b));
  const doglegMet = ctx.state.doglegMet || (dogleg ? next.includes(dogleg.letter) : true);
  const step: StepState = { branches, doglegMet };
  return { ok: true, word: next, locks: locksOf(step), step };
}

/** Replay `path` from `p.start` and return `{ locks, steps }`, or null if any stroke violates `p`'s rules. */
export function traceRound(
  p: Pick<Puzzle, "start" | "goal" | "bunker" | "lock" | "hazards">,
  path: readonly Word[],
  dict: Pick<WordGraph, "has"> = { has: () => true },
): { locks: number[][]; steps: StepState[] } | null {
  if (!path.length || path[0] !== p.start) return null;
  const hazards = hazardsOf(p);
  const s0 = startStepState(p);
  const locks: number[][] = hazards.some((h) => h.kind === "bunker") ? [locksOf(s0)] : [];
  const steps: StepState[] = [s0];
  let state = s0;
  for (let i = 1; i < path.length; i++) {
    const r = evaluateMove(hazards, { cur: nth(path, i - 1), goal: p.goal, nextStroke: i, state }, nth(path, i), dict);
    if (!r.ok || !r.step) return null;
    state = r.step;
    steps.push(state);
    if (r.locks && hazards.some((h) => h.kind === "bunker")) locks.push(r.locks);
  }
  return { locks, steps };
}
