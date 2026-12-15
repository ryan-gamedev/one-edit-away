// Node-side helper: a valid winning route for a puzzle, so the browser test can play a whole game.
import { DICTIONARY } from "../../data/words.js";
import { WordGraph } from "../../src/game.js";
let graph;
export const route = (start, goal) => (graph ??= new WordGraph(DICTIONARY)).shortestPath(start, goal);
