// dateKey() is a LOCAL calendar day; puzzleNumber() and generation read the key as a plain calendar date.
// Run the same checks under several time zones in child processes (TZ is read once per process).
import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import golden from "./golden.json";

const ZONES = ["UTC", "America/Los_Angeles", "Pacific/Auckland"];
const probe = `
  import { dateKey, puzzleNumber, dailyPuzzle, WordGraph } from "./src/domain/index.ts";
  import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "./src/data/words.js";
  const instant = new Date("2026-12-15T23:30:00Z");
  const p = dailyPuzzle("2027-02-01", { friendly: new WordGraph(FRIENDLY), common: COMMON, full: new WordGraph(DICTIONARY), known: new WordGraph(KNOWN) });
  console.log(JSON.stringify({ key: dateKey(instant), number: puzzleNumber("2026-12-16"), puzzle: p }));
`;
const run = (tz: string) =>
  JSON.parse(
    execFileSync("node", ["--import", "tsx", "--input-type=module", "-e", probe], {
      env: { ...process.env, TZ: tz },
      encoding: "utf8",
    }),
  );

// The midnight switch: for every local day over a year, "yesterday" (as stats.ts computes it) must be the previous
// puzzle, and the countdown's next local midnight must be a new key. A miss here silently breaks streaks.
const rollover = `
  import { dateKey, puzzleNumber, dayOfPuzzle } from "./src/domain/index.ts";
  let bad = 0;
  for (let d = new Date("2026-12-12T00:00:00"), i = 0; i < 400; i++, d.setDate(d.getDate() + 1)) {
    const k = dateKey(d);
    const prev = new Date(k + "T00:00:00");
    prev.setDate(prev.getDate() - 1);
    if (dateKey(prev) !== dayOfPuzzle(puzzleNumber(k) - 1) || dateKey(new Date(k + "T00:00:00")) !== k) bad++;
  }
  for (let t = Date.UTC(2026, 11, 12); t < Date.UTC(2027, 11, 12); t += 15 * 60_000) {
    const n = new Date(t);
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    if (next.getTime() <= t || dateKey(next) === dateKey(n)) bad++;
  }
  console.log(bad);
`;
const DST_ZONES = [
  ...ZONES,
  "America/New_York",
  "America/Sao_Paulo",
  "Africa/Cairo",
  "Australia/Lord_Howe",
  "Pacific/Apia",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
];
test.each(DST_ZONES)(
  "streak and midnight rollover are consistent under %s",
  (tz) => {
    const out = execFileSync("node", ["--import", "tsx", "--input-type=module", "-e", rollover], {
      env: { ...process.env, TZ: tz },
      encoding: "utf8",
    });
    expect(Number(out.trim())).toBe(0);
  },
  60_000,
);

test.each(ZONES)(
  "local day key and TZ-independent generation under %s",
  (tz) => {
    const r = run(tz);
    expect(r.key).toBe(
      { UTC: "2026-12-15", "America/Los_Angeles": "2026-12-15", "Pacific/Auckland": "2026-12-16" }[tz],
    ); // local calendar day
    expect(r.number).toBe(5); // puzzle #1 is 2026-12-12
    expect(r.puzzle).toEqual(golden.runtime["2027-02-01"].classic); // same puzzle in every zone
  },
  60_000,
);
