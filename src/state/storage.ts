// localStorage access. It can throw (private mode, quotas), so every call is wrapped.
//   oea:game:<mode>      the game in progress for the day in view
//   oea:back9:hole:<1..18>  per-hole saved state for Back 9
//   oea:stats[:bunker]   lifetime stats per daily mode        oea:history   the last 90 finished daily games
import { BACK9_TABLE } from "../data/back9";
import {
  BACK9_HOLES,
  decodeHazards,
  rulesFor,
  traceRound,
  type DayKey,
  type FinalStats,
  type HazardSpec,
  type Mode,
  type Puzzle,
  type Saved,
} from "../domain";
import { live } from "./game-store";
import { LIVE_DAY, NO_SAVE, key } from "./launch";
import { DICT, finalStats, modeName, practising, ready, replaying } from "./store";

export function load<T>(k: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

/** Each mode keeps its own streak. */
export const statsKey = (mode: Mode = modeName()): string => rulesFor(mode).statsKey;
export const gameKey = (m: Mode): string => "oea:game:" + m;
export const back9HoleKey = (n: number): string => "oea:back9:hole:" + n;
export const BACK9_CUR_KEY = "oea:back9:cur";

export function rememberBack9Hole(n: number): void {
  if (!NO_SAVE) save(BACK9_CUR_KEY, n);
}

/** What is stored for a game in progress. `v` is the format version (saves without one are version 1 too). */
export interface SavedGame {
  v?: number;
  d: DayKey;
  start: string;
  goal: string;
  path: string[];
  locks?: number[][];
  done: boolean;
  tb?: number;
  stats?: FinalStats | null;
}

export interface Back9HoleSummary {
  hole: number;
  start: string;
  goal: string;
  par: number;
  hazards: readonly HazardSpec[];
  strokes: number | null;
  done: boolean;
  inProgress: boolean;
  mulligan: boolean;
}

export interface Back9CourseSummary {
  holes: Back9HoleSummary[];
  played: number;
  birdies: number;
  perfect: number;
  diff: number;
}

export function back9CourseSummary(): Back9CourseSummary {
  const holes: Back9HoleSummary[] = [];
  let played = 0,
    birdies = 0,
    perfect = 0,
    diff = 0;
  for (let i = 0; i < BACK9_HOLES; i++) {
    const entry = BACK9_TABLE[i];
    if (!entry) continue;
    const [start = "", goal = "", parStr = "5", spec = ""] = entry.split(" ");
    const par = Number(parStr),
      hazards = decodeHazards(spec),
      hole = i + 1;
    const saved = NO_SAVE ? null : load<SavedGame | null>(back9HoleKey(hole), null);
    const valid = saved && saved.start === start && saved.goal === goal && Array.isArray(saved.path);
    const done = !!(valid && saved.path.at(-1) === goal);
    const strokes = done ? saved.path.length - 1 : null;
    const inProgress = !!(valid && !done && saved.path.length > 1);
    const mulligan = !!(valid && saved.tb);
    if (done && strokes !== null) {
      played++;
      diff += strokes - par;
      if (strokes < par) birdies++;
      else if (strokes === par) perfect++;
    }
    holes.push({ hole, start, goal, par, hazards, strokes, done, inProgress, mulligan });
  }
  return { holes, played, birdies, perfect, diff };
}

export function back9Stats(): FinalStats {
  const sum = back9CourseSummary();
  return { played: sum.played, streak: 0, best: 0, lastDay: null, birdies: sum.birdies, perfect: sum.perfect };
}

/** Save the game on screen. Daily archive puzzles, replays and practice are never saved. */
export function persist(): void {
  if (NO_SAVE || !ready() || replaying() || practising()) return;
  const g = live();
  if (modeName() !== "back9" && !LIVE_DAY) return;
  const saved: SavedGame = {
    v: 1,
    d: key,
    start: g.puzzle.start,
    goal: g.puzzle.goal,
    path: g.round.path,
    locks: g.round.locks,
    done: g.phase === "finished",
    tb: g.round.tb,
    stats: modeName() === "back9" ? null : finalStats(),
  };
  if (modeName() === "back9") {
    save(back9HoleKey(g.puzzle.number), saved);
    save(BACK9_CUR_KEY, g.puzzle.number);
  } else {
    save(gameKey(modeName()), saved);
  }
}

/** A saved game for this mode if it is valid; otherwise null. */
export function restore(mode: Mode, p: Puzzle): Saved | null {
  if (NO_SAVE) return null;
  if (mode === "back9") {
    const g = load<SavedGame | null>(back9HoleKey(p.number), null);
    if (!g || g.start !== p.start || g.goal !== p.goal || !Array.isArray(g.path) || g.path[0] !== p.start) return null;
    if (!g.path.every((w) => typeof w === "string")) return null;
    const traced = traceRound(p, g.path, DICT);
    if (!traced) return null;
    const done = g.path.at(-1) === p.goal;
    return {
      round: {
        path: g.path,
        locks: traced.locks,
        steps: traced.steps,
        tb: typeof g.tb === "number" && Number.isInteger(g.tb) && g.tb > 0 ? g.tb : 0,
      },
      stats: done ? back9Stats() : null,
    };
  }
  if (!LIVE_DAY) return null;
  const g = load<SavedGame | null>(gameKey(mode), null);
  if (!g || g.d !== key || g.start !== p.start || g.goal !== p.goal || !Array.isArray(g.path) || g.path[0] !== p.start)
    return null;
  if (!g.path.every((w) => typeof w === "string")) return null;
  const tracks = rulesFor(mode).tracksLock;
  if (tracks && (!Array.isArray(g.locks) || g.locks.length !== g.path.length)) return null;
  const done = g.path.at(-1) === p.goal;
  return {
    round: {
      path: g.path,
      locks: tracks ? (g.locks ?? []) : [],
      tb: typeof g.tb === "number" && Number.isInteger(g.tb) && g.tb > 0 ? g.tb : 0,
    },
    stats: done ? (g.stats ?? null) : null,
  };
}
