// Shareable scorecard image: the route's SHAPE as a golf-shot trace (one arc per edit), drawn on a canvas.
// Spoiler rule: it shows the tee and pin words and the kind of each edit, exactly what the emoji recap shows, never the words in between.
// Pure drawing, no DOM except the canvas. Fixed palette so every card looks the same in light or dark mode.

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
interface EditStyle {
  color: string;
  glyph: string;
  lift: number;
}
interface Tier {
  name: string;
  stops: string[];
  foil: boolean;
}

const CW = 1080,
  CH = 1350;
const CREAM = "#f4efe0",
  INK = "#1f2a1f";
const EDIT_STYLE: Record<"~" | "+" | "-", EditStyle> = {
  "~": { color: "#f2cf5b", glyph: "~", lift: 1.0 }, // swap: a medium shot
  "+": { color: "#6fdc8c", glyph: "+", lift: 1.7 }, // add: a high lob
  "-": { color: "#ff8f7f", glyph: "−", lift: 0.55 }, // remove: a low bump-and-run
};
// Frame / verdict finish by result: gold foil birdie, silver par, bronze bogey, slate otherwise.
const TIERS: Record<"birdie" | "par" | "bogey" | "worse", Tier> = {
  birdie: { name: "BIRDIE", stops: ["#fff3b0", "#e6bf3c", "#a07d12", "#f3d96a"], foil: true },
  par: { name: "PAR", stops: ["#f7fafb", "#b9c3ca", "#7d8a93", "#e3e9ed"], foil: true },
  bogey: { name: "BOGEY", stops: ["#f0b98a", "#c9854c", "#7e4a22", "#e2a572"], foil: false },
  worse: { name: "", stops: ["#b9c9bd", "#8fa093", "#566b5c", "#a5b6a9"], foil: false },
};
const kindOf = (a: string, b: string) => (a.length === b.length ? "~" : a.length < b.length ? "+" : "-");
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};

