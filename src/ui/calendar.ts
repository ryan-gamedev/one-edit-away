// The calendar is the archive: a month of days coloured by score (left dot Classic, right dot Bunker), and a strip for the picked day with the buttons that open it.
import {
  EPOCH,
  PUBLIC_MODES,
  dateKey,
  historyStreak,
  monthGrid,
  rulesFor,
  scoreName,
  tierOf,
  type DayKey,
} from "../domain";
import { playedEntries } from "../state/retention";
import { dayStrip } from "./calendar-day";
import { el } from "./dom";
import { pageIn, stripIn } from "./history-motion";

const long = (k: string, o: Intl.DateTimeFormatOptions) =>
  new Date(k + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...o });
/** Days in a row with a hole played in any mode: the same days the grid shows. */
export const currentStreak = (): number => historyStreak(playedEntries(), dateKey()).current;

/** A month you can page through, and the picked day. Redraws itself; the caller just appends it. */
export function calendarSection(close: () => void): HTMLElement {
  const today = dateKey(),
    root = el("section", "calsec");
  let month = today.slice(0, 7),
    sel: DayKey = today;
  const draw = (dir = 0) => {
    const old = root.querySelector<HTMLElement>(".calgrid"),
      log = playedEntries(),
      g = monthGrid(month, today, EPOCH, log);
    const prev = el("button", "calnav", "‹"),
      next = el("button", "calnav", "›");
    for (const b of [prev, next]) b.type = "button";
    prev.setAttribute("aria-label", "Previous month");
    next.setAttribute("aria-label", "Next month");
    prev.disabled = month <= EPOCH.slice(0, 7);
    next.disabled = month >= today.slice(0, 7);
    const shift = (n: number) => {
      const [y = 0, m = 0] = month.split("-").map(Number);
      month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
      sel = month === today.slice(0, 7) ? today : (`${month}-01` as DayKey);
      draw(n);
    };
    prev.addEventListener("click", () => shift(-1));
    next.addEventListener("click", () => shift(1));
    const head = el("div", "calhead");
    const title = el("b", "calmonth", long(`${month}-01`, { month: "long", year: "numeric" }));
    if (EPOCH.slice(0, 7) === today.slice(0, 7))
      head.append(title); // one month only: nothing to page through
    else head.append(prev, title, next);
    const strip = el("div", "");
    const show = () => {
      const c = g.cells.find((x) => x.key === sel) ?? g.cells[0];
      if (c) strip.replaceChildren(dayStrip(c, today, close));
    };
    const grid = el("div", "calgrid");
    const pick = (b: HTMLElement, key: DayKey) => {
      sel = key;
      mark(b);
      show();
      stripIn(strip, b);
    };
    const mark = (b: HTMLElement) => {
      for (const x of grid.querySelectorAll<HTMLElement>(".calday")) {
        const on = x === b;
        x.classList.toggle("sel", on);
        x.setAttribute("aria-pressed", String(on));
        if (!(x as HTMLButtonElement).disabled) x.tabIndex = on ? 0 : -1;
      }
    };
    for (const d of ["S", "M", "T", "W", "T", "F", "S"]) grid.append(el("span", "dow", d));
    for (let i = 0; i < g.lead; i++) grid.append(el("span", "blank"));
    for (const c of g.cells) {
      const off = c.kind === "future" || c.kind === "prelaunch",
        isToday = c.key === today;
      const b = el("button", `calday ${c.kind}${isToday ? " today" : ""}${c.key === sel ? " sel" : ""}`);
      b.type = "button";
      b.disabled = off;
      b.tabIndex = c.key === sel && !off ? 0 : -1; // one tab stop in the grid: the picked day
      b.setAttribute("aria-pressed", String(c.key === sel));
      if (isToday) b.setAttribute("aria-current", "date");
      const results = PUBLIC_MODES.map(rulesFor).flatMap((r) => {
        const x = c.entries.find((e) => e.m === r.code);
        return x ? [`${r.name} ${scoreName(x.s, x.p)}`] : [];
      });
      const hard = c.entries.some((e) => e.h);
      const card = c.entries.length ? (c.entries.some((e) => e.t) ? "mull" : "clean") : "";
      if (hard) b.classList.add("hard"); // a hole on this day was played in hard mode
      if (card) b.classList.add(card); // solid ring = clean card; an amber corner = mulligan used (a red corner = hard mode)
      const state =
        (results.length ? `: ${results.join(", ")}` : c.kind === "missed" ? ": not played" : "") +
        (card === "mull" ? ", mulligan used" : card === "clean" ? ", clean card" : "") +
        (hard ? ", hard mode" : "");
      if (c.entries.length) {
        const marks = el("span", "marks"); // one small dot per mode: Classic left, Bunker right, empty when not played
        for (const r of PUBLIC_MODES.map(rulesFor)) {
          const x = c.entries.find((e) => e.m === r.code),
            dot = el("i", "mk");
          if (x) dot.dataset.tier = tierOf(x.s, x.p);
          marks.append(dot);
        }
        b.append(el("span", "dn", c.day), marks);
      } else b.append(el("span", "dn", c.day));
      const date = long(c.key, { month: "short", day: "numeric" });
      b.setAttribute("aria-label", `${date}${isToday ? ", today" : ""}${state}`);
      if (c.kind === "missed") {
        const dash = el("i", "miss");
        dash.setAttribute("aria-hidden", "true");
        b.append(dash);
      }
      b.addEventListener("click", () => pick(b, c.key));
      grid.append(b);
    }
    grid.addEventListener("keydown", (e) => {
      const days = [...grid.querySelectorAll<HTMLButtonElement>(".calday:not(:disabled)")],
        at = days.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0 || !days.length) return;
      const dayNum = Number(days[at]?.querySelector(".dn")?.textContent ?? 1),
        col = (g.lead + dayNum - 1) % 7; // 0 = Sunday
      const to: Record<string, number> = {
        ArrowLeft: at - 1,
        ArrowRight: at + 1,
        ArrowUp: at - 7,
        ArrowDown: at + 7,
        Home: Math.max(0, at - col),
        End: Math.min(days.length - 1, at + 6 - col),
      };
      if (!(e.key in to)) return;
      e.preventDefault();
      const wrap = e.key.startsWith("Arrow");
      const next = days[wrap ? (((to[e.key] ?? at) % days.length) + days.length) % days.length : (to[e.key] ?? at)];
      if (!next) return;
      next.focus();
      next.click();
    });
    show();
    root.replaceChildren(head, grid, strip);
    if (dir) pageIn(root, dir, old);
  };
  draw();
  return root;
}
