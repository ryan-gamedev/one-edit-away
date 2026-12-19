// A shared round's picture as a list of shapes: the tee and pin words and one arc per stroke. Never the words between.
// svg.ts writes it out for the landing page and raster.ts paints it for the link preview, so the two can't drift apart.
import { scoreName, type PuzzleRow, type SharedRound } from "../../../src/domain";

export const W = 1200,
  H = 630;

export type Pt = [number, number];
interface Paint {
  fill: string;
  opacity?: number;
  stroke?: string;
  strokeWidth?: number;
}
/** `step` is the stroke a shape belongs to, for the landing page's animation. */
export type Shape = { step?: number } & (
  | ({ kind: "rect"; x: number; y: number; w: number; h: number; r: number } & Paint)
  | ({ kind: "ellipse"; cx: number; cy: number; rx: number; ry: number } & Paint)
  | { kind: "polygon"; points: Pt[]; fill: string }
  | { kind: "ground"; top: Pt[]; fill: string; line: string }
  | { kind: "arc"; from: Pt; control: Pt; to: Pt; color: string }
  | {
      kind: "text";
      x: number;
      y: number;
      size: number;
      text: string;
      fill: string;
      anchor: "start" | "middle" | "end";
      spacing?: number;
      opacity?: number;
    }
);

const EDIT = {
  "~": { color: "#f2cf5b", glyph: "~", lift: 1.0 },
  "+": { color: "#6fdc8c", glyph: "+", lift: 1.65 },
  "-": { color: "#ff8f7f", glyph: "−", lift: 0.6 },
};
const CREAM = "#f4efe0",
  INK = "#1f2a1f",
  DARK = "#0a1f12";

