import { test } from "vitest";
import assert from "node:assert/strict";
import { DICTIONARY, KNOWN } from "../../src/data/words";
import {
  WordGraph,
  editKind,
  eventsFor,
  initialApp,
  knownRank,
  practicePuzzle,
  practiceStep,
  tryMove,
  puzzleFromRow,
  reduce,
  bestPath,
  type Action,
  type AppState,
  type DayKey,
} from "../../src/domain";

const day = "2026-12-21" as DayKey;
const words = { graph: new WordGraph(DICTIONARY), rank: knownRank(new WordGraph(KNOWN)) };
const run = (app: AppState, ...actions: Action[]) => actions.reduce(reduce, app);
const today = puzzleFromRow(day, "classic", { start: "cat", goal: "dog", par: 4 });
/** Today's hole with one stroke played. */
const midRound = () =>
  run(initialApp("classic", day), { type: "loaded", puzzle: today }, { type: "step", word: "cot" });

test("each practice puzzle is a three-move hole that uses all three edits", () => {
  for (const mode of ["classic", "bunker"] as const) {
    const p = practicePuzzle(day, mode)!;
    const route = bestPath(words.graph, p.start, p.goal, { rank: words.rank, lock: p.lock })!.path;
    assert.equal(route.length - 1, p.par - 1, route.join(">"));
    const kinds = route.slice(1).map((w, i) => editKind(route[i]!, w));
    assert.deepEqual([...kinds].sort(), ["+", "-", "~"], route.join(">"));
  }
  assert.equal(practicePuzzle(day, "back9"), null);
});

test("the Bunker practice moves its stuck tile", () => {
  const p = practicePuzzle(day, "bunker")!;
  const { locks } = bestPath(words.graph, p.start, p.goal, { rank: words.rank, lock: p.lock })!;
  assert.notEqual(locks.at(-1), locks[0]);
});

test("each scripted move is legal, and is the only one accepted", () => {
  const dict = new Set(DICTIONARY);
  for (const mode of ["classic", "bunker"] as const) {
    const puzzle = practicePuzzle(day, mode)!;
    let app = run(initialApp(mode, day), { type: "loaded", puzzle }, { type: "practice", puzzle });
    for (let i = 0; app.game.phase === "playing"; i++) {
      const { word } = practiceStep(mode, i)!;
      assert.equal(tryMove(app.game, "zzz", dict).ok, false);
      const r = tryMove(app.game, word, dict);
      assert.ok(r.ok, word);
      app = run(app, { type: "step", word: r.word, locks: r.locks });
    }
    assert.equal(app.game.phase, "finished");
  }
});

test("ending practice puts today's game back as it was", () => {
  const real = midRound();
  const practice = run(real, { type: "practice", puzzle: practicePuzzle(day, "classic")! });
  assert.equal(practice.game.phase === "playing" && practice.game.puzzle.number, 0);
  const won = run(practice, ...["cat", "car", "care"].map((word): Action => ({ type: "step", word })));
  assert.equal(won.game.phase, "finished");
  assert.equal(run(won, { type: "replay" }), won);
  assert.equal(run(won, { type: "endPractice" }).game, real.game);
});

test("changing mode during practice parks the real game, not the practice one", () => {
  const real = midRound();
  const away = run(
    real,
    { type: "practice", puzzle: practicePuzzle(day, "classic")! },
    { type: "load", mode: "bunker", day },
  );
  assert.equal(away.parked.classic, real.game);
});

test("practice reports no events", () => {
  const real = midRound();
  const action: Action = { type: "practice", puzzle: practicePuzzle(day, "classic")! };
  const practice = reduce(real, action);
  assert.deepEqual(eventsFor(practice, action, real, true), []);
  const step: Action = { type: "step", word: "cat" };
  assert.deepEqual(eventsFor(reduce(practice, step), step, practice, true), []);
});
