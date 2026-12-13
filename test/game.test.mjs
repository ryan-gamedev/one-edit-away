import test from "node:test";
import assert from "node:assert/strict";
import { DICTIONARY, FRIENDLY, COMMON } from "../data/words.js";
import { PAR_SLACK, scoreName, lockStep, lockedSearch, dailyBunker, checkBunkerMove, isOneEdit, WordGraph, dailyPuzzle, puzzleNumber, checkMove } from "../src/game.js";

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

test("daily puzzle is deterministic, solvable, par 5-7", () => {
  for (const key of ["2026-12-12", "2026-12-13", "2027-02-28", "2028-02-29"]) {
    const a = dailyPuzzle(key, friendly, COMMON, graph), b = dailyPuzzle(key, friendly, COMMON, graph);
    assert.deepEqual(a, b);
    assert.ok(a.par >= 4 + PAR_SLACK && a.par <= 6 + PAR_SLACK, `${key} par ${a.par}`);
    assert.ok(a.solution.length - 1 >= a.par - PAR_SLACK);   // nothing beats par - slack
    assert.ok(a.solution.every(w => friendly.has(w)));
    for (let i = 1; i < a.solution.length; i++) assert.ok(isOneEdit(a.solution[i - 1], a.solution[i]));
  }
});

test("puzzle numbers", () => {
  assert.equal(puzzleNumber("2026-12-12"), 1);
  assert.equal(puzzleNumber("2027-01-01"), 21);
});

test("checkMove", () => {
  assert.ok(checkMove("cat", "bat", graph).ok);
  assert.ok(checkMove("cat", "cot", graph).ok, "going back to an earlier word is fine");
  assert.ok(!checkMove("cat", "dog", graph).ok);
  assert.ok(!checkMove("cat", "cqt", graph).ok);
});

test("scoreName: optimal route is a birdie, par is the target", () => {
  assert.equal(scoreName(4, 5), "Birdie");
  assert.equal(scoreName(5, 5), "Par");
  assert.equal(scoreName(6, 5), "Bogey");
  assert.equal(scoreName(8, 5), "Triple bogey");
});

test("lockStep: the stuck tile survives swaps, adds and removes elsewhere", () => {
  assert.deepEqual(lockStep("farms", 2, "forms"), [2]);        // swap a different letter
  assert.deepEqual(lockStep("farms", 1, "forms"), []);         // swapping the stuck tile is illegal
  assert.deepEqual(lockStep("form", 2, "forms"), [2]);         // add after it
  assert.deepEqual(lockStep("ore", 1, "gore"), [2]);          // add before it: it slides right
  assert.deepEqual(lockStep("farms", 2, "fars"), [2]);         // remove after it
  assert.deepEqual(lockStep("farms", 2, "arms"), [1]);         // remove before it: it slides left
  assert.deepEqual(lockStep("farms", 2, "fams"), []);          // removing the stuck tile is illegal
  assert.deepEqual(lockStep("te", 1, "tee").sort(), [1, 2]);   // equal letter beside it: either alignment
});

test("checkBunkerMove validates that some edit leaves the stuck tile alone", () => {
  const ok = checkBunkerMove("cart", [2], "card", graph);                   // swap the last letter: fine
  assert.ok(ok.ok); assert.deepEqual(ok.locks, [2]);
  const bad = checkBunkerMove("cart", [2], "cast", graph);                  // swaps the stuck r for an s: a real word, but illegal here
  assert.equal(bad.ok, false); assert.equal(bad.lock, true); assert.match(bad.reason, /R/);
  assert.ok(!checkBunkerMove("cart", [2], "cat", graph).ok);                // removes the stuck r
  assert.deepEqual(checkBunkerMove("ore", [1], "gore", graph).locks, [2]);  // add before it: the tile slides right
  assert.equal(checkBunkerMove("cart", [2], "xyzzy", graph).lock, undefined); // non-words fail for the usual reason first
  // an equal letter added beside the stuck tile leaves two candidates, and either can carry on
  const amb = checkBunkerMove("be", [1], "bee", graph);
  assert.deepEqual(amb.locks.sort(), [1, 2]);
  assert.ok(checkBunkerMove("bee", amb.locks, "beet", graph).ok);
  assert.ok(checkBunkerMove("bee", amb.locks, "bet", graph).ok);          // removing/swapping the other e is fine
});

test("lockedSearch honours the lock and is never shorter than the free search", () => {
  const free = graph.shortestPath("farms", "lord").length - 1;
  for (const lock of [0, 1, 2, 3, 4]) {
    const r = lockedSearch(graph, "farms", lock, { goal: "lord" });
    if (r) assert.ok(r.d >= free);
  }
});

test("daily bunker puzzles are deterministic, solvable with the stuck tile, par 4-6", () => {
  for (const key of ["2026-12-12", "2026-12-13", "2027-02-01"]) {
    const a = dailyBunker(key, friendly, COMMON, graph), b = dailyBunker(key, friendly, COMMON, graph);
    assert.deepEqual(a, b);
    assert.ok(a.par >= 3 + PAR_SLACK && a.par <= 5 + PAR_SLACK, `${key} par ${a.par}`);
    const r = lockedSearch(graph, a.start, a.lock, { goal: a.goal });
    assert.equal(r.d, a.par - PAR_SLACK);
    // replay the route, tracking the tile: every step must be legal and the stuck letter must never change
    let L = a.lock; const ch = a.start[L];
    for (let i = 1; i < r.path.length; i++) {
      const next = lockStep(r.path[i - 1], L, r.path[i]); assert.ok(next.length, `${r.path[i - 1]} -> ${r.path[i]}`);
      L = next[0]; assert.equal(r.path[i][L], ch);
    }
  }
});

test("prebuilt bunker table matches the generator", async () => {
  const { BUNKERS } = await import("../data/bunkers.js");
  const hit = BUNKERS["2026-12-12"], p = dailyBunker("2026-12-12", friendly, COMMON, graph);
  assert.deepEqual(hit, [p.start, p.goal, p.par, p.lock]);
  assert.equal(Object.keys(BUNKERS).length, 400);
});
