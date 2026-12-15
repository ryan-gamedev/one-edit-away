// dateKey() is a LOCAL calendar day; puzzleNumber() and generation read the key as a plain calendar date.
// Run the same checks under several time zones in child processes (TZ is read once per process).
import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import golden from "./golden.json";

const ZONES = ["UTC", "America/Los_Angeles", "Pacific/Auckland"];
const probe = `
  import { dateKey, puzzleNumber, dailyPuzzle, WordGraph } from "./src/game.js";
  import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "./data/words.js";
  const instant = new Date("2026-12-15T23:30:00Z");
  const p = dailyPuzzle("2027-02-01", new WordGraph(FRIENDLY), COMMON, new WordGraph(DICTIONARY), new WordGraph(KNOWN));
  console.log(JSON.stringify({ key: dateKey(instant), number: puzzleNumber("2026-12-16"), puzzle: p }));
`;
const run = tz => JSON.parse(execFileSync("node", ["--input-type=module", "-e", probe], { env: { ...process.env, TZ: tz }, encoding: "utf8" }));

test.each(ZONES)("local day key and TZ-independent generation under %s", tz => {
  const r = run(tz);
  expect(r.key).toBe({ UTC: "2026-12-15", "America/Los_Angeles": "2026-12-15", "Pacific/Auckland": "2026-12-16" }[tz]);   // local calendar day
  expect(r.number).toBe(5);                                                                                                  // puzzle #1 is 2026-12-12
  expect(r.puzzle).toEqual(golden.runtime["2027-02-01"].classic);                                                           // same puzzle in every zone
}, 60_000);
