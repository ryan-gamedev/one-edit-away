import { $ } from "./dom";

import { cue, CUE } from "../feedback/cues";

import { S, path, done, mulligans, ready } from "../state/store";
import { cleanNow } from "../state/retention";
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
  paintChip();
};
// The chip says whether the card is clean. While a button is armed on a clean card it warns what the second tap costs.
const paintChip = (warn = false) => {
  const c = $("t-chip"),
    streak = cleanNow().current,
    html = mulligans()
      ? `<b class="pencil">Mulligan</b><small>used</small>`
      : warn
        ? `<b class="warn">✕ Clean card ends</b><small>${streak >= 2 ? `ends ${streak}-day streak` : "if you confirm"}</small>`
        : `<b class="seal">✓ Clean</b><small>no mulligans</small>`;
  if (c.innerHTML !== html) c.innerHTML = html;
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
  paintChip(true);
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
  const can = isReady() && !done() && path().length > 1;
  disarm(); // any board change (a stroke, a mode flip) cancels an armed button; it also repaints the chip
  $("t-restart").disabled = !can;
  $("t-undo").disabled = !can;
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initTray(): void {
  $("t-restart").addEventListener("pointerdown", (e) => e.preventDefault());
  // keep focus off the button so the hardware keyboard keeps typing
  $("t-restart").addEventListener("click", restart);

  $("t-undo").addEventListener("pointerdown", (e) => e.preventDefault());

  $("t-undo").addEventListener("click", undo);
}
