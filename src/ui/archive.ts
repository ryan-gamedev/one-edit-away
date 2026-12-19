import type { HistoryEntry } from "../state/stats";
import { $, el } from "./dom";
import { PUBLIC_MODES, dateKey, puzzleNumber, rulesFor } from "../domain";
import { LIVE_DAY } from "../state/launch";
import { load } from "../state/storage";
import { modeName, replaying } from "../state/store";
import { closeModal, openModal, pointerNav } from "./modal";
import { openHolesModal } from "./hazards";
import { endReplay } from "./replay";

// ---- archive: every past puzzle, playable as a throwaway round (?date= reloads the page in archive mode, which saves nothing) ----
export const todayKey = dateKey(),
  BASE = location.pathname;
export function goToday(e: Event): void {
  e.preventDefault();
  if (location.search) location.href = BASE + "#" + modeName();
  else {
    location.hash = modeName();
  }
}
export function fillArchive() {
  const body = $("arch-body"),
    days = [];
  for (let d = new Date(todayKey + "T00:00:00"); ;) {
    d.setDate(d.getDate() - 1);
    const k = dateKey(d);
    if (puzzleNumber(k) < 1) break;
    days.push(k);
  }
  body.replaceChildren();
  if (!LIVE_DAY) {
    const a = el("a", "gold", "← Back to today's puzzle");
    a.href = "#" + modeName();
    a.addEventListener("click", goToday);
    body.append(a);
  }
  if (!days.length) return body.append(el("p", "hempty", "Past puzzles will appear here after the first day."));
  const played = new Map(load<HistoryEntry[]>("oea:history", []).map((x): [string, HistoryEntry] => [x.d + x.m, x])); // read-only: archive rounds never write history
  const wrap = el("div", "alog");
  let ul: HTMLElement | null = null,
    month = "";
  for (const k of days) {
    const dt = new Date(k + "T00:00:00"),
      mo = dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (mo !== month) {
      month = mo;
      wrap.append(el("h4", "mh", mo));
      ul = el("ul", "");
      wrap.append(ul);
    }
    const when = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      n = puzzleNumber(k);
    const li = document.createElement("li"),
      tx = el("span", "", `#${n} · ${when}`);
    const done = PUBLIC_MODES.map(rulesFor)
      .map((r) => {
        const x = played.get(k + r.code);
        return x ? `${r.name} ${x.s}` : null;
      })
      .filter(Boolean);
    if (done.length) tx.append(el("small", "", "✓ " + done.join(" · ")));
    li.append(tx);
    for (const { id: m, name, code: c } of PUBLIC_MODES.map(rulesFor)) {
      const a = el("a", "", name),
        x = played.get(k + c);
      a.href = `#${m}&date=${k}`;
      a.setAttribute("aria-label", `${name}, hole ${n}, ${when}${x ? `, played: ${x.s} strokes` : ""}`);
      li.append(a);
    }
    ul?.append(li);
  }
  body.append(wrap);
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initArchive(): void {
  $("arch-btn").addEventListener("click", () => {
    closeModal($("history"));
    fillArchive();
    openModal($("archive"));
    $("arch-t").focus();
  });

  $("archive").addEventListener("close", () => {
    if (!pointerNav) $("hist-btn").focus();
  });
  // keyboard users land back on the button that opened it
  $("to-today").addEventListener("click", (e) => {
    if ($("to-today").dataset.holes) {
      closeModal($("result"));
      openHolesModal();
    } else goToday(e);
  });

  $("arch-home").addEventListener("click", (e) => {
    if (replaying()) {
      e.preventDefault();
      endReplay();
    } else goToday(e);
  });
}
