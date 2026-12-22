// Lifetime stats and the finished-games log. A finished live game is recorded once; archive rounds and replays never are.
import { streakAfter, type FinalStats, type ModeCode, type Stats } from "../domain";
import { LIVE_DAY, key } from "./launch";
import { back9Stats, load, save, statsKey } from "./storage";
import { hardMode } from "./hard-mode";
import { path, rules } from "./store";
import { mulligans, puzzle } from "../state/store";

/** A finished game in `oea:history` (short keys keep it small): day, mode, hole number, strokes, par, mulligans. */
export interface HistoryEntry {
  d: string;
  m: ModeCode;
  n: number;
  s: number;
  p: number;
  t?: number;
  h?: 1;
}

export type { Stats };
export const EMPTY_STATS: Stats = { played: 0, streak: 0, best: 0, lastDay: null, birdies: 0, perfect: 0 };

/** Record the finished game on screen. Returns the new totals plus the old ones (`was`), or null for practice rounds. */
export function recordStats(): FinalStats | null {
  if (rules().id === "back9") return back9Stats();
  if (!LIVE_DAY) return null; // an old ?date= puzzle is practice: it must not touch the streak, stats or history
  const s = load<Stats>(statsKey(), { ...EMPTY_STATS });
  if (s.lastDay === key) return s;
  const was0 = { streak: s.streak, best: s.best }; // totals before this game
  const step = streakAfter(s, key);
  const kept = step.kept;
  s.streak = step.streak;
  s.best = Math.max(s.best, s.streak);
  s.played++;
  s.lastDay = key;
  s.birdies ??= 0;
  s.perfect ??= 0; // older saves lack these
  const strokes = path().length - 1;
  if (strokes < puzzle().par) s.birdies++;
  else if (strokes === puzzle().par) s.perfect++;
  const log = load<HistoryEntry[]>("oea:history", []);
  log.push({
    d: key,
    m: rules().code,
    n: puzzle().number,
    s: strokes,
    p: puzzle().par,
    ...(mulligans() ? { t: mulligans() } : {}),
    ...(hardMode() ? { h: 1 as const } : {}),
  });
  save("oea:history", log.slice(-90));
  save(statsKey(), s);
  const hit = strokes < puzzle().par,
    par = strokes === puzzle().par; // what this game added, so the scorecard can roll from the old totals
  return {
    ...s,
    was: {
      played: s.played - 1,
      streak: kept ? was0.streak : 0,
      best: was0.best,
      birdies: s.birdies - (hit ? 1 : 0),
      perfect: s.perfect - (par ? 1 : 0),
    },
  };
}
