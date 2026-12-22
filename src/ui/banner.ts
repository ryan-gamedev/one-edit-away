import { $ } from "./dom";
import { LIVE_DAY } from "../state/launch";
import { isBack9, modeName, replay } from "../state/store";

/** The gold strip that says this round is not saved: an archive day, or a replay of today's hole. */
export function renderBanner(): void {
  const r = replay(),
    on = !!r || (!LIVE_DAY && !isBack9()),
    b = $("arch-banner");
  b.hidden = !on;
  if (!on) return;
  $("ab-t").textContent = r ? "Replay round" : "Archive round";
  $("ab-s").textContent = r ? `Not saved · your score: ${r.round.path.length - 1}` : "Not saved · leaving restarts it";
  const a = $("arch-home");
  a.textContent = r ? "Done ›" : "Today ›";
  a.href = "#" + modeName();
  a.setAttribute("aria-label", r ? "Done: back to my saved scorecard" : "Back to today's puzzle");
}
