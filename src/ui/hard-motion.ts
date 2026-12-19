// Hard mode switching on or off, and par being revealed when a hard round ends (proposals a / b / c).
import { EASE, anim, countUp, pop, tick } from "../feedback/fx";
import { $ } from "./dom";
import { retire, variant, type Ghost, placeGhosts, takeGhosts } from "./motion";

const parBox = () => $("hud").querySelector<HTMLElement>(".par:not(.hardtag)")!;
const tagBox = () => $("hud").querySelector<HTMLElement>(".hardtag")!;

/** The par readout (or the HARD tag) arrives. a: pops in · b: the number counts up / the tag rolls in · c: flips down like a card. */
export function arrive(toBlind: boolean): void {
  const box = toBlind ? tagBox() : parBox(),
    v = variant("hard");
  if (v === "a") pop(box, { duration: 300 });
  else if (v === "b") {
    if (toBlind) tick(box.querySelector("b"));
    else countUp($("h-par"), Number($("h-par").textContent), { ms: 520 });
    anim(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  } else
    anim(
      box,
      [
        { transform: "perspective(240px) rotateX(-90deg)", opacity: 0 },
        { transform: "perspective(240px) rotateX(0)", opacity: 1 },
      ],
      { duration: 380, easing: EASE.spring },
    );
}

/** Before the tray is hidden: keep a clone of it. */
export const holdTray = (): Ghost[] => takeGhosts([$("tray")]);

/** After the tray changed. Hiding: the clone leaves (a: slides down · b: folds shut · c: simple fade). Showing: it rises in. */
export function moveTray(hidden: boolean, ghost: Ghost[]): void {
  const v = variant("hard");
  if (!hidden) {
    anim(
      $("tray"),
      [
        { transform: v === "b" ? "scaleY(.05)" : "translateY(16px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: v === "c" ? 160 : 260,
        easing: EASE.out,
      },
    );
    return;
  }
  for (const g of placeGhosts($("dock"), ghost)) {
    g.style.transformOrigin = "50% 100%";
    const frames: Keyframe[] =
      v === "a"
        ? [
            { transform: "none", opacity: 1 },
            { transform: "translateY(18px)", opacity: 0 },
          ]
        : v === "b"
          ? [
              { transform: "scaleY(1)", opacity: 1 },
              { transform: "scaleY(.05)", opacity: 0 },
            ]
          : [{ opacity: 1 }, { opacity: 0 }];
    retire(g, anim(g, frames, { duration: v === "c" ? 160 : 240, easing: EASE.soft, fill: "both" }));
  }
}
