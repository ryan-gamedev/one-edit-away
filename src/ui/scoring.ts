import { scoreName } from "../domain";
import { $, el } from "./dom";
import { openModal } from "./modal";

/** What each badge means. The names come from `scoreName` (shown against a par of 5), so they always match the scorecard. */
const ROWS: readonly (readonly [tier: string, over: number, text: string])[] = [
  ["birdie", -1, "Better than par"],
  ["par", 0, "Exactly par"],
  ["bogey", 1, "One stroke over"],
  ["double", 2, "Two strokes over"],
  ["rough", 3, "Three strokes over"],
  ["rough", 4, "Four or more over"],
];

function fillScoring(): void {
  const intro = el("p", "");
  intro.innerHTML =
    "<b>Par</b> is the target: the shortest route, plus one stroke. On your scorecard each pip is a stroke. A red ring marks a stroke over par, and a dashed pip is a stroke to spare.";
  const list = el("div", "scoring");
  for (const [tier, over, text] of ROWS) {
    const badge = el("span", "verdict", scoreName(5 + over, 5).toUpperCase());
    badge.dataset.tier = tier;
    list.append(badge, el("span", "", text));
  }
  $("scoring-body").replaceChildren(intro, list);
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initScoring(): void {
  fillScoring();
  $("score-help").addEventListener("click", () => openModal($("scoring")));
}
