import type { Mode } from "../domain";
import { $ } from "./dom";
import { cue, CUE } from "../feedback/cues";
import { dispatch } from "../state/game-store";
import { done, ready, replaying } from "../state/store";
import { closeModal, openModal } from "./modal";
import { switchMode } from "./mode-switch";
import { mount } from "./mount";

$("reopen").addEventListener("click", () => openModal($("result")));
// Replay: play the hole again as a throwaway round (like an archive puzzle). It starts with a mulligan already used and saves nothing;
// the saved scorecard stays exactly as it was and "Done" / "Back to my scorecard" returns to it.
$("replay").addEventListener("click", () => {
  if (!ready() || !done()) return;
  closeModal($("result"));
  dispatch({ type: "replay" });
  mount();
  cue(CUE.RESTART_GO);
});
export function endReplay() {
  // back to the saved scorecard
  if (!replaying() || !ready()) return;
  closeModal($("result")); // lands on the finished board; "Show scorecard" reopens the saved result
  dispatch({ type: "endReplay" });
  mount();
}
$("to-card").addEventListener("click", endReplay);
$("othermode").addEventListener("click", () => {
  const m = $("othermode").dataset.mode as Mode;
  closeModal($("result"));
  switchMode(m);
});
