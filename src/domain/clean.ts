// Clean cards: a day is clean when every hole finished that day, in any mode, used no mulligan. Derived from the history log.
import { addDays } from "./calendar";
import type { PlayedEntry } from "./streaks";
import type { DayKey } from "./types";

type Logged = Pick<PlayedEntry, "d" | "t">;

/** Played days, mapped to whether the card stayed clean on all of them. */
export function dayCleanliness(history: readonly Logged[]): Map<string, boolean> {
  const days = new Map<string, boolean>();
  for (const e of history) days.set(e.d, (days.get(e.d) ?? true) && !e.t);
  return days;
}

/** Clean days in a row ending on `day` (0 if `day` was not played or used a mulligan). */
export function cleanRunEndingOn(days: ReadonlyMap<string, boolean>, day: DayKey): number {
  let n = 0;
  for (let d = day; days.get(d) === true; d = addDays(d, -1)) n++;
  return n;
}

export interface CleanStats {
  /** The run that is still alive: through today if played, else through yesterday. A mulligan today makes it 0. */
  current: number;
  best: number;
  /** Played days that stayed clean, and all played days. */
  clean: number;
  played: number;
}

/** Clean streak, its best, and the clean-day count, straight from the log. A mulligan or a missed day resets the streak. */
export function cleanStats(history: readonly Logged[], today: DayKey): CleanStats {
  const days = dayCleanliness(history);
  let best = 0,
    clean = 0;
  for (const [d, ok] of days) {
    if (!ok) continue;
    clean++;
    best = Math.max(best, cleanRunEndingOn(days, d as DayKey));
  }
  const current = cleanRunEndingOn(days, days.has(today) ? today : addDays(today, -1));
  return { current, best, clean, played: days.size };
}
