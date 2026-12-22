// The scorecard's second button once today is finished in both modes: the next unplayed past hole, else the calendar.
import { PUBLIC_MODES, rulesFor } from "../domain";
import { catchUpTarget } from "../state/retention";

const short = (k: string) =>
  new Date(k + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const longDate = (k: string) =>
  new Date(k + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric" });

/** Label the button; `data-href` (a past hole) or `data-history` tells the click handler where it goes. */
export function setCatchUp(btn: HTMLElement): void {
  delete btn.dataset.mode;
  const t = catchUpTarget();
  if (!t) {
    btn.textContent = "History";
    btn.setAttribute("aria-label", "Open the calendar of past results");
    btn.dataset.history = "1";
    return;
  }
  const r = PUBLIC_MODES.map(rulesFor).find((x) => x.code === t.mode);
  btn.textContent = `Catch up · ${short(t.day)}`;
  btn.setAttribute(
    "aria-label",
    `Play ${r?.name ?? "a"} hole from ${longDate(t.day)}, practice only. ${t.count} unplayed`,
  );
  btn.dataset.href = `#${r?.id ?? "classic"}&date=${t.day}`;
}
