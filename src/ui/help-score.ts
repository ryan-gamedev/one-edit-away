import { scoreName } from "../domain";
import { el } from "./dom";

/** The help slide that says what par, birdie and bogey mean. Names come from `scoreName`, so they always match the scorecard. */
const ROWS: readonly (readonly [tier: string, over: number, text: string])[] = [
  ["birdie", -1, "Better than par"],
  ["par", 0, "Exactly par"],
  ["bogey", 1, "One stroke over"],
  ["double", 2, "Two strokes over"],
  ["rough", 3, "Three over (four or more: In the rough)"],
];

export function scoreSlide(title: string): HTMLElement {
  const sl = el("section", "slide"),
    intro = el("p", "");
  intro.innerHTML =
    "<b>Par</b> is the target: the shortest route, plus one stroke. On your scorecard each pip is a stroke, and the <b>pill</b> holds the strokes up to par. Ringed pips past it are over.";
  const list = el("ul", "scoring");
  for (const [tier, over, text] of ROWS) {
    const badge = el("span", "verdict", scoreName(5 + over, 5).toUpperCase() + (tier === "rough" ? "+" : ""));
    badge.dataset.tier = tier;
    list.append(badge, el("span", "", text));
  }
  sl.append(el("h2", "k-goal", title), intro, list);
  return sl;
}
