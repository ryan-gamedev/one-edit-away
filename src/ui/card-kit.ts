import type { Mode } from "../domain";
import { nth } from "./dom";
// Shareable scorecard image: the route's SHAPE as a golf-shot trace (one arc per edit), drawn on a canvas.
// Spoiler rule: it shows the tee and pin words and the kind of each edit, exactly what the emoji recap shows, never the words in between.
// Pure drawing, no DOM except the canvas. Fixed palette so every card looks the same in light or dark mode.

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export interface EditStyle {
  color: string;
  glyph: string;
  lift: number;
}
export interface Tier {
  name: string;
  stops: string[];
  foil: boolean;
}

export const CW = 1080,
  CH = 1350;
/** Card colours that follow the mode: the ring, the text and the chip behind the tier name. */
export const CARD_THEME: Record<Mode, { hole: string; text: string; chip: string }> = {
  classic: { hole: "rgba(244,239,224,.45)", text: "rgba(244,239,224,.9)", chip: "#0d2a18" },
  bunker: { hole: "rgba(43,36,17,.55)", text: "#2b2411", chip: "#4a3a12" },
  back9: { hole: "rgba(244,239,224,.45)", text: "rgba(244,239,224,.9)", chip: "#2b1512" },
};

export const CREAM = "#f4efe0",
  INK = "#1f2a1f";
export const EDIT_STYLE: Record<"~" | "+" | "-", EditStyle> = {
  "~": { color: "#f2cf5b", glyph: "~", lift: 1.0 }, // swap: a medium shot
  "+": { color: "#6fdc8c", glyph: "+", lift: 1.7 }, // add: a high lob
  "-": { color: "#ff8f7f", glyph: "−", lift: 0.55 }, // remove: a low bump-and-run
};
// Frame / verdict finish by result: gold foil birdie, silver par, bronze bogey, slate otherwise.
export const TIERS: Record<"birdie" | "par" | "bogey" | "worse", Tier> = {
  birdie: { name: "BIRDIE", stops: ["#fff3b0", "#e6bf3c", "#a07d12", "#f3d96a"], foil: true },
  par: { name: "PAR", stops: ["#f7fafb", "#b9c3ca", "#7d8a93", "#e3e9ed"], foil: true },
  bogey: { name: "BOGEY", stops: ["#f0b98a", "#c9854c", "#7e4a22", "#e2a572"], foil: false },
  worse: { name: "", stops: ["#b9c9bd", "#8fa093", "#566b5c", "#a5b6a9"], foil: false },
};
export const kindOf = (a: string, b: string) => (a.length === b.length ? "~" : a.length < b.length ? "+" : "-");
/** A rectangle as [x, y, width, height]. */
export type Box = [number, number, number, number];

export const rr = (c: Ctx, box: Box, r: number) => {
  c.beginPath();
  c.roundRect(...box, r);
};

export function tierFor(strokes: number, par: number): Tier {
  const d = strokes - par;
  const t = d < 0 ? TIERS.birdie : d === 0 ? TIERS.par : d === 1 ? TIERS.bogey : { ...TIERS.worse };
  if (d > 1) t.name = d === 2 ? "DOUBLE BOGEY" : d === 3 ? "TRIPLE BOGEY" : "IN THE ROUGH";
  return t;
}
export function foil(c: Ctx, stops: string[], [x0, y0, x1, y1]: Box): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
/** Centered (or left/right) text with manual tracking, since ctx.letterSpacing is not everywhere. */
export function spaced(
  c: Ctx,
  text: string,
  [x, y]: Pt,
  style: { sp: number; align?: "left" | "center" | "right" },
): number {
  const { sp, align = "center" } = style;
  const ws = [...text].map((ch) => c.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  const prev = c.textAlign;
  c.textAlign = "left";
  [...text].forEach((ch, i) => {
    c.fillText(ch, cx, y);
    cx += nth(ws, i) + sp;
  });
  c.textAlign = prev;
  return total;
}

export function drawBackground(c: Ctx) {
  const g = c.createLinearGradient(0, 0, 0, CH);
  g.addColorStop(0, "#0a1f12");
  g.addColorStop(0.55, "#12301d");
  g.addColorStop(1, "#1c4a2b");
  c.fillStyle = g;
  c.fillRect(0, 0, CW, CH);
  const v = c.createRadialGradient(CW / 2, CH * 0.45, 260, CW / 2, CH * 0.45, 900); // vignette
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,.45)");
  c.fillStyle = v;
  c.fillRect(0, 0, CW, CH);
}

export function drawFrame(c: Ctx, tier: Tier) {
  c.save();
  rr(c, [30, 30, CW - 60, CH - 60], 54);
  c.lineWidth = 12;
  c.strokeStyle = foil(c, tier.stops, [0, 0, CW, CH]);
  c.stroke();
  if (tier.foil) {
    // a diagonal sheen across the frame
    rr(c, [30, 30, CW - 60, CH - 60], 54);
    c.lineWidth = 12;
    c.save();
    c.clip();
    const s = c.createLinearGradient(0, 0, CW, CH);
    s.addColorStop(0.28, "rgba(255,255,255,0)");
    s.addColorStop(0.42, "rgba(255,255,255,.55)");
    s.addColorStop(0.56, "rgba(255,255,255,0)");
    c.strokeStyle = s;
    c.stroke();
    c.restore();
  }
  c.restore();
}

export function drawFlag(c: Ctx, x: number, y: number, s = 1) {
  // flagstick planted at (x, y)
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = "rgba(0,0,0,.55)";
  c.beginPath();
  c.ellipse(0, 0, 26, 8, 0, 0, 7);
  c.fill(); // cup
  c.strokeStyle = "#f4efe0";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, -2);
  c.lineTo(0, -130);
  c.stroke();
  c.fillStyle = "#e5483a";
  c.beginPath();
  c.moveTo(2, -130);
  c.lineTo(66, -108);
  c.lineTo(2, -86);
  c.closePath();
  c.fill();
  c.restore();
}
export function drawBall(c: Ctx, [x, y]: Pt, r: number, glow: string | null) {
  c.save();
  c.fillStyle = "rgba(0,0,0,.4)";
  c.beginPath();
  c.ellipse(x + 3, y + r * 0.8, r * 1.05, r * 0.45, 0, 0, 7);
  c.fill();
  if (glow) {
    c.shadowColor = glow;
    c.shadowBlur = 22;
  }
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
  g.addColorStop(0, "#fff");
  g.addColorStop(1, "#d6d2c0");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
  c.restore();
}

/** A pip: a little golf ball in the edit's colour (shaded, dimpled), so the kind still reads without a glyph. */
export const shade = (hex: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export function drawPip(c: Ctx, [x, y]: Pt, r: number, color: string) {
  c.save();
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.35, color);
  g.addColorStop(1, shade(color, 0.78)); // a soft highlight, then the colour, darkening to the edge
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = g;
  c.fill();
  c.clip(); // dimples stay inside the ball
  c.fillStyle = "rgba(20,30,20,.2)";
  const d = r * 0.1,
    step = r * 0.42;
  for (let row = -2; row <= 2; row++)
    for (let col = -2; col <= 2; col++) {
      const px = x + col * step + (row & 1 ? step / 2 : 0),
        py = y + row * step * 0.87;
      if (Math.hypot(px - x, py - y) < r * 0.78) {
        c.beginPath();
        c.arc(px, py, d, 0, 7);
        c.fill();
      }
    }
  c.restore();
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.lineWidth = 3;
  c.strokeStyle = "#0a1f12";
  c.stroke();
}
