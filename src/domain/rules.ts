import { puzzleNumber } from "./calendar";
import type { DayKey, Mode, Puzzle, Word } from "./types";

/** The rules a puzzle is played under. A new variant is a new member here, and the compiler lists every place that must handle it. */
export type RuleSet = { kind: "classic" } | { kind: "bunker"; lock: number };

/** A puzzle as a source delivers it (prebuilt table, live search, or one day a server): just the facts, no derived fields. */
export interface PuzzleRow {
  start: Word;
  goal: Word;
  par: number;
  /** Bunker only: index of the stuck tile in `start`. */
  lock?: number;
}

export function ruleSetOf(p: Pick<Puzzle, "bunker" | "lock">): RuleSet {
  return p.bunker ? { kind: "bunker", lock: p.lock as number } : { kind: "classic" };
}

/** The mode a rule set belongs to (their names are the same). */
export const modeOf = (rules: RuleSet): Mode => rules.kind;

/** Build the puzzle the app plays from a row. Classic puzzles carry `lock: -1`, as the UI expects. */
export function puzzleFromRow(day: DayKey, mode: Mode, row: PuzzleRow): Puzzle {
  return {
    key: day,
    number: puzzleNumber(day),
    start: row.start,
    goal: row.goal,
    par: row.par,
    lock: mode === "bunker" ? (row.lock as number) : -1,
    bunker: mode === "bunker",
  };
}

/** The row for a puzzle (the inverse of `puzzleFromRow`). */
export function rowOf(p: Puzzle): PuzzleRow {
  return p.bunker
    ? { start: p.start, goal: p.goal, par: p.par, lock: p.lock as number }
    : { start: p.start, goal: p.goal, par: p.par };
}
