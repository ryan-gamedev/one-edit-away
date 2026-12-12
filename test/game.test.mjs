import test from "node:test";
import assert from "node:assert/strict";
import { DICTIONARY, FRIENDLY, COMMON } from "../data/words.js";
import { isOneEdit, WordGraph, dailyPuzzle, puzzleNumber, checkMove } from "../src/game.js";

const graph = new WordGraph(DICTIONARY);
const friendly = new WordGraph(FRIENDLY);

test("isOneEdit", () => {
  assert.ok(isOneEdit("cat", "bat"));
  assert.ok(isOneEdit("cat", "cart"));
  assert.ok(isOneEdit("cart", "cat"));
  assert.ok(isOneEdit("cat", "at"));
  assert.ok(!isOneEdit("cat", "cat"));
  assert.ok(!isOneEdit("cat", "dog"));
  assert.ok(!isOneEdit("cat", "cabin"));
  assert.ok(!isOneEdit("cat", "act"));
});

test("neighbors agree with brute force", () => {
  for (const w of ["cat", "star", "plane", "blue", "stone"]) {
    const brute = DICTIONARY.filter(x => isOneEdit(w, x)).sort();
    assert.deepEqual(graph.neighbors(w).sort(), brute);
  }
});

test("shortest path is valid", () => {
  const p = graph.shortestPath("cold", "warm");
  assert.equal(p[0], "cold"); assert.equal(p.at(-1), "warm");
  for (let i = 1; i < p.length; i++) assert.ok(isOneEdit(p[i - 1], p[i]) && graph.has(p[i]));
});

test("daily puzzle is deterministic, solvable, par 4-6", () => {
  for (const key of ["2026-12-12", "2026-12-13", "2027-02-28", "2028-02-29"]) {
    const a = dailyPuzzle(key, friendly, COMMON, graph), b = dailyPuzzle(key, friendly, COMMON, graph);
    assert.deepEqual(a, b);
    assert.ok(a.par >= 4 && a.par <= 6, `${key} par ${a.par}`);
    assert.ok(a.solution.length - 1 >= a.par);
    assert.ok(a.solution.every(w => friendly.has(w)));
    for (let i = 1; i < a.solution.length; i++) assert.ok(isOneEdit(a.solution[i - 1], a.solution[i]));
  }
});

test("puzzle numbers", () => {
  assert.equal(puzzleNumber("2026-12-12"), 1);
  assert.equal(puzzleNumber("2027-01-01"), 21);
});

test("checkMove", () => {
  assert.ok(checkMove("cat", "bat", graph, ["cat"]).ok);
  assert.ok(!checkMove("cat", "dog", graph, []).ok);
  assert.ok(!checkMove("cat", "bat", graph, ["bat"]).ok);
  assert.ok(!checkMove("cat", "cqt", graph, []).ok);
});

import { shareText } from "../src/game.js";
test("shareText marks back-steps", () => {
  const p = { number: 1, start: "cat", goal: "dog", par: 3 };
  const t = shareText(p, ["cat", "cot", "cat", "cot"], 0, [2]);
  assert.match(t, /🟦⬜🟦/); assert.match(t, /3 strokes/); assert.match(t, /1 back/);
});
