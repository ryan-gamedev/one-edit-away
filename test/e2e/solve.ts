// Node-side helper: a valid winning route for a puzzle, so the browser test can play a whole game.
import { BACK9_TABLE } from "../../src/data/back9";
import { DICTIONARY, KNOWN } from "../../src/data/words";
import { WordGraph, decodeHazards, hazardBestPath, knownRank } from "../../src/domain";

let graph: WordGraph | undefined;
let known: WordGraph | undefined;

export const route = (start: string, goal: string) => (graph ??= new WordGraph(DICTIONARY)).shortestPath(start, goal);

export function back9Hole(hole: number) {
  const entry = BACK9_TABLE[hole - 1]!;
  const [start = "", goal = "", parStr = "5", spec = ""] = entry.split(" ");
  const hazards = decodeHazards(spec);
  const full = (graph ??= new WordGraph(DICTIONARY));
  const kn = (known ??= new WordGraph(KNOWN));
  const sol = hazardBestPath(full, start, goal, { hazards, rank: knownRank(kn) });
  return { start, goal, par: Number(parStr), hazards, path: sol!.path };
}
