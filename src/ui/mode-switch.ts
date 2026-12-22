import { $, nth } from "./dom";
import { EASE, anim, pop } from "../feedback/fx";

import {
  BACK9_HOLES,
  MODES,
  PUBLIC_MODES,
  RULES,
  isPublicMode,
  puzzleNumber,
  type Mode,
  type PublicMode,
} from "../domain";
import { dispatch, isReady } from "../state/game-store";
import { key, startHole } from "../state/launch";
import { S, modeName, puzzle } from "../state/store";
import { introMode } from "./intro";
import { ensureLoaded } from "./load";
import { closeModal } from "./modal";
import { mount } from "./mount";
import { renderCoach } from "./practice";

let pendingHole: number | undefined;

export function updateHeaderMeta(): void {
  if (modeName() === "back9") {
    const n = isReady() ? puzzle().number : startHole();
    $("hole").textContent = `${n}/${BACK9_HOLES}`;
    $("date").textContent = "Back 9";
    return;
  }
  $("hole").textContent = String(puzzleNumber(key));
  $("date").textContent = new Date(key + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// the pill's gold highlight slides (FLIP: jump to the new spot, animate from the old one)
export function placeThumb(animate: boolean): void {
  const th = $("m-thumb"),
    cur = modeName();
  if (!isPublicMode(cur)) {
    th.style.width = "0px";
    for (const mode of PUBLIC_MODES) {
      const el = $(MODE_TAB[mode]);
      el.classList.remove("on");
      el.removeAttribute("aria-current");
    }
    return;
  }
  const a = $(MODE_TAB[cur]);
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
  for (const mode of PUBLIC_MODES) {
    const id = MODE_TAB[mode],
      on = mode === cur;
    $(id).classList.toggle("on", on);
    on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  }
}

/** The tab that switches to each public mode. */
export const MODE_TAB: Record<PublicMode, "m-classic" | "m-bunker"> = { classic: "m-classic", bunker: "m-bunker" };

/** Paint the page for the mode on screen (the header edge colour eases over). */
export function paintMode(): void {
  for (const r of Object.values(RULES)) document.body.classList.toggle(r.id, r.id === modeName());
}

export function switchMode(mode: Mode, hole?: number): void {
  if (S.switching) {
    S.pendingMode = mode;
    pendingHole = hole;
    return;
  }
  const targetHole = mode === "back9" ? (hole ?? startHole()) : undefined;
  if (mode === modeName() && (mode !== "back9" || (isReady() && puzzle().number === targetHole))) return;
  S.switching = true;
  closeModal($("result"));
  closeModal($("help"));
  const dir = MODES.indexOf(mode) >= MODES.indexOf(modeName()) ? 1 : -1,
    parts = [$("hud"), $("hazards"), $("chain")];
  dispatch({ type: "load", mode, day: key, ...(targetHole !== undefined ? { hole: targetHole } : {}) });
  const resumed = isReady();
  paintMode();
  placeThumb(true);
  updateHeaderMeta();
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
      updateHeaderMeta();
      const m = mount();
      renderCoach(); // switching away from the practice hole takes its coach with it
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
      if (S.pendingMode) {
        const q = S.pendingMode,
          qh = pendingHole;
        S.pendingMode = null;
        pendingHole = undefined;
        switchMode(q, qh);
      } else pendingHole = undefined;
    });
  };
  outs[0] ? outs[0].finished.then(swap, swap) : swap();
}
