import { expect, test } from "vitest";
import { COMMON, FRIENDLY, KNOWN } from "../../src/data/words";
import { PUZZLES } from "../../src/data/puzzles";
import { BUNKERS } from "../../src/data/bunkers";
import { MILD, PROFANE } from "../../scripts/word-filters";

const bad = (w: string) => MILD.has(w) || PROFANE.has(w);

test("no mild or bad word is in a puzzle-eligible list", () => {
  for (const list of [COMMON, FRIENDLY, KNOWN]) expect(list.filter(bad)).toEqual([]);
});

test("no start or goal word is mild or bad", () => {
  const rows = [...Object.values(PUZZLES), ...Object.values(BUNKERS)];
  expect(rows.flatMap(([s, g]) => [s, g]).filter(bad)).toEqual([]);
});