function tierFor(strokes: number, par: number): Tier {
  const d = strokes - par;
  const t = d < 0 ? TIERS.birdie : d === 0 ? TIERS.par : d === 1 ? TIERS.bogey : { ...TIERS.worse };
  if (d > 1) t.name = d === 2 ? "DOUBLE BOGEY" : d === 3 ? "TRIPLE BOGEY" : "IN THE ROUGH";
  return t;
}
function foil(c: Ctx, stops: string[], x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
/** Centered (or left/right) text with manual tracking, since ctx.letterSpacing is not everywhere. */
function spaced(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  sp: number,
  align: "left" | "center" | "right" = "center",
): number {
  const ws = [...text].map((ch) => c.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  const prev = c.textAlign;
  c.textAlign = "left";
  [...text].forEach((ch, i) => {
    c.fillText(ch, cx, y);
    cx += (ws[i] as number) + sp;
  });
  c.textAlign = prev;
  return total;
}

function drawBackground(c: Ctx) {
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

function drawFrame(c: Ctx, tier: Tier) {
  c.save();
  rr(c, 30, 30, CW - 60, CH - 60, 54);
  c.lineWidth = 12;
  c.strokeStyle = foil(c, tier.stops, 0, 0, CW, CH);
  c.stroke();
  if (tier.foil) {
    // a diagonal sheen across the frame
    rr(c, 30, 30, CW - 60, CH - 60, 54);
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

function drawFlag(c: Ctx, x: number, y: number, s = 1) {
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
function drawBall(c: Ctx, x: number, y: number, r: number, glow: string | null) {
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
const shade = (hex: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
function drawPip(c: Ctx, x: number, y: number, r: number, color: string) {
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

/** Word as a row of letter tiles, centered on cx, top at y. `lock` marks the stuck bunker tile. */
function wordTiles(c: Ctx, word: string, cx: number, y: number, cell: number, strong: boolean, sand: boolean) {
  const gap = Math.max(3, cell * 0.08),
    w = word.length * cell + (word.length - 1) * gap;
  c.save();
  c.font = `700 ${Math.round(cell * 0.66)}px Fredoka, ui-rounded, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  [...word].forEach((ch, k) => {
    const x = cx - w / 2 + k * (cell + gap);
    c.fillStyle = sand ? "rgba(74,56,12,.4)" : "rgba(0,0,0,.35)";
    rr(c, x, y + 5, cell, cell, cell * 0.2);
    c.fill();
    c.fillStyle = strong ? "#fff7d6" : "#fffdf3";
    rr(c, x, y, cell, cell, cell * 0.2);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = sand ? "#7a6224" : "#1f4a2c";
    c.stroke(); // on the sand hill the edge turns bark brown
    c.fillStyle = INK;
    c.fillText(ch.toUpperCase(), x + cell / 2, y + cell / 2 + cell * 0.04);
  });
  c.restore();
}

function drawRoute(c: Ctx, path: string[], lock: number, area: { ground: number; top: number; bottom: number }) {
  const n = path.length,
    kinds = path.slice(1).map((w, i) => kindOf(path[i] as string, w));
  const padX = 120,
    step = (CW - 2 * padX) / (n - 1);
  const X = (i: number) => padX + i * step;
  const base = area.ground;
  const Y = (i: number) => base + Math.sin(i * 1.15 + 0.6) * 20 - (i / (n - 1)) * 36; // rolling ground, rising a touch to the green
  const pts = path.map((_, i): Pt => [X(i), Y(i)]);
  const P = (i: number) => pts[i] as Pt;
  const p0 = P(0),
    pn = P(n - 1),
    first = path[0] as string,
    last = path[n - 1] as string;

  // the hill under the route
  c.save();
  c.beginPath();
  c.moveTo(0, CH);
  c.lineTo(0, Y(0) + 6);
  c.lineTo(p0[0] - 30, p0[1] + 6);
  for (let i = 0; i < n - 1; i++) {
    const a = P(i),
      b = P(i + 1),
      mx = (a[0] + b[0]) / 2,
      my = (a[1] + b[1]) / 2;
    c.quadraticCurveTo(a[0], a[1] + 6, mx, my + 6);
  }
  c.lineTo(pn[0] + 40, pn[1] + 6);
  c.lineTo(CW, Y(n - 1) + 6);
  c.lineTo(CW, CH);
  c.closePath();
  const hg = c.createLinearGradient(0, base - 40, 0, area.bottom);
  hg.addColorStop(0, lock >= 0 ? "#dcc77f" : "#3f9157");
  hg.addColorStop(1, lock >= 0 ? "#977f3b" : "#1a4a2c"); // Bunker: the whole hill is sand
  c.fillStyle = hg;
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = lock >= 0 ? "rgba(255,246,205,.7)" : "rgba(190,240,170,.55)";
  c.stroke();
  c.restore();

  // arcs, drawn back to front so the later shots sit on top
  const spacingK = Math.min(1.25, Math.max(0.6, step / 190));
  const apex: [number, number, EditStyle][] = [];
  const lifts = kinds.map((kd) => 290 * EDIT_STYLE[kd].lift * spacingK);
  const fit = Math.min(1, (base - 62 - area.top) / Math.max(...lifts)); // the highest lob must stay under the header
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = P(i),
      [x1, y1] = P(i + 1),
      k = EDIT_STYLE[kinds[i] as "~" | "+" | "-"];
    const top = Math.min(y0, y1) - (lifts[i] as number) * fit,
      cx = (x0 + x1) / 2,
      cy = 2 * top - (y0 + y1) / 2; // quad control so the apex is at `top`
    c.save();
    c.lineCap = "round";
    c.lineWidth = 9;
    c.strokeStyle = k.color;
    c.setLineDash([2, 17]);
    c.beginPath();
    c.moveTo(x0, y0 - 6);
    c.quadraticCurveTo(cx, cy, x1, y1 - 6);
    c.stroke();
    c.restore();
    apex.push([cx, top, k]);
  }
  apex.forEach(([ax, ay, k]) => {
    // edit-type badge at each apex
    c.save();
    c.fillStyle = k.color;
    c.beginPath();
    c.arc(ax, ay, 25, 0, 7);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = "#0a1f12";
    c.stroke();
    c.fillStyle = INK;
    c.font = "700 36px Fredoka, system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(k.glyph, ax, ay + 2);
    c.restore();
  });

  // tee peg, balls, flag
  c.save();
  c.fillStyle = "#e9e1c4";
  c.beginPath();
  c.moveTo(p0[0] - 9, p0[1] - 4);
  c.lineTo(p0[0] + 9, p0[1] - 4);
  c.lineTo(p0[0], p0[1] + 22);
  c.fill();
  c.restore();
  for (let i = 0; i < n - 1; i++) drawBall(c, P(i)[0], P(i)[1] - 12, 13, i === 0 ? "#ffffff" : null);
  drawFlag(c, pn[0], pn[1] + 2, 1);
  drawBall(c, pn[0] - 4, pn[1] - 10, 13, "#fff3b0");

  // Only the tee and pin words (public, same as the text recap). The words in between are never drawn: that would hand out the route.
  // They are the hero of the card: as big as fits (up to 76px) so they read in a chat thumbnail; both words share one size.
  const ty = Math.max(...pts.map((p) => p[1])) + 50;
  const longest = Math.max(first.length, last.length),
    cell = Math.min(76, Math.floor((CW - 168 - 40) / 2 / (longest + (longest - 1) * 0.08)));
  const half = (w: string) => (w.length * cell + (w.length - 1) * Math.max(3, cell * 0.08)) / 2;
  const at = (w: string, px: number) => Math.min(CW - 84 - half(w), Math.max(84 + half(w), px));
  wordTiles(c, first, at(first, p0[0]), ty, cell, false, lock >= 0);
  wordTiles(c, last, at(last, pn[0]), ty, cell, true, lock >= 0);
  return ty + cell;
}

/**
 * Draw the scorecard and return the canvas.
 * puzzle: {number, par, bunker, lock}; path: the words played (only the first and last are ever drawn: the card must not leak the route);
 * opts: {date, streak, mulligan, url} (url: the page's address without the scheme, drawn as the call to action)
 */
export interface CardPuzzle {
  number: number;
  par: number;
  bunker?: boolean;
  lock?: number;
}
export interface CardOptions {
  date?: string;
  streak?: number;
  mulligan?: boolean | number;
  url?: string;
  tag?: string;
}

export async function renderCard(
  puzzle: CardPuzzle,
  path: string[],
  opts: CardOptions = {},
): Promise<HTMLCanvasElement> {
  try {
    await document.fonts.load("700 40px Fredoka");
    await document.fonts.load("500 40px Fredoka");
  } catch {}
  const cv = document.createElement("canvas");
  cv.width = CW;
  cv.height = CH;
  const c = cv.getContext("2d") as Ctx;
  const strokes = path.length - 1,
    par = puzzle.par;
  const tier = tierFor(strokes, par);
  const diff = strokes - par;

  c.fillStyle = "#0a1f12";
  c.fillRect(0, 0, CW, CH); // opaque ground: chat apps paint nothing in the corners
  c.save();
  rr(c, 34, 34, CW - 68, CH - 68, 50);
  c.clip(); // nothing may spill past the rounded frame
  drawBackground(c);

  // header
  c.textBaseline = "alphabetic";
  c.fillStyle = CREAM;
  c.font = "700 50px Fredoka, system-ui, sans-serif";
  spaced(c, "WORD GOLF", 100, 140, 10, "left");
  // mode + hole number + date, right-aligned at full contrast
  c.font = "600 34px Fredoka, system-ui, sans-serif";
  c.fillStyle = CREAM;
  spaced(
    c,
    `${puzzle.bunker ? "BUNKER" : "HOLE"} #${puzzle.number}${opts.date ? "  ·  " + opts.date.toUpperCase() : ""}`,
    CW - 100,
    138,
    3,
    "right",
  );

  if (opts.tag) {
    // practice rounds (archive / replay) are stamped so the image never reads as the daily score
    c.font = "700 30px Fredoka, system-ui, sans-serif";
    const t = opts.tag.toUpperCase() + " ROUND",
      w = c.measureText(t).width + t.length * 4 + 56;
    c.fillStyle = "#c9a227";
    rr(c, CW / 2 - w / 2, 160, w, 48, 24);
    c.fill();
    c.fillStyle = "#1f2a1f";
    spaced(c, t, CW / 2, 195, 4);
  }
  // verdict
  const label = tier.name;
  let fs = 190;
  c.font = `700 ${fs}px Fredoka, system-ui, sans-serif`;
  while (c.measureText(label).width + label.length * 6 > CW - 220 && fs > 80) {
    fs -= 6;
    c.font = `700 ${fs}px Fredoka, system-ui, sans-serif`;
  }
  c.save();
  c.shadowColor = "rgba(0,0,0,.5)";
  c.shadowOffsetY = 8;
  c.shadowBlur = 0;
  c.fillStyle = foil(c, tier.stops, 200, 230, 880, 230 + fs);
  spaced(c, label, CW / 2, 215 + fs * 0.78, 6);
  c.restore();
  const vy = 215 + fs * 0.78;
  c.font = "600 46px Fredoka, system-ui, sans-serif";
  c.fillStyle = CREAM;
  const sc = diff < 0 ? `−${-diff}` : diff === 0 ? "±0" : `+${diff}`;
  spaced(c, `${sc}   ·   ${strokes} STROKES   ·   PAR ${par}`, CW / 2, vy + 78, 3);
  if (opts.mulligan) {
    c.font = "600 34px Fredoka, system-ui, sans-serif";
    spaced(c, "MULLIGAN USED", CW / 2, vy + 128, 4);
  } // with the score info; clean runs add nothing
  // route
  const top = vy + 90;
  const groundY = top + 430;
  const endY = drawRoute(c, path, puzzle.bunker ? (puzzle.lock as number) : -1, {
    ground: groundY,
    top: top + 30 + (opts.mulligan ? 50 : 0),
    bottom: CH,
  });

  // pips: one per stroke in that edit's colour (the same three as the arcs and the emoji recap); a dashed hollow pip is a stroke left under par. Only the kinds are shown, never the words.
  const total = Math.max(par, strokes),
    pg = 16,
    pr = Math.min(31, Math.floor((CW - 240 - (total - 1) * pg) / (2 * total))),
    pw = total * (pr * 2) + (total - 1) * pg;
  const py = endY + 26 + pr;
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < total; i++) {
    const x = CW / 2 - pw / 2 + pr + i * (pr * 2 + pg);
    if (i < strokes) {
      const k = EDIT_STYLE[kindOf(path[i] as string, path[i + 1] as string)];
      drawPip(c, x, py, pr, k.color);
    } else {
      c.beginPath();
      c.arc(x, py, pr, 0, 7);
      c.lineWidth = 3;
      c.strokeStyle = puzzle.bunker ? "rgba(43,36,17,.55)" : "rgba(244,239,224,.45)";
      c.setLineDash([4, 6]);
      c.stroke();
      c.setLineDash([]);
    }
  }
  c.textBaseline = "alphabetic";
  c.fillStyle = puzzle.bunker ? "#2b2411" : "rgba(244,239,224,.9)";
  c.font = "500 34px Fredoka, system-ui, sans-serif"; // dark on sand
  if ((opts.streak ?? 0) >= 2) spaced(c, `${opts.streak}-DAY STREAK`, CW / 2, py + pr + 40, 4);
  if (opts.url) {
    // the link: a solid pill (deep green, or dark bark on sand) so it reads as the call to action
    let fs2 = 42;
    c.font = `700 ${fs2}px Fredoka, system-ui, sans-serif`;
    while (c.measureText(opts.url).width > CW - 260 && fs2 > 22) {
      fs2 -= 2;
      c.font = `700 ${fs2}px Fredoka, system-ui, sans-serif`;
    }
    const tw = c.measureText(opts.url).width,
      w = tw + 90,
      h = 76,
      x = CW / 2 - w / 2,
      y = CH - 160;
    rr(c, x, y, w, h, h / 2);
    c.fillStyle = puzzle.bunker ? "#4a3a12" : "#0d2a18";
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = tier.stops[1] as string;
    c.stroke();
    c.fillStyle = "#fffaf0";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(opts.url, CW / 2, y + h / 2 + 2);
    c.textBaseline = "alphabetic";
  }
  c.restore();
  drawFrame(c, tier); // frame on top of everything
  return cv;
}

export const cardBlob = (cv: HTMLCanvasElement) => new Promise<Blob | null>((res) => cv.toBlob(res, "image/png"));
