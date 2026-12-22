// Streaks, score tiers, and the month calendar. Pure: today's date is always passed in.
// Tiers come from `scoreName`, so changing the scoring changes the chips and dots through `tierOf` alone.
import { addDays } from "./calendar";
import type { DayKey, ModeCode } from "./types";

/** The score badge a result earns: each name has its own colour on the scorecard (and so on the calendar). */
export type Tier = "birdie" | "par" | "bogey" | "double" | "rough";

/** The tier a score falls in (the only place that maps scores to badge colours; the scorecard and calendar both use it). */
export function tierOf(strokes: number, par: number): Tier {
  const over = strokes - par;
  return over < 0 ? "birdie" : over === 0 ? "par" : over === 1 ? "bogey" : over === 2 ? "double" : "rough";
}

/** A finished hole as the history log keeps it. */
export interface PlayedEntry {
  d: string;
  m: ModeCode;
  n: number;
  s: number;
  p: number;
  /** Mulligans used on this hole; absent on a clean card (and in older saves). */
  t?: number;
  /** 1 when the hole was played in hard mode (par hidden, no mulligans); absent otherwise and in older saves. */
  h?: 1;
}

export interface StreakStep {
  streak: number;
  /** The streak carried on from before. */
  kept: boolean;
}

/** The streak after finishing `today`: one more if yesterday was played, otherwise it starts again. */
export function streakAfter(prev: { streak: number; lastDay: string | null }, today: DayKey): StreakStep {
  const kept = prev.lastDay === addDays(today, -1);
  return { streak: kept ? prev.streak + 1 : 1, kept };
}

/** Days in a row with at least one hole played, in any mode, straight from the log (so it always agrees with the calendar grid). */
export function historyStreak(history: readonly { d: string }[], today: DayKey): { current: number; best: number } {
  const days = new Set(history.map((e) => e.d));
  let best = 0;
  for (const d of days) {
    if (days.has(addDays(d as DayKey, -1))) continue; // only count runs from their first day
    let n = 0;
    while (days.has(addDays(d as DayKey, n))) n++;
    best = Math.max(best, n);
  }
  // still running: played today, or (today not yet played) through yesterday
  let current = 0;
  for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) current++;
  return { current, best };
}

export type CellKind = "prelaunch" | "future" | "open" | "played" | "missed";
export interface CalCell {
  day: number;
  key: DayKey;
  kind: CellKind;
  tier: Tier | null;
  entries: PlayedEntry[];
}
export interface MonthGrid {
  /** Blank cells before the 1st (Sunday first). */
  lead: number;
  cells: CalCell[];
  played: number;
}

/** One month as a grid: each day is played (with its best tier), missed (no mode played, between the first play and yesterday), open, in the future, or before the first hole. */
export function monthGrid(month: string, today: DayKey, epoch: DayKey, history: readonly PlayedEntry[]): MonthGrid {
  const [y = 0, m = 0] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const first = history.reduce<string | null>((a, e) => (a === null || e.d < a ? e.d : a), null);
  const cells: CalCell[] = [];
  let played = 0;
  for (let day = 1; day <= days; day++) {
    const key = `${month}-${String(day).padStart(2, "0")}` as DayKey;
    const entries = history.filter((e) => e.d === key);
    let kind: CellKind;
    if (key < epoch) kind = "prelaunch";
    else if (key > today) kind = "future";
    else if (entries.length) kind = "played";
    else if (first !== null && key > first && key < today) kind = "missed";
    else kind = "open";
    if (kind === "played") played += entries.length;
    const best = entries.reduce<PlayedEntry | null>((a, e) => (a === null || e.s - e.p < a.s - a.p ? e : a), null);
    cells.push({ day, key, kind, tier: best ? tierOf(best.s, best.p) : null, entries });
  }
  return { lead: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), cells, played };
}
