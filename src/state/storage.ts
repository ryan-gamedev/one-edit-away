// localStorage access. It can throw (private mode, quotas), so every call is wrapped.
//   oea:game:<mode>   the game in progress for the day in view
//   oea:stats[:bunker] lifetime stats per mode        oea:history   the last 90 finished games
import type { DayKey, Mode, Puzzle } from "../domain";
import { LIVE_DAY, NO_SAVE, key } from "./launch";
import { S, modeName, type FinalStats, type GameState } from "./store";

export function load<T>(k: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(k) as string) as T | null) ?? fallback;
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
export const statsKey = (mode: Mode = modeName()): string => (mode === "bunker" ? "oea:stats:bunker" : "oea:stats");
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
  if (NO_SAVE || !LIVE_DAY || !S.ready || S.state.replay) return;
  const g: SavedGame = {
    v: 1,
    d: key,
    start: S.puzzle.start,
    goal: S.puzzle.goal,
    path: S.state.path,
    locks: S.state.locks,
    done: S.state.done,
    tb: S.state.tb,
    stats: S.finalStats,
  };
  save(gameKey(modeName()), g);
}

/** A saved game for this mode if it is for the same day and puzzle (and well formed); otherwise null. */
export function restore(mode: Mode, p: Puzzle): { st: GameState; stats: FinalStats | null } | null {
  if (NO_SAVE || !LIVE_DAY) return null;
  const g = load<SavedGame | null>(gameKey(mode), null);
  if (!g || g.d !== key || g.start !== p.start || g.goal !== p.goal || !Array.isArray(g.path) || g.path[0] !== p.start)
    return null;
  if (!g.path.every((w) => typeof w === "string")) return null;
  if (mode === "bunker" && (!Array.isArray(g.locks) || g.locks.length !== g.path.length)) return null;
  const done = g.path.at(-1) === p.goal;
  return {
    st: {
      path: g.path,
      locks: mode === "bunker" ? (g.locks as number[][]) : [],
      done,
      tb: Number.isInteger(g.tb) && (g.tb as number) > 0 ? (g.tb as number) : 0,
    },
    stats: done ? (g.stats ?? null) : null,
  };
}
