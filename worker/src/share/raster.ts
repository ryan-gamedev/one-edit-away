// Paints a scene straight into an indexed-colour image. A general SVG renderer costs more CPU than the Workers Free plan
// allows per request (10 ms); this only knows the handful of shapes in scene.ts, and takes a few milliseconds.
import { FACES, type Face } from "./glyphs";
import { scene, type Pt, type Shape } from "./scene";
import { PREVIEW_H as H, PREVIEW_W as W, SCALE } from "./preview-size";
import { encodePng } from "./png";
import type { PuzzleRow, SharedRound } from "../../../src/domain";

const STRIDE = W + 1; // each PNG scanline starts with a filter byte, left 0
const LEVELS = 16;

class Canvas {
  readonly lines = new Uint8Array(H * STRIDE);
  readonly palette: number[] = [];
  private readonly colors = new Map<number, number>();
  private readonly mixes = new Map<number, number>();
  // neighbouring pixels nearly always mix the same two colours, and a Map lookup per pixel adds up
  private lastKey = -1;
  private lastMix = 0;

  color(rgb: number): number {
    let at = this.colors.get(rgb);
    if (at === undefined) {
      at =
        this.palette.length < 768
          ? this.palette.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255) / 3 - 1
          : this.nearest(rgb);
      this.colors.set(rgb, at);
    }
    return at;
  }

  private nearest(rgb: number): number {
    let best = Infinity,
      at = 0;
    for (let i = 0; i < 768; i += 3) {
      const d =
        ((this.palette[i] ?? 0) - (rgb >> 16)) ** 2 +
        ((this.palette[i + 1] ?? 0) - ((rgb >> 8) & 255)) ** 2 +
        ((this.palette[i + 2] ?? 0) - (rgb & 255)) ** 2;
      if (d < best) [best, at] = [d, i / 3];
    }
    return at;
  }

  /** Lay `fg` over the pixel at (x, y) with coverage 0..1. */
  blend(x: number, y: number, fg: number, coverage: number): void {
    const level = Math.round(coverage * LEVELS);
    if (level <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
    const o = y * STRIDE + x + 1,
      bg = this.lines[o] ?? 0,
      key = (bg << 16) | (fg << 5) | Math.min(level, LEVELS);
    if (key === this.lastKey) {
      this.lines[o] = this.lastMix;
      return;
    }
    let at = this.mixes.get(key);
    if (at === undefined) {
      const t = Math.min(level, LEVELS) / LEVELS,
        p = this.palette,
        ch = (k: number) => Math.round((p[bg * 3 + k] ?? 0) * (1 - t) + (p[fg * 3 + k] ?? 0) * t);
      at = this.color((ch(0) << 16) | (ch(1) << 8) | ch(2));
      this.mixes.set(key, at);
    }
    this.lines[o] = at;
    this.lastKey = key;
    this.lastMix = at;
  }
}

const hex = (s: string): number => parseInt(s.slice(1), 16);
const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

type Box = [number, number, number, number];
type Distance = (x: number, y: number) => number;
interface Paint {
  color: number;
  opacity?: number;
  /** Columns [from, to) along which the distance depends only on y: the straight top and bottom of a rectangle. */
  flat?: { from: number; to: number; top: number; bottom: number };
}

/**
 * Fill wherever `distance` (signed, in pixels, negative inside) says so, antialiased over one pixel. A signed distance
 * is also how far it is to the nearest edge, so whole runs inside or outside the shape are handled without asking again.
 */
function field(c: Canvas, box: Box, paint: Paint, distance: Distance): void {
  const { color, opacity = 1, flat } = paint,
    left = Math.max(0, Math.floor(box[0])),
    right = Math.min(W, Math.ceil(box[2]));
  for (let y = Math.max(0, Math.floor(box[1])); y < Math.min(H, box[3]); y++)
    for (let x = left; x < right;) {
      if (flat && x === flat.from && (y < flat.top || y >= flat.bottom)) {
        const coverage = clamp(0.5 - distance(x + 0.5, y + 0.5)) * opacity;
        if (coverage === 1) c.lines.fill(color, y * STRIDE + x + 1, y * STRIDE + flat.to + 1);
        else if (coverage > 0) for (let i = x; i < flat.to; i++) c.blend(i, y, color, coverage);
        x = flat.to;
        continue;
      }
      const d = distance(x + 0.5, y + 0.5);
      if (d >= 0.5) {
        const next = x + Math.max(1, Math.floor(d - 0.5));
        x = flat && x < flat.from ? Math.min(next, flat.from) : next;
      } else if (d <= -0.5) {
        let end = Math.min(right, x + 1 + Math.floor(-d - 0.5));
        if (flat && x < flat.from) end = Math.min(end, flat.from);
        if (opacity === 1) c.lines.fill(color, y * STRIDE + x + 1, y * STRIDE + end + 1);
        else for (let i = x; i < end; i++) c.blend(i, y, color, opacity);
        x = end;
      } else c.blend(x++, y, color, (0.5 - d) * opacity);
    }
}

