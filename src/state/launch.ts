// What the URL and the clock say about this page load. Read once at startup (and again on `hashchange`).
//   #bunker / #classic   mode (the hosted viewer only passes a plain hash); ?mode= works too; otherwise the last mode played
//   #classic&date=2026-12-13   an archive round: a past day, practice only, nothing saved
//   #reset / ?reset      never restore or save, and clear what was saved (validation)
import { dateKey, parseDayKey, puzzleNumber, type DayKey, type Mode } from "../domain";

const params = new URLSearchParams(location.search);

export const hashMode = (): string => location.hash.slice(1).split("&")[0] ?? "";

/** An archive date must be a real calendar day, on or after hole #1, and strictly before today (no spoiling tomorrow's puzzle). Anything else is ignored: the link just opens today. */
function validPast(k: string | null | undefined): DayKey | null {
  const d = parseDayKey(k);
  return d && dateKey(new Date(d + "T00:00:00")) === d && puzzleNumber(d) >= 1 && d < dateKey() ? d : null;
}

/** Archive round from the hash: `#classic&date=2026-12-13`. */
export const hashDate = (): DayKey | null => validPast(location.hash.match(/&date=(\d{4}-\d{2}-\d{2})/)?.[1]);
/** Archive round from the query string: `?date=2026-12-13`. */
export const queryDate: DayKey | null = validPast(params.get("date"));

/** The mode this page load starts in. */
export function startMode(): Mode {
  const asked = hashMode() || params.get("mode"); // an explicit click (hash) beats a ?mode= link
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem("oea:mode");
  } catch {}
  return (asked === "bunker" || asked === "classic" ? asked : remembered) === "bunker" ? "bunker" : "classic";
}

/** The day in view. */
export const key: DayKey = hashDate() ?? queryDate ?? dateKey();
/** Following today's date (not an archive link). */
export const LIVE_DAY = !(hashDate() ?? queryDate);
/** The day the page was loaded: after midnight a live page reloads. */
export const loadedOn: DayKey = dateKey();
/** Never restore or save the in-progress game. `#reset` works where a query string can't be passed (the artifact viewer). */
export const NO_SAVE = params.has("reset") || location.hash === "#reset";

if (NO_SAVE) {
  try {
    for (const m of ["classic", "bunker"]) localStorage.removeItem("oea:game:" + m);
  } catch {}
}
