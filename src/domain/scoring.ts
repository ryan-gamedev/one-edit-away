import { nth } from "./util";
import { editKind } from "./moves";
import { rulesOfPuzzle } from "./rules";
import type { Puzzle, Word } from "./types";

/** Par is one stroke over the true minimum, so finding the shortest route beats par (a birdie). */
export const PAR_SLACK = 1;

/** Golf-style label for strokes vs par. The true minimum is par - PAR_SLACK (birdie). */
export function scoreName(strokes: number, par: number): string {
  const d = strokes - par;
  return d < 0
    ? "Birdie"
    : d === 0
      ? "Par"
      : d === 1
        ? "Bogey"
        : d === 2
          ? "Double bogey"
          : d === 3
            ? "Triple bogey"
            : "In the rough";
}

export interface ShareOptions {
  hints?: number;
  url?: string;
  streak?: number;
  /** Clean days in a row, this one included; shown on a clean card from 2. */
  clean?: number;
  /** Mulligans: tracked as a count, but the text only says whether one was used. */
  tb?: number;
  /** "archive" / "replay" marks a practice round so it never reads as the daily score. */
  tag?: string;
}

/** The share text: verdict first, the same names as the card. */
export function shareText(
  p: Pick<Puzzle, "number" | "start" | "goal" | "par" | "bunker" | "lock" | "mode" | "hazards">,
  path: Word[],
  opts: ShareOptions = {},
): string {
  const { hints = 0, url = "", streak = 0, tb = 0, tag = "", clean = 0 } = opts;
  const strokes = path.length - 1,
    d = strokes - p.par;
  const icon = { "~": "🟡", "+": "🟢", "-": "🔴" }; // the game's own edit colours: swap gold, add green, remove red
  const icons = path
    .slice(1)
    .map((w, i) => icon[editKind(nth(path, i), w)])
    .join("");
  const verdict = scoreName(strokes, p.par) + (d && d < 4 ? ` ${d < 0 ? "−" : "+"}${Math.abs(d)}` : "");
  const rules = rulesOfPuzzle(p);
  const head = `${rules.shareTitle} #${p.number}${tag ? ` (${tag})` : ""} · ${verdict}`;
  const stats = `${strokes} strokes · par ${p.par}${streak >= 2 ? ` · 🔥 ${streak}-day streak` : ""}${hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}`;
  return [
    head,
    `${p.start.toUpperCase()} → ${p.goal.toUpperCase()}${rules.shareDetail(p)}`,
    icons,
    stats,
    tb ? "Mulligan Used" : `✓ clean card${clean >= 2 ? ` · ${clean} in a row` : ""}`,
    ...(url ? [url] : []),
  ].join("\n");
}
