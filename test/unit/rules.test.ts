import { test } from "vitest";
import assert from "node:assert/strict";
import { dk, must } from "../helpers";
import { puzzleFromRow, rowOf, rulesOfPuzzle, shareText, puzzleNumber } from "../../src/domain";
import { localSource } from "../../src/puzzles/local-source";
import { PUZZLES } from "../../src/data/puzzles";
import { BUNKERS } from "../../src/data/bunkers";

test("rows round-trip through puzzles and name their rule set", () => {
  const c = puzzleFromRow(dk("2026-12-12"), "classic", { start: "swim", goal: "fits", par: 5 });
  assert.deepEqual(rowOf(c), { start: "swim", goal: "fits", par: 5 });
  assert.equal(rulesOfPuzzle(c).id, "classic");
  assert.equal(c.lock, -1);
  const b = puzzleFromRow(dk("2026-12-12"), "bunker", { start: "race", goal: "plan", par: 5, lock: 1 });
  assert.deepEqual(rowOf(b), { start: "race", goal: "plan", par: 5, lock: 1 });
  assert.equal(rulesOfPuzzle(b).id, "bunker");
  assert.equal(b.number, puzzleNumber(dk("2026-12-12")));
  assert.match(shareText(b, ["race", "pace", "place", "plane", "plan"]), /stuck A/);
});

test("the local source serves prebuilt rows instantly and refuses nothing it can compute", async () => {
  const day = dk(must(Object.keys(PUZZLES)[3]));
  const [start, goal, par] = PUZZLES[day];
  assert.deepEqual(localSource.peekRow(day, "classic"), { start, goal, par });
  const [bs, bg, bp, bl] = BUNKERS[day];
  assert.deepEqual(await localSource.getPuzzleRow(day, "bunker"), { start: bs, goal: bg, par: bp, lock: bl });
  assert.equal(localSource.peekRow(dk("2031-01-01"), "classic"), null); // beyond the tables: needs a live search
  const b9 = localSource.peekRow(day, "back9", 1);
  assert.ok(b9?.hazards && b9.hazards.length >= 2);
  const p9 = puzzleFromRow(day, "back9", b9, 1);
  assert.equal(rulesOfPuzzle(p9).id, "back9");
  assert.deepEqual(rowOf(p9), b9);
});
