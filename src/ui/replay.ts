import type { Mode } from "../domain";
import { $ } from "./dom";
import { cue, CUE } from "../feedback/cues";
import { S } from "../state/store";
import { closeModal, openModal } from "./modal";
import { switchMode } from "./mode-switch";
import { mount } from "./mount";

$("reopen").addEventListener("click", () => openModal($("result")));
// Replay: play the hole again as a throwaway round (like an archive puzzle). It starts with a mulligan already used and saves nothing;
// the saved scorecard stays exactly as it was and "Done" / "Back to my scorecard" returns to it.
$("replay").addEventListener("click", () => {
  if (!S.ready || S.switching || !S.state.done) return;
  const orig = S.state.replay?.orig ?? S.state,
    origStats = S.state.replay ? S.state.replay.origStats : S.finalStats;
  closeModal($("result"));
  S.state = {
    path: [S.puzzle.start],
    locks: [[S.puzzle.lock as number]],
    done: false,
    tb: 1,
    replay: { orig, origStats },
  };
  mount(S.puzzle, S.state, { finalStats: origStats });
  cue(CUE.RESTART_GO);
});
export function endReplay() {
  // back to the saved scorecard
  if (!S.state.replay || !S.ready || S.switching) return;
  const { orig, origStats } = S.state.replay;
  closeModal($("result")); // lands on the finished board; "Show scorecard" reopens the saved result
  S.state = orig;
  mount(S.puzzle, S.state, { finalStats: origStats });
}
$("to-card").addEventListener("click", endReplay);
$("othermode").addEventListener("click", () => {
  const m = $("othermode").dataset.mode as Mode;
  closeModal($("result"));
  switchMode(m);
});
