import { $, el } from "./dom";
import { load } from "../state/storage";
import { EMPTY_STATS, type HistoryEntry, type Stats } from "../state/stats";
import { openModal } from "./modal";

// ---- history: lifetime stats per mode + the most recent finished games (games are logged from now on) ----
export function fillHistory() {
  const log = load<HistoryEntry[]>("oea:history", []),
    body = $("hist-body");
  body.replaceChildren();
  for (const [name, sk, m] of [
    ["Classic", "oea:stats", "c"],
    ["Bunker", "oea:stats:bunker", "b"],
  ] as const) {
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
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initHistory(): void {
  $("hist-btn").addEventListener("click", () => {
    fillHistory();
    openModal($("history"));
  });
}
