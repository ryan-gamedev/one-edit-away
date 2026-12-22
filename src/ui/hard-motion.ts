// Hard mode switching on or off, and par being revealed when a hard round ends.
import { EASE, anim, pop } from "../feedback/fx";
import { hardMode } from "../state/hard-mode";
import { $ } from "./dom";

/** The par readout (or, going into hard mode, the HARD tag) pops in. */
export function arrive(toBlind: boolean): void {
  pop($("hud").querySelector(toBlind ? ".hardtag" : ".par:not(.hardtag)"), { duration: 300 });
}

/**
 * The tray folds away (hiding) or opens out (showing) by animating its own height and padding. The divider line above it belongs to
 * the dock, so it never moves on its own, and the dock grows or shrinks smoothly: nothing jumps, nothing overlaps the keyboard or hint.
 * Call after renderTray(), which has already put the `off` class where it belongs.
 */
export function slideTray(hidden: boolean): void {
  const t = $("tray"),
    settle = () => {
      t.style.overflow = t.style.pointerEvents = "";
      t.classList.toggle("off", hardMode());
    };
  if (hidden) t.classList.remove("off"); // keep it on screen while it folds away
  const full = t.getBoundingClientRect().height;
  if (!full) return settle(); // not on screen at all (the round is over): nothing to animate
  const cs = getComputedStyle(t),
    open = { height: `${full}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom },
    shut = { height: "0px", paddingTop: "0px", paddingBottom: "0px" };
  t.style.overflow = "hidden";
  t.style.pointerEvents = "none";
  const a = anim(t, hidden ? [open, shut] : [shut, open], { duration: 260, easing: EASE.out, fill: "both" });
  if (!a) return settle();
  a.finished.then(() => {
    settle();
    a.cancel();
  }, settle);
}
