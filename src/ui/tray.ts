import { $ } from "./dom";

import { cue, CUE } from "../feedback/cues";

import { S, path, done, mulligans, ready } from "../state/store";
import { modalOpen } from "./modal";

import { dispatch, isReady } from "../state/game-store";

// Both buttons are two-tap: the first tap arms the button ("Confirm", red, 3 s), the second does it. A stroke, a mode flip or arming the other button cancels it.
export let armT: ReturnType<typeof setTimeout> | undefined,
  armed: HTMLElement | null = null;
type TrayButton = "t-restart" | "t-undo";
export const BTN_LABEL: Record<TrayButton, string> = { "t-restart": "Restart", "t-undo": "Undo" };
export const disarm = () => {
  clearTimeout(armT);
  if (armed) {
    armed.classList.remove("arm");
    if (armed.lastElementChild)
      armed.lastElementChild.textContent = BTN_LABEL[armed.id === "t-undo" ? "t-undo" : "t-restart"];
  }
  armed = null;
};
export function confirmed(id: TrayButton): boolean {
  // true on the second tap
  const b = $(id);
  if (armed === b) {
    disarm();
    return true;
  }
  disarm();
  armed = b;
  b.classList.add("arm");
  if (b.lastElementChild) b.lastElementChild.textContent = "Confirm";
  armT = setTimeout(disarm, 3000);
  cue(CUE.RESTART_ARM);
  return false;
}
export const canMulligan = () => ready() && !S.switching && !done() && path().length >= 2 && !modalOpen();
export function restart() {
  // back to the tee word
  if (!canMulligan() || !confirmed("t-restart")) return;
  dispatch({ type: "restart" });
}
// Undo: take back the last stroke. Same solve behaviour as Restart: the score stands and the hole counts as a mulligan.
export function undo() {
  if (!canMulligan() || !confirmed("t-undo")) return;
  dispatch({ type: "undo" });
}
export function renderTray() {
  const can = isReady() && !done() && path().length > 1,
    tb = mulligans();
  disarm(); // any board change (a stroke, a mode flip) cancels an armed button
  $("t-restart").disabled = !can;
  $("t-undo").disabled = !can;
  const c = $("t-chip"),
    html = tb
      ? `<b class="pencil">Mulligan</b><small>used</small>`
      : `<b class="seal">✓ Clean</b><small>no mulligans</small>`;
  if (c.innerHTML !== html) c.innerHTML = html;
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initTray(): void {
  $("t-restart").addEventListener("pointerdown", (e) => e.preventDefault());
  // keep focus off the button so the hardware keyboard keeps typing
  $("t-restart").addEventListener("click", restart);

  $("t-undo").addEventListener("pointerdown", (e) => e.preventDefault());

  $("t-undo").addEventListener("click", undo);
}
