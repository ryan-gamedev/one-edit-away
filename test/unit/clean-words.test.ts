import { expect, test } from "vitest";
import { COMMON, FRIENDLY, KNOWN } from "../../src/data/words";
import { PUZZLES } from "../../src/data/puzzles";
import { BUNKERS } from "../../src/data/bunkers";
import { PROFANE } from "../../scripts/word-filters";

const bad = (w: string) => PROFANE.has(w);

test("no banned word is in a puzzle-eligible list", () => {
  for (const list of [COMMON, FRIENDLY, KNOWN]) expect(list.filter(bad)).toEqual([]);
});

test("no start or goal word is banned", () => {
  const rows = [...Object.values(PUZZLES), ...Object.values(BUNKERS)];
  expect(rows.flatMap(([s, g]) => [s, g]).filter(bad)).toEqual([]);
});
