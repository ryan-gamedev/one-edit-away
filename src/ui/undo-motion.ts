// The row(s) an Undo or Restart takes off the board are struck through in red and then fade, like a word crossed out on a
// scorecard. A Restart strikes the rows from the top down.
import { EASE, anim } from "../feedback/fx";
import { $ } from "./dom";
import { placeGhosts, retire, type Ghost } from "./motion";

/** Rows past the first `keep` are about to be removed: they are the ones to take ghosts of (call before the rebuild). */
export const goneRows = (keep: number): Element[] =>
  [...$("chain").children].filter((r) => !r.matches(".draft, .goal")).slice(keep);

/** Call after the board is rebuilt, with the ghosts taken before it. */
export function leave(ghosts: Ghost[]): void {
  placeGhosts($("chain"), ghosts).forEach((row, i) => {
    const line = document.createElement("i");
    line.style.cssText =
      "position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:var(--red);transform-origin:left;pointer-events:none";
    row.append(line);
    const delay = i * 50;
    anim(line, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
      duration: 140,
      delay,
      easing: EASE.out,
      fill: "both",
    });
    retire(
      row,
      anim(row, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        delay: delay + 150,
        easing: EASE.soft,
        fill: "both",
      }),
    );
  });
}
