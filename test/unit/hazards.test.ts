import { describe, expect, it } from "vitest";
import { DICTIONARY, KNOWN } from "../../src/data/words";
import {
  WordGraph,
  decodeHazards,
  detectDeadEnd,
  encodeHazards,
  evaluateMove,
  hazardBestPath,
  knownRank,
  startStepState,
  traceRound,
  type HazardSpec,
} from "../../src/domain";

const dict = new Set(DICTIONARY);
const known = new WordGraph(KNOWN);
const rank = knownRank(known);

function play(start: string, goal: string, hazards: HazardSpec[], moves: string[]) {
  let state = startStepState({ start, lock: -1, hazards } as never);
  let cur = start;
  const results = [];
  for (let i = 0; i < moves.length; i++) {
    const r = evaluateMove(hazards, { cur, goal, nextStroke: i + 1, state }, moves[i]!, dict);
    results.push(r);
    if (!r.ok || !r.step) return results;
    cur = r.word;
    state = r.step;
  }
  return results;
}

describe("composable hazard engine", () => {
  it("round-trips compact hazard specs", () => {
    const hz: HazardSpec[] = [
      { kind: "cart_path" },
      { kind: "water", letters: "te" },
      { kind: "bunker", index: 1, goalIndex: 2 },
      { kind: "dogleg", letter: "k" },
      { kind: "hot", index: 2, turn: 3 },
      { kind: "no_putts" },
    ];
    const encoded = encodeHazards(hz);
    expect(encoded).toBe("b12.wet.dk.h23.n.c");
    expect(decodeHazards(encoded)).toEqual([
      { kind: "bunker", index: 1, goalIndex: 2 },
      { kind: "water", letters: "et" },
      { kind: "dogleg", letter: "k" },
      { kind: "hot", index: 2, turn: 3 },
      { kind: "no_putts" },
      { kind: "cart_path" },
    ]);
  });

  it("enforces Water Hazard after dictionary lookup", () => {
    const hz: HazardSpec[] = [{ kind: "water", letters: "e" }];
    const badWord = evaluateMove(
      hz,
      { cur: "cat", goal: "dog", nextStroke: 1, state: startStepState({ hazards: hz }) },
      "caq",
      dict,
    );
    expect(badWord.ok).toBe(false);
    if (!badWord.ok) expect(badWord.code).toBe("not_in_list");

    const wet = evaluateMove(
      hz,
      { cur: "bat", goal: "dog", nextStroke: 1, state: startStepState({ hazards: hz }) },
      "bet",
      dict,
    );
    expect(wet.ok).toBe(false);
    if (!wet.ok) {
      expect(wet.code).toBe("water_letter");
      expect(wet.culpritAt).toBe(1);
    }
  });

  it("enforces Dogleg checkpoint letter before reaching goal", () => {
    const hz: HazardSpec[] = [{ kind: "dogleg", letter: "k" }];
    const early = play("car", "cat", hz, ["cat"]);
    expect(early[0]?.ok).toBe(false);
    if (early[0] && !early[0].ok) expect(early[0].code).toBe("dogleg_missed");

    const viaK = play("car", "cat", hz, ["cark", "bark", "bar", "bat", "cat"]);
    expect(viaK.every((r) => r.ok)).toBe(true);
  });

  it("enforces Hot Tile early protection, turn-X swap, and duplicate-letter branch narrowing", () => {
    const hz: HazardSpec[] = [{ kind: "hot", index: 1, turn: 2 }];
    // Early touch on stroke 1 before turn 2
    const early = play("fed", "fled", hz, ["fad"]);
    expect(early[0]?.ok).toBe(false);
    if (early[0] && !early[0].ok) expect(early[0].code).toBe("hot_early");

    // Duplicate-letter insert beside hot tile ("fed" -> "feed" -> "fled"): swaps hot branch at index 1
    const ok = play("fed", "fled", hz, ["feed", "fled"]);
    expect(ok.every((r) => r.ok)).toBe(true);

    // Missing hot swap on turn 2
    const miss = play("fed", "fled", hz, ["feed", "seed"]);
    expect(miss[1]?.ok).toBe(false);
    if (miss[1] && !miss[1].ok) expect(miss[1].code).toBe("hot_missed");

    // Premature finish before turn 2
    const hz3: HazardSpec[] = [{ kind: "hot", index: 1, turn: 3 }];
    const preGoal = play("fed", "feed", hz3, ["feed"]);
    expect(preGoal[0]?.ok).toBe(false);
    if (preGoal[0] && !preGoal[0].ok) expect(preGoal[0].code).toBe("hot_early");
  });

  it("enforces No Putts only on the winning stroke", () => {
    const hz: HazardSpec[] = [{ kind: "no_putts" }];
    // Mid-fairway swap allowed, final swap blocked, final delete allowed
    const res = play("cart", "cat", hz, ["cast", "cat"]);
    expect(res[0]?.ok).toBe(true);
    expect(res[1]?.ok).toBe(true);

    const putt = play("cart", "care", hz, ["care"]);
    expect(putt[0]?.ok).toBe(false);
    if (putt[0] && !putt[0].ok) expect(putt[0].code).toBe("no_putts");
  });

  it("enforces Cart Path across swap/add/delete and jointly with Bunker on duplicate letters", () => {
    const cp: HazardSpec[] = [{ kind: "cart_path" }];
    // Swap(3) -> Swap(3) blocked
    const r1 = play("cart", "care", cp, ["card", "care"]);
    expect(r1[0]?.ok).toBe(true);
    expect(r1[1]?.ok).toBe(false);
    if (r1[1] && !r1[1].ok) expect(r1[1].code).toBe("cart_path");

    // Swap(2) -> Delete(1) on adjacent duplicate ("meat" -> "meet" -> "met") succeeds via branch at 1
    const dupOk = play("meat", "met", cp, ["meet", "met"]);
    expect(dupOk.every((r) => r.ok)).toBe(true);

    // Bunker at 1 ('e') + Cart Path: "read" -> "reed" (swap 2) -> "red" (-1 blocked by Bunker, -2 blocked by Cart Path)
    const stacked: HazardSpec[] = [{ kind: "bunker", index: 1 }, { kind: "cart_path" }];
    const trapped = play("read", "red", stacked, ["reed", "red"]);
    expect(trapped[0]?.ok).toBe(true);
    expect(trapped[1]?.ok).toBe(false);
    if (trapped[1] && !trapped[1].ok) expect(trapped[1].code).toBe("cart_path");
  });

  it("detects Hot Tile dead-ends and validates hazardBestPath with traceRound", () => {
    const hz: HazardSpec[] = [
      { kind: "water", letters: "abcdefghijklmnopqrstuvwxyz".replace(/[az]/g, "") },
      { kind: "hot", index: 1, turn: 2 },
    ];
    const msg = detectDeadEnd(
      {
        cur: "jazz",
        goal: "fizz",
        nextStroke: 2,
        state: { branches: [{ lock: -1, hot: 1, lastAt: -1 }], doglegMet: true },
        hazards: hz,
      },
      dict,
    );
    expect(msg).toContain("Undo");

    const fullHz: HazardSpec[] = [{ kind: "bunker", index: 1 }, { kind: "dogleg", letter: "k" }, { kind: "no_putts" }];
    const solved = hazardBestPath(known, "pace", "plan", { hazards: fullHz, rank });
    expect(solved).not.toBeNull();
    if (solved) {
      expect(traceRound({ start: "pace", goal: "plan", hazards: fullHz }, solved.path, dict)).not.toBeNull();
    }
  });
});
