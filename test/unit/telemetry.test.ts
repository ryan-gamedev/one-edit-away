import { test } from "vitest";
import assert from "node:assert/strict";
import {
  EVENT_NAMES,
  eventsFor,
  initialApp,
  puzzleFromRow,
  reduce,
  type Action,
  type AppState,
  type GameEvent,
  rejectEvents,
  isLive,
  REJECT_REASONS,
} from "../../src/domain";
import { createOutbox, type OutboxDeps } from "../../src/state/outbox";
import { EVENTS, MAX_EVENTS, REASONS, parseBatch } from "../../worker/src/validate";
import { dk } from "../helpers";

const DAY = dk("2026-12-12");
const puzzle = puzzleFromRow(DAY, "classic", { start: "swim", goal: "slim", par: 2 });

/** Run actions through the reducer and collect what telemetry would report. */
function run(actions: Action[], liveDay = true): GameEvent[] {
  let app: AppState = reduce(initialApp("classic", DAY), { type: "load", mode: "classic", day: DAY });
  const out: GameEvent[] = [];
  for (const a of actions) {
    const prev = app;
    app = reduce(prev, a);
    if (app !== prev) out.push(...eventsFor(app, a, prev, liveDay));
  }
  return out;
}
const loaded: Action = { type: "loaded", puzzle };

test("a hole reports view, first stroke, then finish with its score", () => {
  const evs = run([loaded, { type: "step", word: "swim" }, { type: "step", word: "slim" }]);
  assert.deepEqual(
    evs.map((e) => e.e),
    ["view", "first_stroke", "finish"],
  );
  assert.deepEqual(evs[2], { e: "finish", mode: "classic", n: puzzle.number, live: true, strokes: 2, par: 2, tb: 0 });
});

test("undo and restart are reported; a rejected one is not", () => {
  const evs = run([loaded, { type: "undo" }, { type: "step", word: "swim" }, { type: "undo" }, { type: "restart" }]);
  assert.deepEqual(
    evs.map((e) => e.e),
    ["view", "first_stroke", "undo"],
    "undo on the tee does nothing, and neither does restart once back there",
  );
});

test("a replay reports itself but never its strokes or finish", () => {
  const evs = run([
    loaded,
    { type: "step", word: "swim" },
    { type: "step", word: "slim" },
    { type: "replay" },
    { type: "step", word: "swim" },
    { type: "step", word: "slim" },
  ]);
  assert.deepEqual(
    evs.map((e) => e.e),
    ["view", "first_stroke", "finish", "replay"],
  );
});

test("events carry no words: only the fields in the schema", () => {
  const evs = run([loaded, { type: "step", word: "swim" }, { type: "step", word: "slim" }], false);
  for (const ev of evs) {
    assert.ok(Object.keys(ev).every((k) => ["e", "mode", "n", "live", "strokes", "par", "tb"].includes(k)));
    assert.equal(ev.live, false, "archive days are marked");
  }
});

// ---- the queue ----

function rig(over: Partial<OutboxDeps> = {}) {
  const posts: { url: string; body: string }[] = [];
  const timers: (() => void)[] = [];
  const t = createOutbox({
    url: "https://t.example/e",
    pid: () => "0123456789abcdef0123",
    allowed: () => true,
    post: (url, body) => void posts.push({ url, body }),
    later: (fn) => void timers.push(fn),
    ...over,
  });
  return { t, posts, timers };
}
const ev: GameEvent = { e: "view", mode: "classic", n: 1, live: true };

test("events are batched and sent on the timer, as one post", () => {
  const { t, posts, timers } = rig();
  t.track(ev);
  t.track({ ...ev, e: "share" });
  assert.equal(posts.length, 0);
  assert.equal(timers.length, 1, "one timer for the batch");
  timers[0]?.();
  assert.equal(posts.length, 1);
  assert.equal(JSON.parse(posts[0]?.body ?? "{}").events.length, 2);
});

test("a full batch goes at once, and flush sends what is left", () => {
  const { t, posts } = rig();
  for (let i = 0; i < 10; i++) t.track(ev);
  assert.equal(posts.length, 1);
  t.track(ev);
  t.flush();
  assert.equal(posts.length, 2);
  t.flush();
  assert.equal(posts.length, 2, "nothing queued, nothing sent");
});

