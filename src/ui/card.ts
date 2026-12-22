import { need, nth, rulesOfPuzzle, type HazardSpec, type Mode } from "../domain";
// Shareable scorecard image: the route's SHAPE as a golf-shot trace (one arc per edit), drawn on a canvas.
// Spoiler rule: it shows the tee and pin words and the kind of each edit, never the words in between.
import {
  CH,
  CW,
  CARD_THEME,
  CREAM,
  drawBackground,
  drawFrame,
  drawPip,
  foil,
  kindOf,
  rr,
  spaced,
  tierFor,
  EDIT_STYLE,
} from "./card-kit";
import { drawRoute } from "./card-route";

/**
 * Draw the scorecard and return the canvas.
 * puzzle: {number, par, bunker, lock}; path: the words played (only the first and last are ever drawn: the card must not leak the route);
 * opts: {date, streak, mulligan, url} (url: the page's address without the scheme, drawn as the call to action)
 */
export interface CardPuzzle {
  number: number;
  par: number;
  mode?: Mode;
  bunker?: boolean;
  lock?: number;
  hazards?: readonly HazardSpec[];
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
  const rules = rulesOfPuzzle(puzzle),
    theme = CARD_THEME[rules.id];
  const cv = document.createElement("canvas");
  cv.width = CW;
  cv.height = CH;
  const c = need(cv.getContext("2d"), "canvas context");
  const strokes = path.length - 1,
    par = puzzle.par;
  const tier = tierFor(strokes, par);
  const diff = strokes - par;

  c.fillStyle = "#0a1f12";
  c.fillRect(0, 0, CW, CH); // opaque ground: chat apps paint nothing in the corners
  c.save();
  rr(c, [34, 34, CW - 68, CH - 68], 50);
  c.clip(); // nothing may spill past the rounded frame
  drawBackground(c);

  // header
  c.textBaseline = "alphabetic";
  c.fillStyle = CREAM;
  c.font = "700 50px Fredoka, system-ui, sans-serif";
  spaced(c, "WORD GOLF", [100, 140], { sp: 10, align: "left" });
  // mode + hole number + date, right-aligned at full contrast
  c.font = "600 34px Fredoka, system-ui, sans-serif";
  c.fillStyle = CREAM;
  spaced(
    c,
    `${rules.noun.toUpperCase()} #${puzzle.number}${opts.date ? "  ·  " + opts.date.toUpperCase() : ""}`,
    [CW - 100, 138],
    { sp: 3, align: "right" },
  );

  if (opts.tag) {
    // practice rounds (archive / replay) are stamped so the image never reads as the daily score
    c.font = "700 30px Fredoka, system-ui, sans-serif";
    const t = opts.tag.toUpperCase() + " ROUND",
      w = c.measureText(t).width + t.length * 4 + 56;
    c.fillStyle = "#c9a227";
    rr(c, [CW / 2 - w / 2, 160, w, 48], 24);
    c.fill();
    c.fillStyle = "#1f2a1f";
    spaced(c, t, [CW / 2, 195], { sp: 4 });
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
  c.fillStyle = foil(c, tier.stops, [200, 230, 880, 230 + fs]);
  spaced(c, label, [CW / 2, 215 + fs * 0.78], { sp: 6 });
  c.restore();
  const vy = 215 + fs * 0.78;
  c.font = "600 46px Fredoka, system-ui, sans-serif";
  c.fillStyle = CREAM;
  const sc = diff < 0 ? `−${-diff}` : diff === 0 ? "±0" : `+${diff}`;
  spaced(c, `${sc}   ·   ${strokes} STROKES   ·   PAR ${par}`, [CW / 2, vy + 78], { sp: 3 });
  if (opts.mulligan) {
    c.font = "600 34px Fredoka, system-ui, sans-serif";
    spaced(c, "MULLIGAN USED", [CW / 2, vy + 128], { sp: 4 });
  } // with the score info; clean runs add nothing
  // route
  const top = vy + 90;
  const groundY = top + 430;
  const endY = drawRoute(c, path, rules.stuckIndex({ start: nth(path, 0), lock: puzzle.lock }), {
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
      const k = EDIT_STYLE[kindOf(nth(path, i), nth(path, i + 1))];
      drawPip(c, [x, py], pr, k.color);
    } else {
      c.beginPath();
      c.arc(x, py, pr, 0, 7);
      c.lineWidth = 3;
      c.strokeStyle = theme.hole;
      c.setLineDash([4, 6]);
      c.stroke();
      c.setLineDash([]);
    }
  }
  c.textBaseline = "alphabetic";
  c.fillStyle = theme.text;
  c.font = "500 34px Fredoka, system-ui, sans-serif"; // dark on sand
  if ((opts.streak ?? 0) >= 2) spaced(c, `${opts.streak}-DAY STREAK`, [CW / 2, py + pr + 40], { sp: 4 });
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
    rr(c, [x, y, w, h], h / 2);
    c.fillStyle = theme.chip;
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = nth(tier.stops, 1);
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
