import { $ } from "./dom";
import { LIVE_DAY } from "../state/launch";
import { isBack9, modeName, practising, replay } from "../state/store";
import { setBanner } from "./banner-motion";

let wasOn: boolean | null = null; // null until the first paint, which never animates

/** The gold strip that says this round is not saved: an archive day, a replay of today's hole, or the practice hole. */
export function renderBanner(): void {
  const r = replay(),
    p = practising(),
    on = p || !!r || (!LIVE_DAY && !isBack9()),
    b = $("arch-banner");
  if (on) {
    $("ab-t").textContent = p ? "Practice hole" : r ? "Replay round" : "Archive round";
    $("ab-s").textContent = p
      ? "Doesn't count toward your stats"
      : r
        ? `Not saved · your score: ${r.round.path.length - 1}`
        : "Not saved · leaving restarts it";
    const a = $("arch-home");
    a.textContent = p ? "Skip ›" : r ? "Done ›" : "Today ›";
    a.href = "#" + modeName();
    a.setAttribute("aria-label", !p && r ? "Done: back to my saved scorecard" : "Back to today's puzzle");
  }
  if (wasOn !== on) setBanner(b, on, wasOn !== null);
  wasOn = on;
}
