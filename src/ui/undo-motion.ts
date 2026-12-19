// The row(s) an Undo or Restart takes off the board slide away as ghosts instead of vanishing.
// A Restart peels the rows off from the bottom up.
import { EASE, anim } from "../feedback/fx";
import { $ } from "./dom";
import { placeGhosts, retire, type Ghost } from "./motion";

/** Rows past the first `keep` are about to be removed: they are the ones to take ghosts of (call before the rebuild). */
export const goneRows = (keep: number): Element[] =>
  [...$("chain").children].filter((r) => !r.matches(".draft, .goal")).slice(keep);

/** Call after the board is rebuilt, with the ghosts taken before it. */
export function leave(ghosts: Ghost[]): void {
  const rows = placeGhosts($("chain"), ghosts),
    last = rows.length - 1;
  rows.forEach((row, i) =>
    retire(
      row,
      anim(
        row,
        [
          { transform: "none", opacity: 1 },
          { transform: "translateX(-44px)", opacity: 0 },
        ],
        { duration: 220, delay: (last - i) * 40, easing: EASE.soft, fill: "both" },
      ),
    ),
  );
}
