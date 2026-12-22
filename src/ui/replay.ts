import { $ } from "./dom";

import { isMode } from "../domain";
import { dispatch } from "../state/game-store";
import { done, ready, replaying } from "../state/store";
import { closeModal, openModal } from "./modal";
import { openHolesModal } from "./hazards";
import { openHistory } from "./history";
import { switchMode } from "./mode-switch";
export function endReplay() {
  // back to the saved scorecard
  if (!replaying() || !ready()) return;
  closeModal($("result")); // lands on the finished board; "Show scorecard" reopens the saved result
  dispatch({ type: "endReplay" });
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initReplay(): void {
  $("reopen").addEventListener("click", () => openModal($("result")));

  // Replay: play the hole again as a throwaway round (like an archive puzzle). It starts with a mulligan already used and saves nothing;
  // the saved scorecard stays exactly as it was and "Done" / "Back to my scorecard" returns to it.
  $("replay").addEventListener("click", () => {
    if (!ready() || !done()) return;
    closeModal($("result"));
    dispatch({ type: "replay" });
  });

  $("to-card").addEventListener("click", endReplay);

  $("othermode").addEventListener("click", () => {
    const { href, history } = $("othermode").dataset;
    if (href || history) {
      closeModal($("result"));
      if (href) location.hash = href.slice(1);
      else openHistory();
      return;
    }
    const hole = $("othermode").dataset.hole;
    if (hole) {
      closeModal($("result"));
      if (hole === "all") openHolesModal();
      else switchMode("back9", Number(hole));
      return;
    }
    const m = $("othermode").dataset.mode;
    if (!isMode(m)) return;
    closeModal($("result"));
    switchMode(m);
  });
}
