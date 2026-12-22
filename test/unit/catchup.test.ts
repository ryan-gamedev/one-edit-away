import { describe, expect, it } from "vitest";
import { caughtUpKey, nextCatchUp, type DayKey, type ModeCode } from "../../src/domain";

const EPOCH = "2026-12-01" as DayKey,
  TODAY = "2026-12-19" as DayKey,
  MODES: ModeCode[] = ["c", "b"];
const log = (...e: [string, ModeCode][]) => e.map(([d, m]) => ({ d, m }));
const go = (h: ReturnType<typeof log>, done: string[] = []) =>
  nextCatchUp(h, new Set(done), { today: TODAY, epoch: EPOCH, modes: MODES });

describe("nextCatchUp", () => {
  it("offers nothing to a player with no history", () => expect(go([])).toBeNull());
  it("never offers days before the first game", () => {
    expect(go(log(["2026-12-18", "c"], ["2026-12-18", "b"]))).toBeNull();
  });
  it("offers the most recent gap, and counts all of them", () => {
    const r = go(
      log(["2026-12-10", "c"], ["2026-12-10", "b"], ["2026-12-19", "c"], ["2026-12-17", "c"], ["2026-12-17", "b"]),
    );
    expect(r).toMatchObject({ day: "2026-12-18", mode: "c" });
    expect(r?.count).toBe(14); // 12-11..12-18 is 8 days x 2 modes, less 12-17
  });
  it("offers the missing mode of a half-played day", () => {
    expect(go(log(["2026-12-10", "c"], ["2026-12-17", "c"], ["2026-12-18", "c"], ["2026-12-18", "b"]))).toMatchObject({
      day: "2026-12-17",
      mode: "b",
    });
  });
  it("skips archive rounds already finished", () => {
    const h = log(["2026-12-16", "c"], ["2026-12-16", "b"], ["2026-12-17", "c"], ["2026-12-17", "b"]);
    expect(go(h)).toMatchObject({ day: "2026-12-18", mode: "c" });
    expect(go(h, [caughtUpKey("2026-12-18", "c")])).toMatchObject({ day: "2026-12-18", mode: "b" });
    expect(go(h, [caughtUpKey("2026-12-18", "c"), caughtUpKey("2026-12-18", "b")])).toBeNull();
  });
});
