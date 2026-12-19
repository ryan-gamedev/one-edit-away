import type { WordGraph } from "./graph";
import { cartBlockedAt, evaluateMove, hotsOf, locksOf, type MoveContext } from "./hazards";
import { editsBetween, lockStep } from "./moves";
import type { HazardKind, HazardSpec, StepState, Word } from "./types";
import { nth } from "./util";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

function findByKind<K extends HazardKind>(
  hazards: readonly HazardSpec[],
  kind: K,
): Extract<HazardSpec, { kind: K }> | undefined {
  return hazards.find((h): h is Extract<HazardSpec, { kind: K }> => h.kind === kind);
}

/** Return a nudge message if zero legal dictionary moves exist from `ctx`, else null. */
export function detectDeadEnd(
  ctx: MoveContext & { hazards: readonly HazardSpec[] },
  dict: Pick<WordGraph, "has">,
): string | null {
  const { cur, hazards } = ctx,
    n = cur.length;
  const test = (cand: Word) => cand !== cur && dict.has(cand) && evaluateMove(hazards, ctx, cand, dict).ok;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 26; c++) {
      const ch = nth(ALPHABET, c);
      if (ch !== cur[i] && test(cur.slice(0, i) + ch + cur.slice(i + 1))) return null;
    }
  }
  if (n < 6) {
    for (let i = 0; i <= n; i++) {
      for (let c = 0; c < 26; c++) {
        if (test(cur.slice(0, i) + nth(ALPHABET, c) + cur.slice(i))) return null;
      }
    }
  }
  if (n > 3) {
    for (let i = 0; i < n; i++) {
      if (test(cur.slice(0, i) + cur.slice(i + 1))) return null;
    }
  }
  const hot = findByKind(hazards, "hot");
  return hot && ctx.nextStroke === hot.turn
    ? "No swap for hot letter — tap Undo"
    : "No legal moves from here — tap Undo";
}

function projectTracked(cur: Word, draft: string, indices: number[]): Set<number> {
  const marks = new Set<number>();
  if (!draft) return marks;
  if (draft !== cur) {
    for (const idx of indices) for (const q of lockStep(cur, idx, draft)) marks.add(q);
  }
  if (!marks.size) {
    for (const idx of indices) {
      for (const q of [idx, idx - 1, idx + 1]) {
        if (draft[q] === cur[idx] && (q === idx || draft.length > idx)) {
          marks.add(q);
          break;
        }
      }
    }
  }
  return marks;
}

export interface DraftMarks {
  locks: Set<number>;
  hots: Map<number, string>;
  water: Set<number>;
  cartBlocked: number;
}

/** Live visual tile annotations for an in-progress draft word. */
export function draftMarks(opts: {
  cur: Word;
  draft: string;
  state: StepState;
  nextStroke: number;
  hazards: readonly HazardSpec[];
}): DraftMarks {
  const { cur, draft, state, nextStroke, hazards } = opts;
  const locks = findByKind(hazards, "bunker") ? projectTracked(cur, draft, locksOf(state)) : new Set<number>();
  const hots = new Map<number, string>();
  const hot = findByKind(hazards, "hot");
  if (hot && nextStroke <= hot.turn && draft) {
    const hs = hotsOf(state);
    const left = hot.turn - nextStroke;
    if (left === 0) {
      const ops = draft.length === cur.length ? editsBetween(cur, draft) : [];
      const swapped = ops.find((op) => op.kind === "~" && hs.includes(op.at));
      if (swapped) {
        hots.set(swapped.at, "✓");
      } else {
        for (const q of projectTracked(cur, draft, hs)) hots.set(q, "!");
      }
    } else {
      for (const q of projectTracked(cur, draft, hs)) hots.set(q, String(left));
    }
  }
  const water = new Set<number>();
  const w = findByKind(hazards, "water");
  if (w) {
    [...draft].forEach((c, i) => {
      if (w.letters.includes(c)) water.add(i);
    });
  }
  const cartBlocked = cartBlockedAt(state, !!findByKind(hazards, "cart_path"));
  return { locks, hots, water, cartBlocked };
}
