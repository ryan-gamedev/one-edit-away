import type { PuzzleRow } from "../../../src/domain";

/** Where the stuck tile is in the goal word, or -1 (Classic). `known` settles goals that contain the letter twice. */
export function goalStuckIndex(row: PuzzleRow, known: number | undefined): number {
  if (row.lock === undefined) return -1;
  return known ?? row.goal.indexOf(row.start[row.lock] ?? "");
}
