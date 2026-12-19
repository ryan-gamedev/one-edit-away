import { describe, expect, it } from "vitest";
import { BACK9_TABLE } from "../../src/data/back9";
import { DICTIONARY, KNOWN } from "../../src/data/words";
import {
  BACK9_HOLES,
  WordGraph,
  countHazardRoutes,
  decodeHazards,
  hazardBestPath,
  inspectHazardPlayability,
  knownRank,
  stem,
  traceRound,
} from "../../src/domain";

const full = new WordGraph(DICTIONARY);
const known = new WordGraph(KNOWN);
const rank = knownRank(known);
const dict = new Set(DICTIONARY);

describe("Back 9 18-hole course table", () => {
  it("contains 18 unique holes spanning 2 to 5 non-vacuous rules", () => {
    expect(BACK9_TABLE).toHaveLength(BACK9_HOLES);
    const counts = new Set<number>();
    const stems = new Set<string>();

    for (const [i, entry] of BACK9_TABLE.entries()) {
      const [start = "", goal = "", parStr = "0", spec = ""] = entry.split(" ");
      const par = Number(parStr);
      const hazards = decodeHazards(spec);
      counts.add(hazards.length);
      expect(hazards.length).toBeGreaterThanOrEqual(2);
      expect(hazards.length).toBeLessThanOrEqual(5);

      expect(stems.has(stem(start)), `Hole ${i + 1} duplicate start ${start}`).toBe(false);
      expect(stems.has(stem(goal)), `Hole ${i + 1} duplicate goal ${goal}`).toBe(false);
      stems.add(stem(start));
      stems.add(stem(goal));

      const fullRoute = hazardBestPath(full, start, goal, { hazards, rank });
      const knownRoute = hazardBestPath(known, start, goal, { hazards, rank });
      expect(fullRoute, `Hole ${i + 1} solvable`).not.toBeNull();
      expect(knownRoute, `Hole ${i + 1} known solvable`).not.toBeNull();
      const d = fullRoute!.path.length - 1;
      expect(knownRoute!.path.length - 1).toBe(d);
      expect(par).toBe(d + 1);
      expect(traceRound({ start, goal, hazards }, knownRoute!.path, dict)).not.toBeNull();

      const play = inspectHazardPlayability(known, start, goal, { hazards, maxD: d + 2 });
      expect(play.openings).toBeGreaterThanOrEqual(2);
      expect(play.closings).toBeGreaterThanOrEqual(2);
      expect(play.hotTrapFree).toBe(true);

      // Every rule has non-vacuous bite
      const baseRoutes = countHazardRoutes(known, start, goal, hazards);
      for (let h = 0; h < hazards.length; h++) {
        const without = hazards.filter((_, idx) => idx !== h);
        const ab = hazardBestPath(full, start, goal, { hazards: without, rank, maxD: d + 1 });
        expect(ab).not.toBeNull();
        const shorter = ab!.path.length - 1 < d;
        const blockedPreferred = traceRound({ start, goal, hazards }, ab!.path) === null;
        const moreRoutes = countHazardRoutes(known, start, goal, without) > baseRoutes;
        expect(shorter || blockedPreferred || moreRoutes, `Hole ${i + 1} rule ${hazards[h]!.kind}`).toBe(true);
      }
    }
    expect([...counts].sort()).toEqual([2, 3, 4, 5]);
  });
});
