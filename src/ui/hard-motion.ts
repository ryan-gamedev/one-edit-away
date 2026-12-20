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

/** After the tray changed. Hiding: the clone slides down inside a box the size of the tray, so it disappears at the keyboard's edge
 * and never reaches the hint line or adds overflow. Showing: the tray slides up out from under the keyboard. */
export function moveTray(hidden: boolean, ghost: Ghost[]): void {
  if (!hidden) {
    // Slides up from its own bottom edge: the clip-path keeps everything below that edge (the keyboard or the hint line) untouched.
    const t = $("tray"),
      h = t.getBoundingClientRect().height;
    anim(
      t,
      [
        { transform: `translateY(${h}px)`, clipPath: `inset(0 0 ${h}px 0)` },
        { transform: "none", clipPath: "inset(0 0 0 0)" },
      ],
      { duration: 260 },
    );
    return;
  }
  for (const g of ghost) {
    const box = document.createElement("div");
    box.style.cssText = `position:fixed;left:${g.rect.left}px;top:${g.rect.top}px;width:${g.rect.width}px;height:${g.rect.height}px;overflow:hidden;pointer-events:none`;
    const [node] = placeGhosts(box, [g]);
    if (!node) continue;
    node.style.position = "absolute";
    node.style.left = node.style.top = "0";
    document.body.append(box);
    retire(
      box,
      anim(node, [{ transform: "none" }, { transform: `translateY(${g.rect.height}px)` }], {
        duration: 240,
        easing: EASE.soft,
        fill: "both",
      }),
    );
  }
}
