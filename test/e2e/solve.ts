// Node-side helper: a valid winning route for a puzzle, so the browser test can play a whole game.
import { DICTIONARY } from "../../src/data/words";
import { WordGraph } from "../../src/domain";
let graph: WordGraph | undefined;
export const route = (start: string, goal: string) => (graph ??= new WordGraph(DICTIONARY)).shortestPath(start, goal);
