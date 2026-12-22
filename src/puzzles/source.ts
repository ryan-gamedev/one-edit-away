import type { DayKey, Mode, PuzzleRow } from "../domain";

/**
 * Where the day's puzzles come from. Today that is this page's own tables and a live search; later it can be a server that
 * hands out a specific puzzle per day. The app only depends on this interface.
 */
export interface PuzzleSource {
  /** The row if it is available instantly (no waiting, no network), else null. Lets the board appear without a loading state. */
  peekRow(day: DayKey, mode: Mode, hole?: number): PuzzleRow | null;
  /** The row for `day` in `mode`, however long it takes to get. Rejects if there is none. */
  getPuzzleRow(day: DayKey, mode: Mode, hole?: number): Promise<PuzzleRow>;
}
