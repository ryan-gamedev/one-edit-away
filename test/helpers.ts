// Small helpers for tests. Casts live here so test bodies read cleanly.
import type { DayKey } from "../src/domain";

/** A day key from a literal in a test. */
export const dk = (s: string): DayKey => s as DayKey;

/** The value, or a failure that names what was missing. Replaces `!` in tests. */
export function must<T>(v: T | null | undefined, what = "value"): T {
  if (v === null || v === undefined) throw new Error(`expected ${what}`);
  return v;
}
