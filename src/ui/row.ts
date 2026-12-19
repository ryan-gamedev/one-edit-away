import { nth } from "./dom";
import { el, tile } from "./dom";
import { editKind, type Word } from "../domain";

type Kind = "~" | "+" | "-";
type KindInfo = readonly [cls: string, glyph: string, name: string];

export const KIND: Record<Kind, KindInfo> = {
  "~": ["sub", "~", "swap"],
  "+": ["add", "+", "add"],
  "-": ["del", "−", "del"],
};
export const kindHtml = (k: KindInfo) =>
  `<span class="g" role="img" aria-label="${k[2]}"></span><span class="w" aria-hidden="true"> ${k[2]}</span>`; // glyph (drawn in CSS) always, word hidden on narrow screens
export const KIND_NAME: Record<Kind, string> = { "~": "swap", "+": "add", "-": "remove" };

export interface RowOpts {
  withGhost?: boolean;
  hotAt?: number[];
  hotLabel?: string;
}

/** One stroke row. Every row sits on the same 7-column grid, left-aligned, so unchanged letters stay under the row above. */
export function rowEl(
  prev: Word | null,
  w: Word,
  locks: number[] = [],
  opts: boolean | RowOpts = false,
): HTMLLIElement {
  const { withGhost = false, hotAt = [], hotLabel = "" } = typeof opts === "boolean" ? { withGhost: opts } : opts;
  const li = document.createElement("li");
  const kind = prev ? editKind(prev, w) : null;
  let at = -1;
  const before = prev ?? "";
  if (kind) {
    at = 0;
    while (at < Math.min(before.length, w.length) && before[at] === w[at]) at++;
  }
  const lab = el("span", "lab " + (kind ? KIND[kind][0] : ""));
  lab.innerHTML = kind ? kindHtml(KIND[kind]) : "Start";
  if (kind) lab.setAttribute("aria-label", KIND[kind][2]); // the phone layout hides the glyph element and the word
  const tiles = el("div", "tiles");
  let col = 0;
  const put = (t: HTMLElement) => {
    t.style.gridColumn = String(++col);
    if (withGhost) t.style.gridRow = String(1);
    tiles.append(t);
  }; // explicit row so the ghost may share a cell
  [...w].forEach((c, k) => {
    const t =
      locks.includes(k) && !(kind === "+" && k === at)
        ? tile(c, "lock")
        : k === at && kind === "~"
          ? tile(c, "chg sub")
          : k === at && kind === "+"
            ? tile(c, locks.includes(k) ? "chg add lock" : "chg add")
            : tile(c);
    if (hotAt.includes(k) && hotLabel) {
      t.classList.add("hot");
      if (hotLabel === "!") t.classList.add("hot-now");
      t.dataset.hot = hotLabel;
    }
    put(t);
  });
  if (kind === "-" && withGhost) {
    // the removed letter sits where it stood, underneath; enter() slides the new word over it, then drops it
    const g = tile(nth(before, at), "ghost");
    g.style.gridColumn = String(at + 1);
    g.style.gridRow = String(1);
    tiles.prepend(g);
  }
  li.append(lab, tiles);
  return li;
}

export function firstDiff(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}
