import { $ } from "./dom";
import { EASE, anim } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { persist } from "../state/storage";
import { S, path } from "../state/store";
import { modalOpen } from "./modal";
import { mount } from "./mount";
import { keepVisible } from "./scroll";

// ---- restart: one button back to the tee word. The score is never touched; a hole with no restarts earns a "clean card", otherwise the card says Mulligan Used. ----
export function remount() {
  const d0 = $("draft")?.getBoundingClientRect().top,
    g0 = $("chain").querySelector(".goal")?.getBoundingClientRect().top; // where the rows below the strokes were
  const m = mount(S.puzzle, S.state, { finalStats: S.finalStats });
  persist();
  // the draft and flag rows glide to their new spots (as they do when a stroke lands), instead of jumping; the strokes above don't move
  if (d0 != null)
    anim(m.draft, [{ transform: `translateY(${d0 - m.draft.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      easing: EASE.out,
    });
  const goal = $("chain").querySelector(".goal");
  if (goal && g0 != null)
    anim(goal, [{ transform: `translateY(${g0 - goal.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      delay: 40,
      easing: EASE.out,
    });
  keepVisible(m.draft);
}
// Both buttons are two-tap: the first tap arms the button ("Confirm", red, 3 s), the second does it. A stroke, a mode flip or arming the other button cancels it.
export let armT: ReturnType<typeof setTimeout> | undefined,
  armed: HTMLElement | null = null;
export const BTN_LABEL: Record<string, string> = { "t-restart": "Restart", "t-undo": "Undo" };
export const disarm = () => {
  clearTimeout(armT);
  if (armed) {
    armed.classList.remove("arm");
    if (armed.lastElementChild) armed.lastElementChild.textContent = BTN_LABEL[armed.id] ?? "";
  }
  armed = null;
};
export function confirmed(id: string): boolean {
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
export const canMulligan = () => S.ready && !S.switching && !S.state.done && path().length >= 2 && !modalOpen();
export function restart() {
  // back to the tee word
  if (!canMulligan() || !confirmed("t-restart")) return;
  S.state.tb++;
  S.state.path = [S.puzzle.start];
  S.state.locks = [[S.puzzle.lock as number]];
  remount();
  cue(CUE.RESTART_GO);
}
// Undo: take back the last stroke. Same solve behaviour as Restart: the score stands and the hole counts as a mulligan.
export function undo() {
  if (!canMulligan() || !confirmed("t-undo")) return;
  S.state.tb++;
  S.state.path.pop();
  S.state.locks.pop();
  remount();
  cue(CUE.RESTART_GO);
}
export function syncTray() {
  const can = S.ready && !S.state.done && path().length > 1,
    tb = S.state.tb;
  disarm(); // any board change (a stroke, a mode flip) cancels an armed button
  $<HTMLButtonElement>("t-restart").disabled = !can;
  $<HTMLButtonElement>("t-undo").disabled = !can;
  const c = $("t-chip"),
    html = tb
      ? `<b class="pencil">Mulligan</b><small>used</small>`
      : `<b class="seal">✓ Clean</b><small>no mulligans</small>`;
  if (c.innerHTML !== html) c.innerHTML = html;
}
$("t-restart").addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus off the button so the hardware keyboard keeps typing
$("t-restart").addEventListener("click", restart);
$("t-undo").addEventListener("pointerdown", (e) => e.preventDefault());
$("t-undo").addEventListener("click", undo);
