import { $, el } from "./dom";
import { EASE, pop, bump, tick } from "../feedback/fx";
import { isReady } from "../state/game-store";
import { hardMode } from "../state/hard-mode";
import { done, path, puzzle } from "../state/store";
import { arrive } from "./hard-motion";

// ---- HUD: updated in place; numbers roll, new pips pop ----
export const tiny = matchMedia("(max-width:360px)");
tiny.addEventListener?.("change", () => {
  if (isReady()) renderHud(false);
});
export function renderHud(animate: boolean) {
  const strokes = path().length - 1,
    s = $("h-strokes");
  const blind = hardMode() && !done(); // hard mode: par stays hidden until the round is over, so nothing may hint at it
  const wasBlind = $("hud").classList.contains("blind");
  $("hud").classList.toggle("blind", blind);
  if (animate && wasBlind && !blind) arrive(false); // the round just ended: par is revealed
  const wasOver = s.classList.contains("over"),
    isOver = !blind && strokes > puzzle().par;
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
  const n = blind ? strokes : Math.max(puzzle().par, strokes);
  while (pips.children.length > n) pips.lastElementChild?.remove(); // hard mode switched on mid-round: drop the pips padded out to par
  while (pips.children.length < n) {
    const p = el("span", "pip");
    pips.append(p);
    if (animate) pop(p, { duration: 260 });
  }
  [...pips.children].forEach((p, i) => {
    const on = i < strokes;
    if (animate && on && !p.classList.contains("on")) bump(p, 1.5, { duration: 260, easing: EASE.spring });
    p.classList.toggle("on", on);
    p.classList.toggle("over", !blind && i >= puzzle().par);
  });
}
