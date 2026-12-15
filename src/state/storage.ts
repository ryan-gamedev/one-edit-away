// localStorage access. It can throw (private mode, quotas), so every call is wrapped.
//   oea:game:<mode>   the game in progress for the day in view
//   oea:stats[:bunker] lifetime stats per mode        oea:history   the last 90 finished games
import { rulesFor, type DayKey, type FinalStats, type Mode, type Puzzle, type Saved } from "../domain";
import { live } from "./game-store";
import { LIVE_DAY, NO_SAVE, key } from "./launch";
import { finalStats, modeName, ready, replaying } from "./store";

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

/** Save the game on screen. Archive puzzles and replays are never saved. */
export function persist(): void {
  if (NO_SAVE || !LIVE_DAY || !ready() || replaying()) return;
  const g = live();
  const saved: SavedGame = {
    v: 1,
    d: key,
    start: g.puzzle.start,
    goal: g.puzzle.goal,
    path: g.round.path,
    locks: g.round.locks,
    done: g.phase === "finished",
    tb: g.round.tb,
    stats: finalStats(),
  };
  save(gameKey(modeName()), saved);
}

/** A saved game for this mode if it is for the same day and puzzle (and well formed); otherwise null. */
export function restore(mode: Mode, p: Puzzle): Saved | null {
  if (NO_SAVE || !LIVE_DAY) return null;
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
