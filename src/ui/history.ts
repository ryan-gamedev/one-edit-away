import { BACK9_HOLES, PUBLIC_MODES, rulesFor } from "../domain";
import { $, el } from "./dom";
import { back9CourseSummary, load } from "../state/storage";
import { EMPTY_STATS, type Stats } from "../state/stats";
import { isBack9 } from "../state/store";
import { cleanNow } from "../state/retention";
import { calendarSection, currentStreak } from "./calendar";
import { enterHistory } from "./history-motion";
import { closeModal, openModal } from "./modal";

/** Day streak, clean streak (with its best) and clean days: a mulligan resets the middle one and nothing else. */
function cleanTiles(dayStreak: number): HTMLElement {
  const c = cleanNow(),
    row = el("div", "hstats cleanrow");
  for (const [val, lab, cls] of [
    [dayStreak, "day streak", ""],
    [c.current, c.best > c.current ? `clean streak · best ${c.best}` : "clean streak", "cleanbox"],
    [c.played ? `${c.clean}/${c.played}` : 0, "clean days", ""],
  ] as const) {
    const t = el("div", cls);
    t.append(el("b", "", val), el("small", "", lab));
    row.append(t);
  }
  return row;
}

// ---- history: lifetime stats per mode + the most recent finished games (games are logged from now on) ----
export function fillHistory() {
  const body = $("hist-body"),
    streak = currentStreak();
  body.replaceChildren(
    cleanTiles(streak),
    calendarSection(() => closeModal($("history"))),
  );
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
  $("hist-btn").addEventListener("click", openHistory);
}

export function openHistory(): void {
  fillHistory();
  openModal($("history"));
  enterHistory($("hist-body"));
  document.querySelector<HTMLElement>("#hist-body .calday.sel")?.focus(); // keyboard users land on the picked day
}
