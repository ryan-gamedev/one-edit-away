// The finished-games log the calendar reads (`oea:history`, written by stats.ts). Older saves may carry extra fields: they are ignored.
import { cleanStats, dateKey, type CleanStats, type PlayedEntry } from "../domain";
import { load } from "./storage";
import type { HistoryEntry } from "./stats";

export const loadHistory = (): HistoryEntry[] => {
  const log = load<unknown>("oea:history", []);
  return Array.isArray(log) ? (log as HistoryEntry[]) : [];
};
export const playedEntries = (): PlayedEntry[] => loadHistory();
/** Clean-card streak, best and counts, as of today. */
export const cleanNow = (): CleanStats => cleanStats(loadHistory(), dateKey());
