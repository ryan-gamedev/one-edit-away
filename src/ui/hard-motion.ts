// Hard mode switching on or off, and par being revealed when a hard round ends.
import { EASE, anim, pop } from "../feedback/fx";
import { $ } from "./dom";
import { placeGhosts, retire, takeGhosts, type Ghost } from "./motion";

/** The par readout (or, going into hard mode, the HARD tag) pops in. */
export function arrive(toBlind: boolean): void {
  pop($("hud").querySelector(toBlind ? ".hardtag" : ".par:not(.hardtag)"), { duration: 300 });
}

/** Before the tray is hidden: keep a clone of it. */
export const holdTray = (): Ghost[] => takeGhosts([$("tray")]);

/** After the tray changed. Hiding: the clone slides down under the keyboard. Showing: the tray slides up out from under it. */
export function moveTray(hidden: boolean, ghost: Ghost[]): void {
  if (!hidden) {
    anim($("tray"), [{ transform: "translateY(48px)" }, { transform: "none" }], { duration: 260 });
    return;
  }
  for (const g of placeGhosts($("dock"), ghost)) {
    g.style.zIndex = "0"; // the keyboard (z-index 1) paints over it
    const dy = g.getBoundingClientRect().height + 8;
    retire(
      g,
      anim(g, [{ transform: "none" }, { transform: `translateY(${dy}px)` }], {
        duration: 240,
        easing: EASE.soft,
        fill: "both",
      }),
    );
  }
}
