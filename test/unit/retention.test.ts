import { test } from "vitest";
import assert from "node:assert/strict";
import {
  EPOCH,
  addDays,
  beatShare,
  crowdUrl,
  historyStreak,
  monthGrid,
  parseCrowd,
  streakAfter,
  tierOf,
  type PlayedEntry,
} from "../../src/domain";
import { crowdBody, parseCrowdQuery } from "../../worker/src/validate";
import { dk } from "../helpers";

test("addDays crosses month and year ends", () => {
  assert.equal(addDays(dk("2026-12-31"), 1), "2027-01-01");
  assert.equal(addDays(dk("2026-03-01"), -1), "2026-02-28");
});

test("tiers are the scorecard's badge names", () => {
  assert.equal(tierOf(4, 5), "birdie");
  assert.equal(tierOf(5, 5), "par");
  assert.equal(tierOf(6, 5), "bogey");
  assert.equal(tierOf(7, 5), "double");
  assert.equal(tierOf(8, 5), "rough");
  assert.equal(tierOf(12, 5), "rough");
});

test("a streak grows when yesterday was played and starts again otherwise", () => {
  const today = dk("2026-12-18");
  assert.deepEqual(streakAfter({ streak: 3, lastDay: "2026-12-17" }, today), { streak: 4, kept: true });
  assert.deepEqual(streakAfter({ streak: 0, lastDay: null }, today), { streak: 1, kept: false });
  assert.deepEqual(streakAfter({ streak: 5, lastDay: "2026-12-16" }, today), { streak: 1, kept: false });
});

test("the streak counts days with a hole played in any mode, straight from the log", () => {
  const log = [
    { d: "2026-12-17" }, // both modes
    { d: "2026-12-17" },
    { d: "2026-12-18" }, // Bunker only
    { d: "2026-12-19" }, // Classic only
  ];
  assert.deepEqual(historyStreak(log, dk("2026-12-19")), { current: 3, best: 3 });
  assert.equal(
    historyStreak(log, dk("2026-12-20")).current,
    3,
    "today not yet played: still running through yesterday",
  );
  assert.equal(historyStreak(log, dk("2026-12-21")).current, 0, "a missed day ends it");
  assert.deepEqual(historyStreak([{ d: "2026-12-12" }, { d: "2026-12-13" }, { d: "2026-12-16" }], dk("2026-12-16")), {
    current: 1,
    best: 2,
  });
  assert.deepEqual(historyStreak([], dk("2026-12-16")), { current: 0, best: 0 });
});

test("the month grid marks played, open, future and pre-launch days, coloured by the day's best tier", () => {
  const log: PlayedEntry[] = [
    { d: "2026-12-12", m: "c", n: 1, s: 7, p: 7 },
    { d: "2026-12-12", m: "b", n: 1, s: 5, p: 7 },
    { d: "2026-12-14", m: "c", n: 3, s: 9, p: 7 },
  ];
  const g = monthGrid("2026-12", dk("2026-12-18"), EPOCH, log);
  const kind = (d: number) => g.cells[d - 1]?.kind;
  assert.equal(g.lead, 2, "Dec 1 2026 is a Tuesday");
  assert.equal(kind(11), "prelaunch");
  assert.equal(kind(12), "played");
  assert.equal(g.cells[11]?.tier, "birdie");
  assert.equal(g.cells[13]?.tier, "double");
  assert.equal(kind(13), "missed", "between the first play and yesterday, nothing played");
  assert.equal(kind(15), "missed");
  assert.equal(kind(18), "open", "today, not played yet");
  assert.equal(kind(19), "future");
  assert.equal(g.played, 3);
  assert.equal(kind(1), "prelaunch");
  const fresh = monthGrid("2026-12", dk("2026-12-18"), EPOCH, []);
  assert.equal(fresh.cells[14]?.kind, "open", "before anything is played nothing is missed");
  const oneMode = monthGrid("2026-12", dk("2026-12-18"), EPOCH, [
    ...log,
    { d: "2026-12-15", m: "b", n: 4, s: 6, p: 7 },
  ]);
  assert.equal(oneMode.cells[14]?.kind, "played", "one mode played is not a miss");
});

const crowd = { total: 100, counts: { 6: 5, 7: 14, 8: 27, 9: 25, 10: 16, 11: 13 } };

test("you beat the players with more strokes; same is the exact tie", () => {
  assert.deepEqual(beatShare(crowd, 8), { beat: 54, same: 27 });
  assert.deepEqual(beatShare(crowd, 5), { beat: 100, same: 0 });
  assert.deepEqual(beatShare(crowd, 20), { beat: 0, same: 0 });
  assert.deepEqual(beatShare({ total: 0, counts: {} }, 4), { beat: 0, same: 0 });
});

test("a server answer is checked before use", () => {
  assert.deepEqual(parseCrowd({ total: 9, counts: { "4": 4, "5": 5 } }), { total: 9, counts: { 4: 4, 5: 5 } });
  assert.equal(parseCrowd(null), null);
  assert.equal(parseCrowd({ counts: { x: 1 } }), null);
  assert.equal(parseCrowd({ counts: { "4": -1 } }), null);
  assert.equal(parseCrowd({ counts: [1] }), null);
  assert.equal(crowdUrl("/e", "classic", 7), "/h?n=7&mode=classic");
  assert.equal(crowdUrl("", "classic", 7), null);
});

test("the Worker only answers a plain puzzle number and mode, and returns counts only", () => {
  assert.deepEqual(parseCrowdQuery(new URLSearchParams("n=7&mode=bunker")), { n: 7, mode: "bunker" });
  assert.equal(parseCrowdQuery(new URLSearchParams("n=0&mode=classic")), null);
  assert.equal(parseCrowdQuery(new URLSearchParams("n=7&mode=back9")), null);
  assert.equal(parseCrowdQuery(new URLSearchParams("n=7&mode=classic&pid=abc")), null);
  assert.equal(parseCrowdQuery(new URLSearchParams("n=1e3&mode=classic")), null);
  assert.deepEqual(
    crowdBody([
      { strokes: 5, c: 3 },
      { strokes: 500, c: 1 },
      { strokes: 6, c: 2 },
    ]),
    {
      total: 5,
      counts: { "5": 3, "6": 2 },
    },
  );
});
