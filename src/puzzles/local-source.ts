// Puzzles from this page's own data: the prebuilt tables first, then a live search for dates the tables don't reach.
import { BACK9_TABLE } from "../data/back9";
import { BUNKERS } from "../data/bunkers";
import { PUZZLES } from "../data/puzzles";
import { COMMON, DICTIONARY, FRIENDLY, KNOWN } from "../data/words";
import {
  WordGraph,
  dailyBunker,
  dailyPuzzle,
  decodeHazards,
  rowOf,
  type DayKey,
  type Mode,
  type PuzzleRow,
} from "../domain";
import type { PuzzleSource } from "./source";

/** Decode a compact `"start goal par spec"` entry from `BACK9_TABLE`. */
export function parseBack9Entry(entry: string): PuzzleRow {
  const [start = "", goal = "", parStr = "5", spec = ""] = entry.split(" ");
  const hazards = decodeHazards(spec);
  const b = hazards.find((h) => h.kind === "bunker");
  return {
    start,
    goal,
    par: Number(parStr),
    ...(b ? { lock: b.index } : {}),
    hazards,
  };
}

export function back9Row(hole = 1): PuzzleRow | null {
  const entry = BACK9_TABLE[hole - 1];
  return entry ? parseBack9Entry(entry) : null;
}

function peekRow(day: DayKey, mode: Mode, hole?: number): PuzzleRow | null {
  if (mode === "back9") return back9Row(hole ?? 1);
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
  getPuzzleRow: (day, mode, hole) => {
    const hit = peekRow(day, mode, hole);
    if (hit) return Promise.resolve(hit);
    if (mode === "back9") return Promise.reject(new Error(`Unknown Back 9 hole: ${hole ?? 1}`));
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
