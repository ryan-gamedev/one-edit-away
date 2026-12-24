import { test } from "vitest";
import { dk, must } from "../helpers";
import assert from "node:assert/strict";
import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "../../src/data/words";
import {
  PAR_SLACK,
  knownDegree,
  countRoutes,
  MIN_ENDS,
  MAX_USES,
  MAX_HARD_ROUTES,
  bestPath,
  scoreName,
  type MoveResult,
  type Profile,
  lockStep,
  lockedSearch,
  dailyBunker,
  checkBunkerMove,
  isOneEdit,
  WordGraph,
  dailyPuzzle,
  puzzleNumber,
  checkMove,
  REPEAT_GAP,
  stem,
  contextFor,
  profileOf,
  varietyScore,
} from "../../src/domain";

const graph = new WordGraph(DICTIONARY);
const shortest = (a: string, b: string) => must(graph.shortestPath(a, b));
/** A move that was accepted / refused (fails the test otherwise), so its fields can be read. */
const accepted = (r: MoveResult) => (r.ok ? r : assert.fail("expected the move to be accepted"));
const refused = (r: MoveResult) => (r.ok ? assert.fail("expected the move to be refused") : r);
const friendly = new WordGraph(FRIENDLY),
  known = new WordGraph(KNOWN);
const plain = { friendly, common: COMMON, full: graph };
const withKnown = { ...plain, known };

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
    const brute = DICTIONARY.filter((x) => isOneEdit(w, x)).sort();
    assert.deepEqual(graph.neighbors(w).sort(), brute);
  }
});

test("shortest path is valid", () => {
  const p = shortest("cold", "warm");
  assert.equal(p[0], "cold");
  assert.equal(p.at(-1), "warm");
  for (let i = 1; i < p.length; i++) assert.ok(isOneEdit(p[i - 1], p[i]) && graph.has(p[i]));
});

test("daily puzzle is deterministic, solvable, par 5-7", () => {
  for (const key of ["2026-12-12", "2026-12-13", "2027-02-28", "2028-02-29"].map(dk)) {
    const a = dailyPuzzle(key, plain),
      b = dailyPuzzle(key, plain);
    assert.deepEqual(a, b);
    assert.ok(a.par >= 4 + PAR_SLACK && a.par <= 6 + PAR_SLACK, `${key} par ${a.par}`);
    const solution = must(a.solution);
    assert.ok(solution.length - 1 >= a.par - PAR_SLACK); // nothing beats par - slack
    assert.ok(solution.every((w) => friendly.has(w)));
    for (let i = 1; i < solution.length; i++) assert.ok(isOneEdit(solution[i - 1], solution[i]));
  }
});

test("puzzle numbers", () => {
  assert.equal(puzzleNumber(dk("2026-12-12")), 1);
  assert.equal(puzzleNumber(dk("2027-01-01")), 21);
});

test("checkMove", () => {
  assert.ok(checkMove("cat", "bat", graph).ok);
  assert.ok(checkMove("cat", "cot", graph).ok, "going back to an earlier word is fine");
  assert.equal(refused(checkMove("cat", "at", graph)).reason, "Needs at least 3 letters");
  assert.equal(refused(checkMove("cat", "at", graph)).code, "too_short");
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
  assert.deepEqual(lockStep("farms", 2, "forms"), [2]); // swap a different letter
  assert.deepEqual(lockStep("farms", 1, "forms"), []); // swapping the stuck tile is illegal
  assert.deepEqual(lockStep("form", 2, "forms"), [2]); // add after it
  assert.deepEqual(lockStep("ore", 1, "gore"), [2]); // add before it: it slides right
  assert.deepEqual(lockStep("farms", 2, "fars"), [2]); // remove after it
  assert.deepEqual(lockStep("farms", 2, "arms"), [1]); // remove before it: it slides left
  assert.deepEqual(lockStep("farms", 2, "fams"), []); // removing the stuck tile is illegal
  assert.deepEqual(lockStep("te", 1, "tee").sort(), [1, 2]); // equal letter beside it: either alignment
});

