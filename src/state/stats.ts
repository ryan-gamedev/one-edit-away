// Lifetime stats and the finished-games log. A finished live game is recorded once; archive rounds and replays never are.
import { dateKey } from "../domain";
import { LIVE_DAY, key } from "./launch";
import { load, save, statsKey } from "./storage";
import { S, path, type FinalStats } from "./store";

export interface Stats {
  played: number;
  streak: number;
  best: number;
  lastDay: string | null;
  birdies: number;
  perfect: number;
}

/** A finished game in `oea:history` (short keys keep it small): day, mode, hole number, strokes, par, mulligans. */
export interface HistoryEntry {
  d: string;
  m: "c" | "b";
  n: number;
  s: number;
  p: number;
  t?: number;
}

export const EMPTY_STATS: Stats = { played: 0, streak: 0, best: 0, lastDay: null, birdies: 0, perfect: 0 };

/** Record the finished game on screen. Returns the new totals plus the old ones (`was`), or null for practice rounds. */
export function recordStats(): FinalStats | null {
  if (!LIVE_DAY) return null; // an old ?date= puzzle is practice: it must not touch the streak, stats or history
  const s = load<Stats>(statsKey(), { ...EMPTY_STATS });
  if (s.lastDay === key) return s;
  const was0 = { streak: s.streak, best: s.best }; // totals before this game
  const prev = new Date(key + "T00:00:00");
  prev.setDate(prev.getDate() - 1);
  const kept = s.lastDay === dateKey(prev);
  s.streak = kept ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak);
  s.played++;
  s.lastDay = key;
  s.birdies ??= 0;
  s.perfect ??= 0; // older saves lack these
  const strokes = path().length - 1;
  if (strokes < S.puzzle.par) s.birdies++;
  else if (strokes === S.puzzle.par) s.perfect++;
  const log = load<HistoryEntry[]>("oea:history", []);
  log.push({
    d: key,
    m: S.bunker ? "b" : "c",
    n: S.puzzle.number,
    s: strokes,
    p: S.puzzle.par,
    ...(S.state.tb ? { t: S.state.tb } : {}),
  });
  save("oea:history", log.slice(-90));
  save(statsKey(), s);
  const hit = strokes < S.puzzle.par,
    par = strokes === S.puzzle.par; // what this game added, so the scorecard can roll from the old totals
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
