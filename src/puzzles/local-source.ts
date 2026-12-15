// Puzzles from this page's own data: the prebuilt tables first, then a live search for dates the tables don't reach.
import { COMMON, DICTIONARY, FRIENDLY, KNOWN } from "../data/words";
import { BUNKERS } from "../data/bunkers";
import { PUZZLES } from "../data/puzzles";
import { WordGraph, dailyBunker, dailyPuzzle, rowOf, type DayKey, type Mode, type PuzzleRow } from "../domain";
import type { PuzzleSource } from "./source";

function peekRow(day: DayKey, mode: Mode): PuzzleRow | null {
  if (mode === "bunker") {
    const hit = BUNKERS[day];
    return hit ? { start: hit[0], goal: hit[1], par: hit[2], lock: hit[3] } : null;
  }
  const hit = PUZZLES[day];
  return hit ? { start: hit[0], goal: hit[1], par: hit[2] } : null;
}

/** A date outside the prebuilt tables: about a second of graph search. */
function compute(day: DayKey, mode: Mode): PuzzleRow {
  const words = {
    friendly: new WordGraph(FRIENDLY),
    common: COMMON,
    full: new WordGraph(DICTIONARY),
    known: new WordGraph(KNOWN),
  };
  return rowOf(mode === "bunker" ? dailyBunker(day, words) : dailyPuzzle(day, words));
}

export const localSource: PuzzleSource = {
  peekRow,
  // Resolve after a paint so a skeleton can show first (the search blocks the main thread). Anything that throws rejects.
  getPuzzleRow: (day, mode) => {
    const hit = peekRow(day, mode);
    if (hit) return Promise.resolve(hit);
    return new Promise<PuzzleRow>((resolve, reject) =>
      requestAnimationFrame(() =>
        setTimeout(() => {
          try {
            resolve(compute(day, mode));
          } catch (err) {
            reject(err);
          }
        }, 0),
      ),
    );
  },
};