test("checkBunkerMove validates that some edit leaves the stuck tile alone", () => {
  const ok = checkBunkerMove("cart", [2], "card", graph); // swap the last letter: fine
  assert.ok(ok.ok);
  assert.deepEqual(accepted(ok).locks, [2]);
  const bad = checkBunkerMove("cart", [2], "cast", graph); // swaps the stuck r for an s: a real word, but illegal here
  assert.equal(bad.ok, false);
  assert.equal(refused(bad).lock, true);
  assert.match(refused(bad).reason, /bunker letter/);
  assert.ok(!checkBunkerMove("cart", [2], "cat", graph).ok); // removes the stuck r
  assert.deepEqual(accepted(checkBunkerMove("ore", [1], "gore", graph)).locks, [2]); // add before it: the tile slides right
  assert.equal(refused(checkBunkerMove("cart", [2], "xyzzy", graph)).lock, undefined); // non-words fail for the usual reason first
  // an equal letter added beside the stuck tile leaves two candidates, and either can carry on
  const amb = checkBunkerMove("be", [1], "bee", graph);
  const places = must(accepted(amb).locks);
  assert.deepEqual([...places].sort(), [1, 2]);
  assert.ok(checkBunkerMove("bee", places, "beet", graph).ok);
  assert.ok(checkBunkerMove("bee", places, "bet", graph).ok); // removing/swapping the other e is fine
});

test("lockedSearch honours the lock and is never shorter than the free search", () => {
  const free = shortest("farms", "lord").length - 1;
  for (const lock of [0, 1, 2, 3, 4]) {
    const r = lockedSearch(graph, "farms", lock, { goal: "lord" });
    if (r) assert.ok(r.d >= free);
  }
});

test("daily bunker puzzles are deterministic, solvable with the stuck tile, par 4-6", () => {
  for (const key of ["2026-12-12", "2026-12-13", "2027-02-01"].map(dk)) {
    const a = dailyBunker(key, plain),
      b = dailyBunker(key, plain);
    assert.deepEqual(a, b);
    assert.ok(a.par >= 3 + PAR_SLACK && a.par <= 5 + PAR_SLACK, `${key} par ${a.par}`);
    const lock = must(a.lock);
    const r = must(lockedSearch(graph, a.start, lock, { goal: a.goal }));
    assert.equal(r.d, a.par - PAR_SLACK);
    // replay the route, tracking the tile: every step must be legal and the stuck letter must never change
    let L = lock;
    const ch = a.start[L];
    for (let i = 1; i < r.path.length; i++) {
      const next = lockStep(r.path[i - 1], L, r.path[i]);
      assert.ok(next.length, `${r.path[i - 1]} -> ${r.path[i]}`);
      L = next[0];
      assert.equal(r.path[i][L], ch);
    }
  }
});

test("prebuilt bunker table: played days are pinned, 400 days", async () => {
  const { BUNKERS } = await import("../../src/data/bunkers");
  assert.deepEqual(BUNKERS[dk("2026-12-12")], ["boss", "blow", 4, 1]); // already played: never regenerate
  assert.equal(Object.keys(BUNKERS).length, 400);
});

test("bestPath: a true-minimum route, as made of known words as possible", () => {
  const rank = new Map(FRIENDLY.map((w, i) => [w, i]));
  for (const [s, g] of [
    ["cold", "warm"],
    ["guns", "horn"],
    ["thin", "seek"],
  ]) {
    const b = must(bestPath(graph, s, g, { rank })),
      min = shortest(s, g).length;
    assert.equal(b.path.length, min); // never longer than the true minimum
    assert.ok(b.path[0] === s && b.path.at(-1) === g);
    for (let i = 1; i < b.path.length; i++) assert.ok(isOneEdit(b.path[i - 1], b.path[i]) && graph.has(b.path[i]));
    assert.ok(b.path.filter((w) => !rank.has(w)).length <= shortest(s, g).filter((w) => !rank.has(w)).length); // no worse than BFS's arbitrary pick
    assert.deepEqual(bestPath(graph, s, g, { rank }), b); // deterministic
  }
  const b = must(bestPath(graph, "meet", "crest", { rank, lock: 3 })); // Bunker: matches the locked search and keeps the tile alive
  assert.equal(b.path.length - 1, must(lockedSearch(graph, "meet", 3, { goal: "crest" })).d);
  for (let i = 1; i < b.path.length; i++)
    assert.ok(lockStep(b.path[i - 1], b.locks[i - 1], b.path[i]).includes(b.locks[i]));
});

