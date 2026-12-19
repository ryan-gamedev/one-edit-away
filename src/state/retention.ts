// The finished-games log the calendar reads (`oea:history`, written by stats.ts). Older saves may carry extra fields: they are ignored.
import type { PlayedEntry } from "../domain";
import { load } from "./storage";
import type { HistoryEntry } from "./stats";

export const loadHistory = (): HistoryEntry[] => {
  const log = load<unknown>("oea:history", []);
  return Array.isArray(log) ? (log as HistoryEntry[]) : [];
};
export const playedEntries = (): PlayedEntry[] => loadHistory();
