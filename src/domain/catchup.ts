// The next past hole worth offering once today is done: the most recent day, after the player's first, with a mode not played.
import { addDays } from "./calendar";
import type { DayKey, ModeCode } from "./types";

/** How far back to look (the history log keeps about this much anyway). */
export const CATCHUP_DAYS = 90;

export interface CatchUp {
  day: DayKey;
  mode: ModeCode;
  /** Every unplayed hole in the window, this one included. */
  count: number;
}

/** The key a finished archive round is remembered under. */
export const caughtUpKey = (day: string, mode: ModeCode): string => `${day}:${mode}`;

/**
 * `history` is the live log, `done` the archive rounds already finished (`caughtUpKey`s). Days before the player's first
 * game are never offered, so a new player is not told they have weeks to catch up on. Pure: `today` is passed in.
 */
export function nextCatchUp(
  history: readonly { d: string; m: ModeCode }[],
  done: ReadonlySet<string>,
  win: { today: DayKey; epoch: DayKey; modes: readonly ModeCode[] },
): CatchUp | null {
  const first = history.reduce<string | null>((a, e) => (a === null || e.d < a ? e.d : a), null);
  if (first === null) return null;
  const played = new Set(history.map((e) => caughtUpKey(e.d, e.m)));
  let found: { day: DayKey; mode: ModeCode } | null = null;
  let count = 0;
  for (
    let i = 1, d = addDays(win.today, -1);
    i <= CATCHUP_DAYS && d > first && d >= win.epoch;
    i++, d = addDays(d, -1)
  ) {
    for (const mode of win.modes) {
      const k = caughtUpKey(d, mode);
      if (played.has(k) || done.has(k)) continue;
      count++;
      found ??= { day: d, mode };
    }
  }
  return found && { ...found, count };
}