export function tierColor(strokes: number, par: number): string {
  const d = strokes - par;
  return d < 0 ? "#e6bf3c" : d === 0 ? "#c9d2d8" : d === 1 ? "#d9965c" : "#9fb2a4";
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

function tiles(word: string, edge: "left" | "right", fill: string, stuck: number): Shape[] {
  const cell = Math.min(68, Math.floor(470 / (word.length * 1.1))),
    gap = cell * 0.1,
    width = word.length * cell + (word.length - 1) * gap,
    x0 = edge === "left" ? 66 : W - 66 - width,
    y = 512,
    r = cell * 0.2;
  return [...word].flatMap((ch, i): Shape[] => {
    const x = r1(x0 + i * (cell + gap));
    return [
      { kind: "rect", x, y: y + 6, w: cell, h: cell, r, fill: "#000000", opacity: 0.35 },
      {
        kind: "rect",
        x,
        y,
        w: cell,
        h: cell,
        r,
        fill: i === stuck ? "#dcc77f" : fill,
        stroke: "#1f4a2c",
        strokeWidth: 3,
      },
      {
        kind: "text",
        x: r1(x + cell / 2),
        y: r1(y + cell * 0.73),
        size: 44,
        text: ch.toUpperCase(),
        fill: INK,
        anchor: "middle",
      },
    ];
  });
}

// Width of "Mulligan taken" at size 30, measured in the font: the underline is placed from it.
const TAKEN_W = 201,
  GOLD = "#ffd24a";

/** Under the score line, right-aligned: gold "Mulligan taken" with a dotted line. A clean round says nothing. */
function mulliganMark(): Shape[] {
  const right = W - 66,
    left = right - TAKEN_W;
  return [
    { kind: "text", x: right, y: 190, size: 30, text: "Mulligan taken", fill: GOLD, anchor: "end" },
    // sits above the tallest arc badge, which reaches about y 225
    { kind: "arc", from: [left, 206], control: [r1((left + right) / 2), 206], to: [right, 206], color: GOLD },
  ];
}

function route(round: SharedRound): Shape[] {
  const n = round.kinds.length,
    pad = 105,
    step = (W - 2 * pad) / n,
    X = (i: number) => r1(pad + i * step),
    Y = (i: number) => r1(462 + Math.sin(i * 1.15 + 0.6) * 12 - (i / n) * 24);
  const sand = round.mode === "bunker";
  const top: Pt[] = [[0, Y(0) + 6]];
  for (let i = 0; i <= n; i++) top.push([X(i), Y(i) + 6]);
  top.push([W, Y(n) + 6]);
  const out: Shape[] = [
    { kind: "ground", top, fill: sand ? "#cdb66d" : "#327a48", line: sand ? "#fff6cd" : "#bef0aa" },
  ];
  const badge = r1(Math.min(23, step * 0.3));
  round.kinds.forEach((k, i) => {
    const e = EDIT[k],
      apex = Math.min(Y(i), Y(i + 1)) - 108 * e.lift,
      cx = r1((X(i) + X(i + 1)) / 2),
      cy = r1(2 * apex - (Y(i) + Y(i + 1)) / 2);
    out.push(
      { kind: "arc", step: i, from: [X(i), Y(i) - 6], control: [cx, cy], to: [X(i + 1), Y(i + 1) - 6], color: e.color },
      { kind: "ellipse", step: i, cx, cy: r1(apex), rx: badge, ry: badge, fill: e.color, stroke: DARK, strokeWidth: 4 },
      {
        kind: "text",
        step: i,
        x: cx,
        y: r1(apex + badge * 0.48),
        size: r1(badge * 1.45),
        text: e.glyph,
        fill: INK,
        anchor: "middle",
      },
    );
  });
  for (let i = 0; i < n; i++)
    out.push({
      kind: "ellipse",
      cx: X(i),
      cy: Y(i) - 10,
      rx: 12,
      ry: 12,
      fill: "#f4f1e6",
      stroke: DARK,
      strokeWidth: 3,
    });
  const fx = X(n),
    fy = Y(n);
  out.push(
    { kind: "ellipse", cx: fx, cy: fy + 2, rx: 25, ry: 8, fill: "#000000", opacity: 0.55 },
    { kind: "rect", x: fx - 2.5, y: fy - 114.5, w: 5, h: 117, r: 2.5, fill: CREAM },
    {
      kind: "polygon",
      points: [
        [fx + 2, fy - 112],
        [fx + 58, fy - 93],
        [fx + 2, fy - 74],
      ],
      fill: "#e5483a",
    },
  );
  return out;
}

/** The whole picture, back to front. `goalStuck` is the stuck tile's index in the goal word, or -1. */
export function scene(round: SharedRound, row: PuzzleRow, goalStuck: number): Shape[] {
  const strokes = round.kinds.length,
    color = tierColor(strokes, row.par),
    verdict = scoreName(strokes, row.par).toUpperCase(),
    long = verdict.length > 8,
    note = round.practice ? "Practice round" : "",
    noun = round.mode === "back9" ? "BACK 9" : round.mode === "bunker" ? "BUNKER" : "HOLE";
  const out: Shape[] = [
    { kind: "text", x: 66, y: 86, size: 34, spacing: 5, text: "WORD GOLF", fill: CREAM, anchor: "start" },
    {
      kind: "text",
      x: W - 66,
      y: 86,
      size: 34,
      spacing: 3,
      text: `${noun} #${round.number}`,
      fill: CREAM,
      anchor: "end",
    },
    {
      kind: "text",
      x: 66,
      y: long ? 172 : 187,
      size: long ? 82 : 112,
      spacing: 3,
      text: verdict,
      fill: color,
      anchor: "start",
    },
    {
      kind: "text",
      x: W - 66,
      y: 148,
      size: 44,
      text: `${strokes} stroke${strokes > 1 ? "s" : ""} · par ${row.par}`,
      fill: CREAM,
      anchor: "end",
    },
  ];
  if (note)
    out.push({ kind: "text", x: W - 66, y: 195, size: 30, text: note, fill: CREAM, anchor: "end", opacity: 0.75 });
  else if (round.mulligan) out.push(...mulliganMark());
  out.push(
    ...route(round),
    ...tiles(row.start, "left", "#fffdf3", row.lock ?? -1),
    ...tiles(row.goal, "right", "#fff7d6", goalStuck),
  );
  out.push({ kind: "rect", x: 7, y: 7, w: W - 14, h: H - 14, r: 26, fill: "none", stroke: color, strokeWidth: 14 });
  return out;
}
