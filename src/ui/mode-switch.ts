import { $, nth } from "./dom";
import { EASE, anim, pop } from "../feedback/fx";

import { MODES, RULES, type Mode } from "../domain";
import { dispatch, isReady } from "../state/game-store";
import { key } from "../state/launch";
import { S, modeName } from "../state/store";
import { introMode } from "./intro";
import { ensureLoaded } from "./load";
import { closeModal } from "./modal";
import { mount } from "./mount";

// the pill's gold highlight slides (FLIP: jump to the new spot, animate from the old one)
export function placeThumb(animate: boolean): void {
  const th = $("m-thumb"),
    a = $(`m-${modeName()}`);
  if (!a.offsetWidth) return;
  const old = { left: th.offsetLeft, width: th.offsetWidth };
  th.style.left = a.offsetLeft + "px";
  th.style.width = a.offsetWidth + "px";
  if (animate && old.width)
    anim(
      th,
      [
        { transform: `translateX(${old.left - a.offsetLeft}px) scaleX(${old.width / a.offsetWidth})` },
        { transform: "none" },
      ],
      { duration: 260, easing: EASE.out },
    ); // no overshoot
  for (const mode of MODES) {
    const id = MODE_TAB[mode],
      on = mode === modeName();
    $(id).classList.toggle("on", on);
    on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  }
}

/** The tab that switches to each mode. */
export const MODE_TAB: Record<Mode, "m-classic" | "m-bunker"> = { classic: "m-classic", bunker: "m-bunker" };

/** Paint the page for the mode on screen (the header edge colour eases over). */
export function paintMode(): void {
  for (const r of Object.values(RULES)) document.body.classList.toggle(r.id, r.id === modeName());
}

export function switchMode(mode: Mode): void {
  if (S.switching) {
    S.pendingMode = mode;
    return;
  }
  if (mode === modeName()) return;
  S.switching = true;
  closeModal($("result"));
  closeModal($("help"));
  const dir = MODES.indexOf(mode) > MODES.indexOf(modeName()) ? 1 : -1,
    parts = [$("hud"), $("chain")];
  dispatch({ type: "load", mode, day: key }); // parks this mode's game, brings the other one back (or starts loading it)
  const resumed = isReady();
  paintMode();
  placeThumb(true);
  // out: the board slides away from the new mode's side …
  const outs = parts.map((n) =>
    anim(
      n,
      [
        { transform: "none", opacity: 1 },
        { transform: `translateX(${-dir * 16}px)`, opacity: 0 },
      ],
      { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
    ),
  ); // a gentle nudge; the keyboard stays put
  const swap = () => {
    outs.forEach((a) => a?.cancel());
    ensureLoaded(() => {
      const m = mount();
      // … in: the other mode's board arrives from the other side
      parts.forEach((n) =>
        anim(
          n,
          [
            { transform: `translateX(${dir * 16}px)`, opacity: 0 },
            { transform: "none", opacity: 1 },
          ],
          { duration: 320, easing: EASE.out },
        ),
      );
      if (!resumed) {
        const first = nth(m.rows, 0);
        pop(first.firstElementChild, { duration: 260 });
        [...first.querySelectorAll(".t")].forEach((t, i) => pop(t, { duration: 260, delay: 140 + i * 40 }));
      }
      S.switching = false;
      introMode();
      if (S.pendingMode && S.pendingMode !== modeName()) {
        const q = S.pendingMode;
        S.pendingMode = null;
        switchMode(q);
      } else S.pendingMode = null;
    });
  };
  outs[0] ? outs[0].finished.then(swap, swap) : swap();
}