const length = (x: number, y: number): number => Math.sqrt(x * x + y * y); // Math.hypot is several times slower

type Rect = Extract<Shape, { kind: "rect" }>;

/** The border of a rectangle the size of the image: four solid bars, and a distance field only for the corners. */
function frame(c: Canvas, s: Rect, color: number, distance: Distance): void {
  const half = (s.strokeWidth ?? 0) / 2,
    corner = Math.ceil(s.r + half + 1),
    [x0, y0, x1, y1] = [s.x - half, s.y - half, s.x + s.w + half, s.y + s.h + half];
  const bar = (left: number, top: number, right: number, bottom: number) => {
    for (let y = top; y < bottom; y++) c.lines.fill(color, y * STRIDE + left + 1, y * STRIDE + right + 1);
  };
  bar(x0 + corner, y0, x1 - corner, y0 + 2 * half);
  bar(x0 + corner, y1 - 2 * half, x1 - corner, y1);
  bar(x0, y0 + corner, x0 + 2 * half, y1 - corner);
  bar(x1 - 2 * half, y0 + corner, x1, y1 - corner);
  for (const x of [x0, x1 - corner])
    for (const y of [y0, y1 - corner]) field(c, [x, y, x + corner, y + corner], { color }, distance);
}

function rect(c: Canvas, s: Rect): void {
  const hw = s.w / 2,
    hh = s.h / 2,
    cx = s.x + hw,
    cy = s.y + hh;
  const d = (x: number, y: number) => {
    const qx = Math.abs(x - cx) - hw + s.r,
      qy = Math.abs(y - cy) - hh + s.r;
    return length(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r;
  };
  const half = (s.strokeWidth ?? 0) / 2,
    box: Box = [s.x - half - 1, s.y - half - 1, s.x + s.w + half + 1, s.y + s.h + half + 1],
    inset = s.r + half + 1,
    flat = {
      from: Math.ceil(s.x + inset),
      to: Math.floor(s.x + s.w - inset),
      top: Math.ceil(s.y + inset),
      bottom: Math.floor(s.y + s.h - inset),
    };
  const paint = (color: string, opacity?: number): Paint => ({
    color: c.color(hex(color)),
    opacity,
    flat: flat.from < flat.to ? flat : undefined,
  });
  // a tile's shadow only shows below the tile that is drawn over it
  if (s.opacity && s.h > 20) box[1] = s.y + s.h - s.r - 6;
  if (s.fill !== "none") field(c, box, paint(s.fill, s.opacity), d);
  if (!s.stroke) return;
  const ring: Distance = (x, y) => Math.abs(d(x, y)) - half;
  if (s.fill === "none") frame(c, s, c.color(hex(s.stroke)), ring);
  else field(c, box, paint(s.stroke), ring);
}

function ellipse(c: Canvas, s: Extract<Shape, { kind: "ellipse" }>): void {
  const half = (s.strokeWidth ?? 0) / 2,
    d = (x: number, y: number) => (length((x - s.cx) / s.rx, (y - s.cy) / s.ry) - 1) * Math.min(s.rx, s.ry);
  const box: [number, number, number, number] = [
    s.cx - s.rx - half - 1,
    s.cy - s.ry - half - 1,
    s.cx + s.rx + half + 1,
    s.cy + s.ry + half + 1,
  ];
  field(c, box, { color: c.color(hex(s.fill)), opacity: s.opacity }, d);
  if (s.stroke) field(c, box, { color: c.color(hex(s.stroke)) }, (x, y) => Math.abs(d(x, y)) - half);
}

/** A convex polygon, points in clockwise order. */
function polygon(c: Canvas, points: Pt[], color: number): void {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const edges = points.map(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length] ?? [ax, ay],
      len = Math.hypot(bx - ax, by - ay);
    return [(by - ay) / len, (ax - bx) / len, ax, ay] as const;
  });
  field(c, [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1], { color }, (x, y) =>
    Math.max(...edges.map(([nx, ny, ax, ay]) => (x - ax) * nx + (y - ay) * ny)),
  );
}

function ground(c: Canvas, s: Extract<Shape, { kind: "ground" }>): void {
  const fill = c.color(hex(s.fill)),
    line = c.color(hex(s.line));
  const lowest = Math.ceil(Math.max(...s.top.map((p) => p[1]))) + 4;
  for (let y = lowest; y < H; y++) c.lines.fill(fill, y * STRIDE + 1, (y + 1) * STRIDE);
  for (let i = 1; i < s.top.length; i++) {
    const [ax, ay] = s.top[i - 1] ?? [0, 0],
      [bx, by] = s.top[i] ?? [0, 0],
      cos = (bx - ax) / Math.hypot(bx - ax, by - ay);
    for (let x = Math.ceil(ax - 0.5); x + 0.5 < bx; x++) {
      const t = ay + ((x + 0.5 - ax) / (bx - ax)) * (by - ay);
      for (let y = Math.floor(t) - 4; y < lowest; y++) {
        c.blend(x, y, fill, clamp(y + 1 - t));
        const off = Math.abs(y + 0.5 - t) * cos;
        if (off < 4) c.blend(x, y, line, clamp(2.5 * SCALE + 0.5 - off) * 0.55);
      }
    }
  }
}

