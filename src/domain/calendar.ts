import type { DayKey } from "./types";

export const EPOCH = "2026-12-12" as DayKey; // puzzle #1

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's key in LOCAL time. (`puzzleNumber` reads keys as UTC calendar dates, so the two agree on the label only.) */
export function dateKey(d: Date = new Date()): DayKey {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` as DayKey;
}

/** `s` as a DayKey if it is a real calendar day, else null. */
export function parseDayKey(s: string | null | undefined): DayKey | null {
  if (!s || !DAY_RE.test(s)) return null;
  const [y = 0, m = 0, d = 0] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? (s as DayKey) : null;
}

export function puzzleNumber(key: DayKey): number {
  const t = (k: string) => {
    const [y = 0, m = 0, d = 0] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(key) - t(EPOCH)) / 864e5) + 1;
}

/** The day of puzzle `n`: the inverse of `puzzleNumber`. */
export function dayOfPuzzle(n: number): DayKey {
  const [y = 0, m = 0, d = 0] = EPOCH.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n - 1)).toISOString().slice(0, 10) as DayKey;
}

/** The day `n` days after `key` (negative for before). Pure calendar arithmetic, no clock. */
export function addDays(key: DayKey, n: number): DayKey {
  const [y = 0, m = 0, d = 0] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) as DayKey;
}
