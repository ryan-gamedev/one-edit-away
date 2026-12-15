import { $, el } from "./dom";
import { EASE, pop, bump, tick } from "../feedback/fx";
import { path, puzzle } from "../state/store";
import { syncTray } from "./tray";

// ---- HUD: updated in place; numbers roll, new pips pop ----
export const tiny = matchMedia("(max-width:360px)");
tiny.addEventListener?.("change", () => {
  if (puzzle()) updateHud(false);
});
export function updateHud(animate: boolean) {
  syncTray();
  const strokes = path().length - 1,
    s = $("h-strokes");
  const wasOver = s.classList.contains("over"),
    isOver = strokes > puzzle().par;
  s.classList.toggle("over", isOver);
  if (s.textContent !== String(strokes)) {
    s.textContent = String(strokes);
    if (animate) tick(s);
  }
  if (animate && isOver && !wasOver) bump(s, 1.35, { duration: 320, easing: EASE.spring }); // crossing par: the count turns red and pulses
  const pips = $("pips");
  if (tiny.matches) {
    pips.replaceChildren();
    return;
  } // too narrow for the pip row (it pushes PAR off-screen): the stroke count is enough
  const n = Math.max(puzzle().par, strokes);
  while (pips.children.length < n) {
    const p = el("span", "pip");
    pips.append(p);
    if (animate) pop(p, { duration: 260 });
  }
  [...pips.children].forEach((p, i) => {
    const on = i < strokes;
    if (animate && on && !p.classList.contains("on")) bump(p, 1.5, { duration: 260, easing: EASE.spring });
    p.classList.toggle("on", on);
    p.classList.toggle("over", i >= puzzle().par);
  });
}
