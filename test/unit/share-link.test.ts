import { describe, expect, it } from "vitest";
import { dayOfPuzzle, editKinds, parseShareCode, puzzleNumber, shareCode, type SharedRound } from "../../src/domain";
import { playPath, sharePage } from "../../worker/src/share/page";
import { goalStuckIndex } from "../../worker/src/share/goal-stuck";
import { BUNKERS } from "../../src/data/bunkers";
import { GOAL_LOCKS } from "../../src/data/bunker-goal-locks";
import { inflateSync } from "node:zlib";
import { encodePng } from "../../worker/src/share/png";
import { roundPng } from "../../worker/src/share/raster";
import { SCALE } from "../../worker/src/share/preview-size";
import { scene } from "../../worker/src/share/scene";
import { FACES } from "../../worker/src/share/glyphs";
import { openAfter } from "../../worker/src/share/page";
import { drawTime, roundSvg } from "../../worker/src/share/svg";

const round: SharedRound = {
  mode: "classic",
  number: 6,
  kinds: ["~", "+", "-", "~", "~"],
  mulligan: false,
  practice: false,
};
const row = { start: "pole", goal: "hired", par: 6 };

describe("share codes", () => {
  it("round-trips modes and flags", () => {
    for (const mode of ["classic", "bunker", "back9"] as const)
      for (const mulligan of [false, true])
        for (const practice of [false, true]) {
          const r = { ...round, mode, mulligan, practice };
          expect(parseShareCode(shareCode(r)!)).toEqual(r);
        }
    expect(shareCode(round)).toBe("c6-sadss");
    expect(shareCode({ ...round, mode: "back9" })).toBe("n6-sadss");
  });
  it("reads edit kinds off a path", () => {
    expect(editKinds(["cat", "cot", "coat", "cot"])).toEqual(["~", "+", "-"]);
  });
  it.each(["", "c6", "c6-", "x6-s", "c0-s", "c06-s", "c6-sx", "c6-s-pm", "c6-s-", "c6-" + "s".repeat(31)])(
    "rejects %j",
    (code) => expect(parseShareCode(code)).toBeNull(),
  );
  it("gives no code to an empty or very long round", () => {
    expect(shareCode({ ...round, kinds: [] })).toBeNull();
    expect(shareCode({ ...round, kinds: Array.from({ length: 31 }, () => "~" as const) })).toBeNull();
  });
  it("maps puzzle numbers back to their day", () => {
    for (const n of [1, 6, 20, 21, 400]) expect(puzzleNumber(dayOfPuzzle(n))).toBe(n);
  });
});

describe("share page", () => {
  const html = sharePage(round, row, -1, { origin: "https://wordgolf.app", code: "c6-sadss" });
  it("points the preview at this round's image", () => {
    expect(html).toContain('property="og:image" content="https://wordgolf.app/s/c6-sadss.png"');
    expect(html).toContain("Word Golf Hole #6: POLE → HIRED");
    expect(html).toContain("Birdie in 5 (par 6). Can you beat it?");
  });
  it("links to that day's puzzle in that mode", () => {
    expect(playPath(round)).toBe("/#classic&date=2026-12-17");
    expect(playPath({ ...round, mode: "bunker", number: 1 })).toBe("/#bunker&date=2026-12-12");
    expect(playPath({ ...round, mode: "back9", number: 4 })).toBe("/#back9&hole=4");
  });
  it("opens the game by itself, without a redirect a preview bot would follow", () => {
    expect(html).toContain("location.replace(link.href)");
    expect(html).not.toContain("http-equiv");
  });
  it("caps the animation however long the round was", () => {
    for (let n = 1; n <= 30; n++) {
      expect(drawTime(n)).toBeLessThanOrEqual(4.48);
      expect(openAfter(n)).toBeLessThanOrEqual(10.01);
    }
  });
  it("draws one badge and one animated arc per stroke, and a mulligan adds a dotted line under its mark", () => {
    expect(roundSvg(round, row, -1).match(/rx="23"/g)).toHaveLength(5);
    expect(roundSvg(round, row, -1).match(/<mask/g)).toHaveLength(5);
    expect(roundSvg({ ...round, mulligan: true }, row, -1).match(/<mask/g)).toHaveLength(6);
  });
  it("says Mulligan taken only for a mulligan: a clean or practice round has no mark", () => {
    expect(roundSvg({ ...round, mulligan: true }, row, -1)).toContain(">Mulligan taken<");
    expect(roundSvg(round, row, -1)).not.toMatch(/Mulligan|Clean card/);
    const practice = roundSvg({ ...round, mulligan: true, practice: true }, row, -1);
    expect(practice).toContain(">Practice round<");
    expect(practice).not.toContain("Mulligan taken");
  });
});

