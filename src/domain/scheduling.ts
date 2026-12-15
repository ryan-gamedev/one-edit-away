import { need, nth } from "./util";
import type { Kinds, Profile, ScheduleContext, Word } from "./types";

/** A start/goal word may not come back within REPEAT_GAP days (either mode; "seed"/"seeds" count as one word). */
export const REPEAT_GAP = 30,
  VARIETY_PICKS = 4;
export const stem = (w: Word): string => w.replace(/s$/, "");

/** Count a route's edits: {s: swaps, a: adds, r: removes}. */
export function kindsOf(path: Word[] | null | undefined): Kinds {
  const k: Kinds = { s: 0, a: 0, r: 0 };
  const p = path ?? [];
  for (let i = 1; i < p.length; i++) {
    const a = nth(p, i - 1).length,
      b = nth(p, i).length;
    k[a === b ? "s" : a < b ? "a" : "r"]++;
  }
  return k;
}

/** What the scheduler remembers about a built puzzle (`day` = puzzle number). */
export const profileOf = (
  { day, mode, start, goal, par, lock = -1 }: Omit<Profile, "kinds" | "lock"> & { lock?: number },
  path: Word[] | null | undefined,
): Profile => ({ day, mode, start, goal, par, lock, kinds: kindsOf(path) });

/**
 * Scheduling context for the puzzle on `day`, from the history built so far (profiles from profileOf, any order):
 * `blocked` = stems of every start/goal used in the last REPEAT_GAP days (both modes), `recent` = profiles, newest first.
 */
export function contextFor(hist: Profile[], day: number): ScheduleContext {
  const recent = hist.filter((h) => h.day < day).sort((a, b) => b.day - a.day),
    blocked = new Set<string>();
  for (const h of recent)
    if (day - h.day <= REPEAT_GAP) {
      blocked.add(stem(h.start));
      blocked.add(stem(h.goal));
    }
  return { blocked, recent };
}

const dominant = (k: Kinds): "s" | "a" | "r" => (k.s >= k.a && k.s >= k.r ? "s" : k.a >= k.r ? "a" : "r");

/** How much variety candidate `c` adds against the recent days (higher = fresher). */
export function varietyScore(c: Profile, recent: Profile[]): number {
  const same = recent.filter((r) => r.mode === c.mode),
    last = same[0];
  let s = 0;
  if (last && last.par === c.par) s -= 3; // not the same length of route two days running
  s -= same.slice(0, 7).filter((r) => r.par === c.par).length; // ...and spread the pars over the week
  s -= same.slice(0, 5).filter((r) => r.start.length === c.start.length && r.goal.length === c.goal.length).length;
  const letters = recent.slice(0, 8).flatMap((r) => [r.start[0], r.goal[0]]); // fresh first letters (last ~4 days, both modes)
  for (const w of [c.start, c.goal]) s -= letters.filter((l) => l === w[0]).length * 0.75;
  const ends = recent.slice(0, 4).flatMap((r) => [r.start.at(-1), r.goal.at(-1)]);
  for (const w of [c.start, c.goal]) s -= ends.filter((l) => l === w.at(-1)).length * 0.5;
  s += (["s", "a", "r"] as const).filter((t) => c.kinds[t] > 0).length; // a route with swaps AND adds AND removes is more interesting
  if (last && dominant(last.kinds) !== dominant(c.kinds)) s += 1; // change the flavour of the route from yesterday
  if (c.start.length !== c.goal.length) s += 1; // the word grows or shrinks along the way
  if (c.mode === "bunker" && last && last.lock === c.lock) s -= 1; // move the stuck tile around
  return s;
}

/** Of the valid candidates (each carries `profile`), the freshest; ties and near-ties are broken by the seeded rng so it stays deterministic. */
export function pickVariety<T extends { profile?: Profile }>(
  found: T[],
  ctx: ScheduleContext | null,
  rng: () => number,
): T {
  if (!ctx || found.length === 1) return nth(found, 0);
  let best = nth(found, 0),
    top = -Infinity;
  for (const f of found) {
    const v = varietyScore(need(f.profile, "profile"), ctx.recent) + rng() * 0.9;
    if (v > top) {
      top = v;
      best = f;
    }
  }
  return best;
}
