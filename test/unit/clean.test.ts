import { test } from "vitest";
import assert from "node:assert/strict";
import { cleanRunEndingOn, cleanStats, dayCleanliness, type DayKey } from "../../src/domain";

const day = (d: string, t?: number) => ({ d, ...(t ? { t } : {}) });
const today = "2026-12-19" as DayKey;

test("clean streak runs through today when played, else through yesterday", () => {
  const log = [day("2026-12-16"), day("2026-12-17"), day("2026-12-18")];
  assert.equal(cleanStats(log, today).current, 3);
  assert.equal(cleanStats([...log, day("2026-12-19")], today).current, 4);
});

test("a mulligan today ends the streak but keeps the best", () => {
  const log = [day("2026-12-16"), day("2026-12-17"), day("2026-12-18"), day("2026-12-19", 1)];
  const s = cleanStats(log, today);
  assert.equal(s.current, 0);
  assert.equal(s.best, 3);
  assert.deepEqual([s.clean, s.played], [3, 4]);
});

test("one mulligan hole makes the whole day unclean, whichever mode", () => {
  const days = dayCleanliness([day("2026-12-18"), day("2026-12-18", 2), day("2026-12-17")]);
  assert.equal(days.get("2026-12-18"), false);
  assert.equal(days.get("2026-12-17"), true);
});

test("a missed day resets the clean streak", () => {
  const log = [day("2026-12-15"), day("2026-12-17"), day("2026-12-18")];
  assert.equal(cleanStats(log, today).current, 2);
  assert.equal(cleanStats(log, today).best, 2);
});

test("run ending the day before a mulligan day measures what it ended", () => {
  const days = dayCleanliness([day("2026-12-10"), day("2026-12-11"), day("2026-12-12", 1)]);
  assert.equal(cleanRunEndingOn(days, "2026-12-11" as DayKey), 2);
  assert.equal(cleanRunEndingOn(days, "2026-12-12" as DayKey), 0);
});

test("empty log", () => {
  assert.deepEqual(cleanStats([], today), { current: 0, best: 0, clean: 0, played: 0 });
});
