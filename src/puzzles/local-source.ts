// Puzzles from this page's own data: the prebuilt tables first, then a live search for dates the tables don't reach.
import { COMMON, DICTIONARY, FRIENDLY, KNOWN } from "../data/words";
import { BUNKERS } from "../data/bunkers";
import { PUZZLES } from "../data/puzzles";
import { WordGraph, dailyBunker, dailyPuzzle, puzzleNumber, type DayKey, type Mode, type Puzzle } from "../domain";

/** The prebuilt puzzle for `day` in `mode`, or null when the tables don't cover it. */
export function puzzleFor(day: DayKey, mode: Mode): Puzzle | null {
  const hit = mode === "bunker" ? BUNKERS[day] : PUZZLES[day];
  return hit
    ? {
        key: day,
        number: puzzleNumber(day),
        start: hit[0],
        goal: hit[1],
        par: hit[2],
        lock: mode === "bunker" ? (hit as [string, string, number, number])[3] : -1,
        bunker: mode === "bunker",
      }
    : null;
}

/** A date outside the prebuilt tables: about a second of graph search. */
export function computePuzzle(day: DayKey, mode: Mode): Puzzle {
  const words = {
    friendly: new WordGraph(FRIENDLY),
    common: COMMON,
    full: new WordGraph(DICTIONARY),
    known: new WordGraph(KNOWN),
  };
  return mode === "bunker" ? dailyBunker(day, words) : { ...dailyPuzzle(day, words), lock: -1, bunker: false };
}
