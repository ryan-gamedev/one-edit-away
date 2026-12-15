import { test } from "vitest";
import assert from "node:assert/strict";
import {
  initialApp,
  isLive,
  puzzleFromRow,
  reduce,
  rulesFor,
  tryMove,
  type AppState,
  type Live,
  type Mode,
  type Puzzle,
  type Saved,
} from "../../src/domain";
import { dk, must } from "../helpers";

const DAY = dk("2026-12-12");
const dict = new Set(["swim", "slim", "slit", "sit", "fits", "fit", "fist", "fits"]);
const classic = puzzleFromRow(DAY, "classic", { start: "swim", goal: "fit", par: 4 });
const bunker = puzzleFromRow(DAY, "bunker", { start: "swim", goal: "fits", par: 5, lock: 1 });

const live = (app: AppState): Live => {
  if (!isLive(app.game)) throw new Error(`not live: ${app.game.phase}`);
  return app.game;
};

const loaded = (mode: Mode, puzzle: Puzzle, saved?: Saved): AppState =>
  reduce(reduce(initialApp(mode, DAY), { type: "load", mode, day: DAY }), { type: "loaded", puzzle, saved });

test("a game starts loading, becomes playing, and fails into an error state", () => {
  const app = initialApp("classic", DAY);
  assert.equal(app.game.phase, "loading");
  const failed = reduce(app, { type: "failed", message: "offline" });
  assert.deepEqual(failed.game, { phase: "error", mode: "classic", day: DAY, message: "offline" });
  assert.equal(loaded("classic", classic).game.phase, "playing");
  assert.equal(reduce(failed, { type: "step", word: "slim" }), failed, "no moves without a puzzle");
});

test("steps extend the round and the last word finishes it", () => {
  let app = loaded("classic", classic);
  for (const word of ["slim", "slit", "sit"]) app = reduce(app, { type: "step", word });
  assert.equal(app.game.phase, "playing");
  app = reduce(app, { type: "step", word: "fit" });
  assert.equal(app.game.phase, "finished");
  assert.deepEqual(live(app).round.path, ["swim", "slim", "slit", "sit", "fit"]);
  assert.equal(reduce(app, { type: "step", word: "fist" }), app, "a finished game takes no more strokes");
});

test("restart and undo count as mulligans and need a stroke to take back", () => {
  let app = loaded("classic", classic);
  assert.equal(reduce(app, { type: "undo" }), app);
  app = reduce(reduce(app, { type: "step", word: "slim" }), { type: "step", word: "slit" });
  const undone = reduce(app, { type: "undo" });
  assert.deepEqual([live(undone).round.path, live(undone).round.tb], [["swim", "slim"], 1]);
  const restarted = reduce(app, { type: "restart" });
  assert.deepEqual([live(restarted).round.path, live(restarted).round.tb], [["swim"], 1]);
});

test("Bunker carries the stuck tile's places with every stroke, and undo drops them", () => {
  let app = loaded("bunker", bunker);
  assert.deepEqual(live(app).round.locks, [[1]]);
  app = reduce(app, { type: "step", word: "swims", locks: [1] });
  assert.deepEqual(live(app).round.locks, [[1], [1]]);
  assert.deepEqual(live(reduce(app, { type: "undo" })).round.locks, [[1]]);
  assert.deepEqual(live(reduce(app, { type: "restart" })).round.locks, [[1]]);
});

test("the rules judge a move: Classic ignores the tile, Bunker refuses to edit it", () => {
  const c = live(loaded("classic", classic));
  assert.deepEqual(tryMove(c, "slim", dict), { ok: true, word: "slim" });
  assert.equal(tryMove(c, "xyz", dict).ok, false);
  const b = live(loaded("bunker", bunker));
  assert.equal(tryMove(b, "slim", dict).ok, false, "w is swim's stuck tile index 1 (w)");
  assert.equal(tryMove(b, "swims", new Set([...dict, "swims"])).ok, true);
  assert.equal(rulesFor("bunker").stuckLetter(bunker), "w");
  assert.equal(rulesFor("classic").stuckLetter(classic), null);
});

test("switching modes parks one game and brings the other back", () => {
  let app = reduce(loaded("classic", classic), { type: "step", word: "slim" });
  app = reduce(app, { type: "load", mode: "bunker", day: DAY });
  assert.equal(app.game.phase, "loading");
  assert.equal(must(app.parked.classic).round.path.length, 2);
  app = reduce(app, { type: "loaded", puzzle: bunker });
  app = reduce(app, { type: "load", mode: "classic", day: DAY });
  assert.deepEqual(live(app).round.path, ["swim", "slim"]);
  assert.ok(isLive(must(app.parked.bunker)));
});

test("a replay is a throwaway round and ends on the saved scorecard", () => {
  let app = loaded("classic", classic, {
    round: { path: ["swim", "slim", "slit", "sit", "fit"], locks: [], tb: 0 },
    stats: { played: 3, streak: 1, best: 1, lastDay: null, birdies: 0, perfect: 0 },
  });
  assert.equal(app.game.phase, "finished", "a saved finished game loads finished");
  app = reduce(app, { type: "replay" });
  assert.equal(app.game.phase, "playing");
  assert.equal(live(app).round.tb, 1);
  assert.equal(must(must(live(app).replay).stats).played, 3);
  app = reduce(app, { type: "endReplay" });
  assert.equal(app.game.phase, "finished");
  assert.equal(live(app).round.path.length, 5);
  assert.equal(live(app).replay, null);
});
