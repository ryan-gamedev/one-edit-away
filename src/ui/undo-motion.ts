// The row(s) an Undo or Restart takes off the board leave as ghosts instead of vanishing (proposals a / b / c).
import { EASE, anim } from "../feedback/fx";
import { $ } from "./dom";
import { retire, variant, type Ghost, placeGhosts } from "./motion";

/** Rows past the first `keep` are about to be removed: remember them (call before the board is rebuilt). */
export const goneRows = (keep: number): Element[] =>
  [...$("chain").children].filter((r) => !r.matches(".draft, .goal")).slice(keep);

type Leave = (row: HTMLElement, i: number, last: number) => Animation | null;
const LEAVE: Record<"a" | "b" | "c", Leave> = {
  // a: the row slides off to the left and fades; a Restart peels the rows away from the bottom up
  a: (row, i, last) =>
    anim(
      row,
      [
        { transform: "none", opacity: 1 },
        { transform: "translateX(-44px)", opacity: 0 },
      ],
      {
        duration: 220,
        delay: (last - i) * 40,
        easing: EASE.soft,
        fill: "both",
      },
    ),
  // b: the tiles are picked up one by one: each shrinks, tilts and drops away
  b: (row, i, last) => {
    const tiles = [...row.querySelectorAll(".t, .lab")];
    let done: Animation | null = null;
    tiles.forEach((t, k) => {
      done = anim(
        t,
        [
          { transform: "none", opacity: 1 },
          { transform: `translateY(14px) rotate(${k % 2 ? 14 : -14}deg) scale(.4)`, opacity: 0 },
        ],
        {
          duration: 240,
          delay: (last - i) * 40 + k * 28,
          easing: EASE.soft,
          fill: "both",
        },
      );
    });
    return done;
  },
  // c: the row folds up like a shutter while the rows below close the gap
  c: (row, i, last) => {
    row.style.transformOrigin = "50% 0";
    return anim(
      row,
      [
        { transform: "scaleY(1)", opacity: 1 },
        { transform: "scaleY(.05)", opacity: 0 },
      ],
      {
        duration: 260,
        delay: (last - i) * 40,
        easing: EASE.out,
        fill: "both",
      },
    );
  },
};

/** Call after the board is rebuilt, with the ghosts taken before it. */
export function leave(ghosts: Ghost[]): void {
  const rows = placeGhosts($("chain"), ghosts),
    go = LEAVE[variant("undo")];
  rows.forEach((r, i) => retire(r, go(r, i, rows.length - 1)));
}
