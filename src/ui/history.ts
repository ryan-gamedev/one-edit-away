import { BACK9_HOLES, PUBLIC_MODES, rulesFor } from "../domain";
import { $, el } from "./dom";
import { back9CourseSummary, load } from "../state/storage";
import { EMPTY_STATS, type HistoryEntry, type Stats } from "../state/stats";
import { isBack9 } from "../state/store";
import { openModal } from "./modal";

// ---- history: lifetime stats per mode + the most recent finished games (games are logged from now on) ----
export function fillHistory() {
  const log = load<HistoryEntry[]>("oea:history", []),
    body = $("hist-body");
  body.replaceChildren();
  for (const { name, statsKey: sk, code: m } of PUBLIC_MODES.map(rulesFor)) {
    const s = load<Stats>(sk, { ...EMPTY_STATS }),
      sec = el("section", "hsec");
    sec.append(el("h3", "", name));
    const g = el("div", "hstats");
    for (const [k, lab] of [
      ["played", "played"],
      ["streak", "streak"],
      ["best", "best"],
      ["birdies", "birdies"],
      ["perfect", "pars"],
    ] as const) {
      const c = document.createElement("div");
      c.append(el("b", "", s[k] ?? 0), el("small", "", lab));
      g.append(c);
    }
    sec.append(g);
    const mine = log
      .filter((x) => x.m === m)
      .slice(-8)
      .reverse();
    if (mine.length) {
      const ul = el("ul", "hlog");
      for (const x of mine) {
        const li = document.createElement("li"),
          d = x.s - x.p;
        li.append(
          el("span", "", `#${x.n} · ${x.d}`),
          el(
            "span",
            d < 0 ? "u" : d > 0 ? "o" : "",
            `${x.s}/${x.p} ${d < 0 ? "birdie" : d === 0 ? "par" : "+" + d}${x.t ? " · mulligan" : ""}`,
          ),
        );
        ul.append(li);
      }
      sec.append(ul);
    } else sec.append(el("p", "hempty", "Finished games will be listed here."));
    body.append(sec);
  }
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
  });
}