test("nothing is queued or sent when there is no url or the person opted out", () => {
  for (const over of [{ url: "" }, { allowed: () => false }]) {
    const { t, posts, timers } = rig(over);
    t.track(ev);
    t.flush();
    assert.equal(posts.length + timers.length, 0);
  }
});

test("opting out after events were queued drops them", () => {
  let ok = true;
  const { t, posts } = rig({ allowed: () => ok });
  t.track(ev);
  ok = false;
  t.flush();
  assert.equal(posts.length, 0);
});

test("a failing network never throws into the game", () => {
  const { t } = rig({
    post: () => {
      throw new Error("offline");
    },
  });
  t.track(ev);
  t.flush();
});

// ---- the server's validator ----

const body = (events: unknown[], pid = "0123456789abcdef0123") => JSON.stringify({ pid, events });

test("the server accepts exactly the events the game sends", () => {
  assert.deepEqual([...EVENTS], [...EVENT_NAMES]);
  const real = run([loaded, { type: "step", word: "swim" }, { type: "step", word: "slim" }]);
  const parsed = parseBatch(body(real));
  assert.equal(parsed?.rows.length, real.length);
  assert.equal(parsed?.rows[2]?.strokes, 2);
  assert.equal(parsed?.rows[0]?.strokes, null);
});

test("the server refuses anything off-spec", () => {
  const good = { e: "view", mode: "classic", n: 3, live: true };
  assert.ok(parseBatch(body([good])));
  const bad: [string, string][] = [
    ["not json", "{nope"],
    ["empty batch", body([])],
    ["oversized batch", body(Array.from({ length: MAX_EVENTS + 1 }, () => good))],
    ["unknown event", body([{ ...good, e: "keylog" }])],
    ["unknown mode", body([{ ...good, mode: "hard" }])],
    ["bad puzzle number", body([{ ...good, n: 0 }])],
    ["live not boolean", body([{ ...good, live: "yes" }])],
    ["strokes out of range", body([{ ...good, strokes: 1000 }])],
    ["fractional par", body([{ ...good, par: 2.5 }])],
    ["pid too short", body([good], "abc")],
    ["pid with other characters", body([good], "zzzzzzzzzzzzzzzzzzzz")],
    ["events not an array", JSON.stringify({ pid: "0123456789abcdef0123", events: good })],
    ["too large", body([good]) + " ".repeat(9000)],
  ];
  for (const [why, text] of bad) assert.equal(parseBatch(text), null, why);
});

test("unknown extra fields are dropped, not stored", () => {
  const parsed = parseBatch(body([{ e: "view", mode: "bunker", n: 3, live: false, word: "swim", path: ["swim"] }]));
  assert.deepEqual(Object.keys(parsed?.rows[0] ?? {}).sort(), [
    "e",
    "live",
    "mode",
    "n",
    "par",
    "strokes",
    "tb",
    "why",
  ]);
});

test("a refused word reports its reason code and nothing else, except in a replay", () => {
  const app = reduce(reduce(initialApp("classic", DAY), { type: "load", mode: "classic", day: DAY }), loaded);
  assert.ok(isLive(app.game));
  assert.deepEqual(rejectEvents("not_in_list", app.game, true), [
    { e: "reject", mode: "classic", n: puzzle.number, live: true, why: "not_in_list" },
  ]);
  assert.deepEqual(
    rejectEvents("not_in_list", { ...app.game, replay: { round: app.game.round, stats: null } }, true),
    [],
  );
});

test("the server takes only known reason codes, and only on a reject", () => {
  assert.deepEqual([...REASONS], [...REJECT_REASONS]);
  const base = { mode: "classic", n: 3, live: true };
  for (const why of REJECT_REASONS) assert.equal(parseBatch(body([{ ...base, e: "reject", why }]))?.rows[0]?.why, why);
  assert.equal(parseBatch(body([{ ...base, e: "reject" }])), null);
  assert.equal(parseBatch(body([{ ...base, e: "reject", why: "xyzzy" }])), null);
  assert.equal(parseBatch(body([{ ...base, e: "view", why: "empty" }])), null);
});
