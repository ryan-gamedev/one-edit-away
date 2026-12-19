import { BACK9_HOLES, PUBLIC_MODES, rulesFor } from "../domain";
import { $, el } from "./dom";
import { back9CourseSummary, load } from "../state/storage";
import { EMPTY_STATS, type Stats } from "../state/stats";
import { isBack9 } from "../state/store";
import { calendarSection, currentStreak } from "./calendar";
import { closeModal, openModal } from "./modal";

// ---- history: lifetime stats per mode + the most recent finished games (games are logged from now on) ----
export function fillHistory() {
  const body = $("hist-body"),
    streak = currentStreak();
  $("hist-t").textContent = streak >= 2 ? `Calendar · ${streak}-day streak` : "Calendar"; // streaks show from 2 days, as on the scorecard
  body.replaceChildren(calendarSection(() => closeModal($("history"))));
  const sec = el("section", "hsec hmini");
  for (const lab of ["", "played", "best", "birdies", "pars"]) sec.append(el("small", "", lab));
  for (const { name, statsKey: sk } of PUBLIC_MODES.map(rulesFor)) {
    const s = load<Stats>(sk, { ...EMPTY_STATS });
    sec.append(
      el("b", "mn", name),
      ...([s.played, s.best, s.birdies, s.perfect] as const).map((v) => el("b", "", v ?? 0)),
    );
  }
  body.append(sec);
  // Secret mode: only ever shown while inside #back9, never to someone who has merely played it before.
  const b9 = back9CourseSummary();
  if (isBack9()) {
    const sec = el("section", "hsec");
    sec.append(el("h3", "", "Back 9"));
    const g = el("div", "hstats");
    for (const [val, lab] of [
      [`${b9.played}/${BACK9_HOLES}`, "holes"],
      [b9.birdies, "birdies"],
      [b9.perfect, "pars"],
    ] as const) {
      const c = document.createElement("div");
      c.append(el("b", "", val), el("small", "", lab));
      g.append(c);
    }
    sec.append(g);
    body.append(sec);
  }
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initHistory(): void {
  $("hist-btn").addEventListener("click", () => {
    fillHistory();
    openModal($("history"));
    document.querySelector<HTMLElement>("#hist-body .calday.sel")?.focus(); // keyboard users land on the picked day
  });
}