test("prebuilt tables: every start/goal has 2+ known-word neighbours, no word is overused, no hard par-7s", async () => {
  const { PUZZLES } = await import("../../src/data/puzzles"),
    { BUNKERS } = await import("../../src/data/bunkers");
  const KEEP = "2026-12-14"; // already-played days keep their original puzzle and are exempt
  const SPECIALS = ["2026-12-24"]; // hand-picked in build-daily.ts: exempt from the route-count rule
  for (const [name, table] of [
    ["classic", PUZZLES],
    ["bunker", BUNKERS],
  ]) {
    const uses = new Map();
    for (const [date, [s, g, par]] of Object.entries(table)) {
      for (const w of [s, g]) uses.set(w, (uses.get(w) ?? 0) + 1);
      if (date <= KEEP) continue;
      for (const w of [s, g])
        assert.ok(
          knownDegree(known, w) >= MIN_ENDS,
          `${name} ${date}: ${w} has ${knownDegree(known, w)} known neighbours`,
        );
      if (name === "classic" && par >= 7 && !SPECIALS.includes(date))
        assert.ok(countRoutes(known, s, g) > MAX_HARD_ROUTES, `${name} ${date}: par ${par} with a near-unique route`);
    }
    for (const [w, n] of uses) assert.ok(n <= MAX_USES + 1, `${name}: ${w} used ${n} times`); // +1 slack: kept days can add to a word before the cap applies
  }
});

test("obscure words are not offered as known words", () => {
  for (const w of ["sen", "wen", "bon", "los", "lire", "hors"]) assert.ok(!known.has(w), w);
});

test("shareText marks archive and replay rounds so they never read as the daily score", async () => {
  const { shareText } = await import("../../src/domain");
  const p = { number: 3, par: 5, start: "slot", goal: "lung", bunker: false };
  const path = ["slot", "lot", "log", "lug", "lung"];
  assert.ok(!/\(/.test(shareText(p, path).split("\n")[0]));
  assert.match(shareText(p, path, { tag: "archive" }).split("\n")[0], /#3 \(archive\) ·/);
  assert.match(shareText(p, path, { tag: "replay" }).split("\n")[0], /#3 \(replay\) ·/);
});

const PLAYED_THROUGH = "2026-12-16"; // keep in step with `build:daily --keep-through`

test("prebuilt tables: no start/goal word repeats within 30 days, across both modes", async () => {
  const { PUZZLES } = await import("../../src/data/puzzles"),
    { BUNKERS } = await import("../../src/data/bunkers");
  assert.ok(REPEAT_GAP >= 30);
  const last = new Map(); // word stem -> puzzle number it was last the start/goal of
  for (const date of Object.keys(PUZZLES).sort()) {
    const day = puzzleNumber(dk(date));
    for (const w of [PUZZLES[date][0], PUZZLES[date][1], BUNKERS[date][0], BUNKERS[date][1]].map(stem)) {
      // days up to PLAYED_THROUGH shipped before the rule and are frozen as played (cord ran on 12-14 and 12-15)
      if (date > PLAYED_THROUGH && last.has(w) && last.get(w) !== day)
        assert.ok(day - last.get(w) > 30, `${w} repeats after ${day - last.get(w)} days (${date})`);
      last.set(w, day);
    }
    assert.notEqual(stem(PUZZLES[date][0]), stem(PUZZLES[date][1]));
  }
});

test("scheduler: blocked words are never picked, and variety scoring prefers a fresh shape", () => {
  const hist = [
    profileOf({ day: 10, mode: "classic", start: "slot", goal: "lung", par: 6 }, [
      "slot",
      "slut",
      "slug",
      "lug",
      "lung",
    ]),
  ];
  const ctx = contextFor(hist, 11);
  assert.ok(ctx.blocked.has("slot") && ctx.blocked.has("lung"));
  assert.ok(!contextFor(hist, 10 + REPEAT_GAP + 1).blocked.has("slot")); // free again after the window
  for (const key of ["2027-03-01", "2027-03-02"].map(dk)) {
    const p = dailyPuzzle(key, withKnown, { ctx }),
      q = dailyPuzzle(key, withKnown, { ctx });
    assert.deepEqual(p, q); // still deterministic
    for (const w of [p.start, p.goal]) assert.ok(!ctx.blocked.has(stem(w)), `${key}: ${w} is blocked`);
  }
  const same: Profile = {
    day: 1,
    mode: "classic",
    start: "slap",
    goal: "bird",
    par: 6,
    lock: -1,
    kinds: { s: 4, a: 0, r: 0 },
  };
  const fresh: Profile = {
    day: 2,
    mode: "classic",
    start: "moon",
    goal: "cheese",
    par: 5,
    lock: -1,
    kinds: { s: 1, a: 2, r: 1 },
  };
  assert.ok(varietyScore(fresh, hist) > varietyScore(same, hist));
});
