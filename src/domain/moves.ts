import { isOneEdit, type WordGraph } from "./graph";
import type { MoveResult, Word } from "./types";

export const MINLEN = 3; // dictionary words are 3–6 letters

/** Validate a move (revisiting a word is allowed — it just costs another stroke); returns {ok:true, word} or {ok:false, reason}. */
export function checkMove(current: Word, next: string, graph: Pick<WordGraph, "has">): MoveResult {
  next = next.trim().toLowerCase();
  if (!next) return { ok: false, code: "empty", reason: "Type a word" };
  if (!/^[a-z]+$/.test(next)) return { ok: false, code: "not_letters", reason: "Letters only, please" };
  if (next.length < MINLEN) return { ok: false, code: "too_short", reason: "Needs at least 3 letters" };
  if (next === current) return { ok: false, code: "same_word", reason: "Try a different word" };
  if (!isOneEdit(current, next)) return { ok: false, code: "not_one_edit", reason: "Make just one edit" };
  if (!graph.has(next)) return { ok: false, code: "not_in_list", reason: "Not in our word list" };
  return { ok: true, word: next };
}

/** Where the locked tile can sit after moving cur -> next without touching the tile at index L (usually one index; two when an equal letter is inserted beside it). */
export function lockStep(cur: Word, L: number, next: Word): number[] {
  const out = new Set<number>(),
    n = cur.length;
  if (next.length === n) {
    let e = 0;
    while (e < n && cur[e] === next[e]) e++;
    if (e < n && e !== L && cur.slice(e + 1) === next.slice(e + 1)) out.add(L); // swap
  } else if (next.length === n + 1) {
    for (let p = 0; p <= n; p++) if (cur.slice(0, p) + next[p] + cur.slice(p) === next) out.add(p <= L ? L + 1 : L); // add
  } else if (next.length === n - 1) {
    for (let q = 0; q < n; q++) if (q !== L && cur.slice(0, q) + cur.slice(q + 1) === next) out.add(q < L ? L - 1 : L); // remove
  }
  return [...out];
}

/**
 * checkMove, plus: some edit from cur to next must leave the stuck tile alone. `Ls` = every index the tile could be at in `cur`
 * (usually one; two after an equal letter is added beside it). On success also returns `locks`: where it could be in `next`.
 */
export function checkBunkerMove(cur: Word, Ls: number[], next: string, graph: Pick<WordGraph, "has">): MoveResult {
  const r = checkMove(cur, next, graph);
  if (!r.ok) return r;
  const locks = [...new Set(Ls.flatMap((L) => lockStep(cur, L, r.word)))];
  if (!locks.length) {
    return { ok: false, lock: true, lockAt: Ls, code: "bunker_letter", reason: "Cannot edit bunker letter" };
  }
  return { ...r, locks };
}

/** "~" substitute, "+" insert, "-" delete */
export function editKind(a: Word, b: Word): "~" | "+" | "-" {
  return a.length === b.length ? "~" : a.length < b.length ? "+" : "-";
}
