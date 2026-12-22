// The finished-games log the calendar reads (`oea:history`, written by stats.ts). Older saves may carry extra fields: they are ignored.
import {
  CATCHUP_DAYS,
  EPOCH,
  PUBLIC_MODES,
  caughtUpKey,
  cleanStats,
  dateKey,
  nextCatchUp,
  rulesFor,
  type CatchUp,
  type CleanStats,
  type ModeCode,
  type PlayedEntry,
} from "../domain";
import { load, save } from "./storage";
import type { HistoryEntry } from "./stats";

export const loadHistory = (): HistoryEntry[] => {
  const log = load<unknown>("oea:history", []);
  return Array.isArray(log) ? (log as HistoryEntry[]) : [];
};
export const playedEntries = (): PlayedEntry[] => loadHistory();
/** Clean-card streak, best and counts, as of today. */
export const cleanNow = (): CleanStats => cleanStats(loadHistory(), dateKey());

// Archive rounds finished (`day:mode`). Practice only: this never touches stats, streaks or the history log.
const DONE_KEY = "oea:caughtup";
const loadDone = (): string[] => {
  const v = load<unknown>(DONE_KEY, []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
export function markCaughtUp(day: string, mode: ModeCode): void {
  const k = caughtUpKey(day, mode),
    all = loadDone();
  if (!all.includes(k)) save(DONE_KEY, [...all, k].slice(-CATCHUP_DAYS * 2));
}
/** The past hole to offer next, or null when there is nothing to catch up on. */
export const catchUpTarget = (): CatchUp | null =>
  nextCatchUp(loadHistory(), new Set(loadDone()), {
    today: dateKey(),
    epoch: EPOCH,
    modes: PUBLIC_MODES.map((m) => rulesFor(m).code),
  });
