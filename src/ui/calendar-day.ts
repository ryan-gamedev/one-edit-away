// The strip under the calendar: one button per mode for the picked day, showing the result chip (or "Play") and opening that puzzle.
import {
  PUBLIC_MODES,
  addDays,
  cleanRunEndingOn,
  dayCleanliness,
  rulesFor,
  scoreName,
  tierOf,
  type CalCell,
  type DayKey,
  type Rules,
} from "../domain";
import { loadHistory } from "../state/retention";
import { el } from "./dom";

function modeButton(c: CalCell, r: Rules, today: DayKey, close: () => void): HTMLElement {
  const x = c.entries.find((e) => e.m === r.code),
    a = el("a", "gold alt dbtn");
  a.href = c.key === today ? `#${r.id}` : `#${r.id}&date=${c.key}`;
  a.append(el("b", "", r.name));
  if (x) {
    const chip = el("span", "achip", `${scoreName(x.s, x.p)} ${x.s}`);
    chip.dataset.tier = tierOf(x.s, x.p);
    a.append(chip);
  } else a.append(el("span", "dplay", "Play"));
  a.setAttribute("aria-label", x ? `Replay ${r.name}: ${scoreName(x.s, x.p)}, ${x.s} strokes` : `Play ${r.name}`);
  a.addEventListener("click", close);
  return a;
}

/** The strip for one day, or nothing for a day that cannot be opened (future, or before the first hole). */
export function dayStrip(c: CalCell, today: DayKey, close: () => void): HTMLElement {
  const box = el("div", "daystrip");
  box.setAttribute("aria-live", "polite");
  if (c.kind === "prelaunch" || c.kind === "future") return box;
  for (const r of PUBLIC_MODES.map(rulesFor)) box.append(modeButton(c, r, today, close));
  if (c.entries.some((e) => e.t)) {
    // what the mulligan cost: the clean streak that ran up to this day, if it was one worth naming
    const ended = cleanRunEndingOn(dayCleanliness(loadHistory()), addDays(c.key, -1));
    box.append(el("p", "dnote", `Mulligan used${ended >= 2 ? ` · ended a ${ended}-day clean streak` : ""}`));
  }
  return box;
}