describe("the stuck tile in the goal word", () => {
  it("is on the stuck letter for every shipped Bunker puzzle (stale? npm run build:goal-locks)", () => {
    for (const [day, [start, goal, par, lock]] of Object.entries(BUNKERS)) {
      const letter = start[lock]!;
      if ([...goal].filter((c) => c === letter).length > 1) expect(GOAL_LOCKS, day).toHaveProperty([day]);
      expect(goal[goalStuckIndex({ start, goal, par, lock }, GOAL_LOCKS[day])], day).toBe(letter);
    }
  });
  it("is nowhere in Classic", () => expect(goalStuckIndex(row, undefined)).toBe(-1));
});

describe("preview image", () => {
  it("compresses to a PNG that decodes to the same pixels", () => {
    const lines = new Uint8Array(40 * 301);
    for (let i = 0; i < lines.length; i++) lines[i] = i % 301 ? (i * 7919) % (i < 3000 ? 251 : 2) : 0;
    const png = encodePng(lines, [0, 0, 0], 300, 40);
    const view = new DataView(png.buffer);
    let o = 8;
    while (String.fromCharCode(...png.subarray(o + 4, o + 8)) !== "IDAT") o += view.getUint32(o) + 12;
    expect(new Uint8Array(inflateSync(png.subarray(o + 8, o + 8 + view.getUint32(o))))).toEqual(lines);
  });
  it("is 900x473", () => {
    const view = new DataView(roundPng(round, row, -1).buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([900, 473]);
  });
  it("keeps every solid colour exact, however many antialiased shades there are", () => {
    const kinds = Array.from({ length: 22 }, (_, i) => (["~", "+", "-"] as const)[i % 3]!);
    const png = roundPng({ ...round, kinds, practice: true }, row, -1);
    const view = new DataView(png.buffer);
    let o = 8;
    while (String.fromCharCode(...png.subarray(o + 4, o + 8)) !== "PLTE") o += view.getUint32(o) + 12;
    const palette = Buffer.from(png.subarray(o + 8, o + 8 + view.getUint32(o)))
      .toString("hex")
      .match(/.{6}/g);
    for (const color of ["e5483a", "f2cf5b", "6fdc8c", "ff8f7f", "f4efe0"]) expect(palette).toContain(color);
  });
  it("has a baked glyph for every character it can draw (missing? npm run build:glyphs)", () => {
    for (const mode of ["classic", "bunker", "back9"] as const)
      for (let strokes = 1; strokes <= 12; strokes++)
        for (const [mulligan, practice] of [
          [true, false],
          [false, true],
        ] as const) {
          const kinds = Array.from({ length: strokes }, (_, i) => (["~", "+", "-"] as const)[i % 3]!);
          const shapes = scene(
            { mode, kinds, mulligan, practice, number: 1234567890 },
            { start: "quick", goal: "jumpy", par: 5 },
            -1,
          );
          for (const s of shapes)
            if (s.kind === "text")
              for (const ch of s.text)
                expect(FACES[FACES[s.size * SCALE] ? s.size * SCALE : 33 * SCALE], `${ch} at ${s.size}`).toHaveProperty(
                  [ch],
                );
        }
  });
});
