// The route drawing of the scorecard: the tee and pin words as tiles, and one arc per edit between them.
import { CH, CW, INK, EDIT_STYLE, drawBall, drawFlag, kindOf, rr, type Ctx, type EditStyle, type Pt } from "./card-kit";

/** Word as a row of letter tiles, centered on cx, top at y. `lock` marks the stuck bunker tile. */
export function wordTiles(c: Ctx, word: string, [cx, y]: Pt, look: { cell: number; strong: boolean; sand: boolean }) {
  const { cell, strong, sand } = look;
  const gap = Math.max(3, cell * 0.08),
    w = word.length * cell + (word.length - 1) * gap;
  c.save();
  c.font = `700 ${Math.round(cell * 0.66)}px Fredoka, ui-rounded, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  [...word].forEach((ch, k) => {
    const x = cx - w / 2 + k * (cell + gap);
    c.fillStyle = sand ? "rgba(74,56,12,.4)" : "rgba(0,0,0,.35)";
    rr(c, [x, y + 5, cell, cell], cell * 0.2);
    c.fill();
    c.fillStyle = strong ? "#fff7d6" : "#fffdf3";
    rr(c, [x, y, cell, cell], cell * 0.2);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = sand ? "#7a6224" : "#1f4a2c";
    c.stroke(); // on the sand hill the edge turns bark brown
    c.fillStyle = INK;
    c.fillText(ch.toUpperCase(), x + cell / 2, y + cell / 2 + cell * 0.04);
  });
  c.restore();
}

export function drawRoute(c: Ctx, path: string[], lock: number, area: { ground: number; top: number; bottom: number }) {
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
  for (let i = 0; i < n - 1; i++) drawBall(c, [P(i)[0], P(i)[1] - 12], 13, i === 0 ? "#ffffff" : null);
  drawFlag(c, pn[0], pn[1] + 2, 1);
  drawBall(c, [pn[0] - 4, pn[1] - 10], 13, "#fff3b0");

  // Only the tee and pin words (public, same as the text recap). The words in between are never drawn: that would hand out the route.
  // They are the hero of the card: as big as fits (up to 76px) so they read in a chat thumbnail; both words share one size.
  const ty = Math.max(...pts.map((p) => p[1])) + 50;
  const longest = Math.max(first.length, last.length),
    cell = Math.min(76, Math.floor((CW - 168 - 40) / 2 / (longest + (longest - 1) * 0.08)));
  const half = (w: string) => (w.length * cell + (w.length - 1) * Math.max(3, cell * 0.08)) / 2;
  const at = (w: string, px: number) => Math.min(CW - 84 - half(w), Math.max(84 + half(w), px));
  wordTiles(c, first, [at(first, p0[0]), ty], { cell, strong: false, sand: lock >= 0 });
  wordTiles(c, last, [at(last, pn[0]), ty], { cell, strong: true, sand: lock >= 0 });
  return ty + cell;
}