/** Round dots every 17px along the curve: what `stroke-dasharray="1 16"` with round caps looks like. */
function arc(c: Canvas, s: Extract<Shape, { kind: "arc" }>): void {
  const color = c.color(hex(s.color));
  const dot = (cx: number, cy: number) =>
    field(c, [cx - 5, cy - 5, cx + 5, cy + 5], { color }, (x, y) => length(x - cx, y - cy) - 4.3 * SCALE);
  let [px, py] = s.from,
    next = 0.5,
    walked = 0;
  for (let k = 1; k <= 48; k++) {
    const t = k / 48,
      u = 1 - t,
      x = u * u * s.from[0] + 2 * u * t * s.control[0] + t * t * s.to[0],
      y = u * u * s.from[1] + 2 * u * t * s.control[1] + t * t * s.to[1],
      len = Math.hypot(x - px, y - py);
    for (; next <= walked + len; next += 17 * SCALE)
      dot(px + ((next - walked) / len) * (x - px), py + ((next - walked) / len) * (y - py));
    walked += len;
    [px, py] = [x, y];
  }
}

const decoded = new Map<string, Uint8Array>();
function mask(key: string, data: string): Uint8Array {
  let m = decoded.get(key);
  if (!m) decoded.set(key, (m = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))));
  return m;
}

function text(c: Canvas, s: Extract<Shape, { kind: "text" }>): void {
  // Letters are baked at a few sizes; the edit symbols on a crowded route are the only text drawn at another one.
  const baked = FACES[s.size] ? s.size : 33 * SCALE,
    face = FACES[baked] as Face,
    k = s.size / baked,
    glyphs = [...s.text].map((ch) => [ch, face[ch]] as const);
  const gap = s.spacing ?? 0,
    width = glyphs.reduce((w, [, g]) => w + (g ? g[0] * k : 0) + gap, 0) - gap;
  let pen = s.x - (s.anchor === "end" ? width : s.anchor === "middle" ? width / 2 : 0);
  const color = c.color(hex(s.fill)),
    opacity = (s.opacity ?? 1) / 15;
  for (const [ch, g] of glyphs) {
    if (!g) continue;
    const [advance, left, top, w, h, data] = g,
      m = mask(`${baked}:${ch}`, data),
      x0 = Math.round(pen + left * k),
      y0 = Math.round(s.y + top * k);
    for (let y = 0; y < Math.round(h * k); y++)
      for (let x = 0; x < Math.round(w * k); x++) {
        const i = Math.min(h - 1, Math.floor(y / k)) * w + Math.min(w - 1, Math.floor(x / k)),
          a = ((m[i >> 1] ?? 0) >> (i & 1 ? 0 : 4)) & 15;
        if (a) c.blend(x0 + x, y0 + y, color, a * opacity);
      }
    pen += advance * k + gap;
  }
}

/** A copy of `value` with every length in it scaled from scene units to preview pixels. */
function scaled(value: unknown, key = ""): unknown {
  if (typeof value === "number") return key === "step" || key === "opacity" ? value : value * SCALE;
  if (Array.isArray(value)) return value.map((v: unknown) => scaled(v));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]: [string, unknown]) => [k, scaled(v, k)]));
  return value;
}

function fit(s: Shape): Shape {
  const out = scaled(s) as Shape;
  if (out.kind !== "rect" || out.fill !== "none") return out;
  // the frame hugs the edges of the image, on whole pixels: its straight sides are filled as solid bars
  const width = Math.round(out.strokeWidth ?? 0);
  return { ...out, x: width / 2, y: width / 2, w: W - width, h: H - width, strokeWidth: width };
}

/** The link-preview image for a round, as PNG bytes. */
export function roundPng(round: SharedRound, row: PuzzleRow, goalStuck: number): Uint8Array {
  const c = new Canvas();
  c.color(0x12301d); // index 0: the buffer starts out as the background
  const shapes = scene(round, row, goalStuck).map(fit);
  // Solid colours claim their palette entries first; antialiasing shades share whatever is left.
  for (const s of shapes)
    for (const [k, v] of Object.entries(s))
      if (/^(fill|stroke|color|line)$/.test(k) && typeof v === "string" && v.startsWith("#")) c.color(hex(v));
  for (const s of shapes) {
    if (s.kind === "rect") rect(c, s);
    else if (s.kind === "ellipse") ellipse(c, s);
    else if (s.kind === "polygon") polygon(c, s.points, c.color(hex(s.fill)));
    else if (s.kind === "ground") ground(c, s);
    else if (s.kind === "arc") arc(c, s);
    else text(c, s);
  }
  return encodePng(c.lines, c.palette, W, H);
}
