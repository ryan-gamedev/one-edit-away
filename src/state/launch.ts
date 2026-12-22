// What the URL and the clock say about this page load. Read once at startup (and again on `hashchange`).
//   #bunker / #classic   mode (the hosted viewer only passes a plain hash); ?mode= works too; otherwise the last mode played
//   #classic&date=2026-12-13   an archive round: a past day, practice only, nothing saved
//   #reset / ?reset      never restore or save, and clear what was saved (validation)
import {
  BACK9_HOLES,
  PUBLIC_MODES,
  dateKey,
  isMode,
  isPublicMode,
  parseDayKey,
  puzzleNumber,
  type DayKey,
  type Mode,
} from "../domain";

const params = new URLSearchParams(location.search);

const normalizeMode = (raw: string | null | undefined): string => {
  const s = (raw ?? "").toLowerCase();
  return s === "back-9" ? "back9" : s;
};

export const hashMode = (): string => normalizeMode(location.hash.slice(1).split("&")[0]);

/** Hole number (1..18) for Back 9 from hash (`#back9&hole=4`) or query (`?hole=4`). */
export function hashHole(): number | null {
  const raw = location.hash.match(/&hole=(\d+)/)?.[1] ?? params.get("hole");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= BACK9_HOLES ? n : null;
}

/** An archive date must be a real calendar day, on or after hole #1, and strictly before today (no spoiling tomorrow's puzzle). Anything else is ignored: the link just opens today. */
function validPast(k: string | null | undefined): DayKey | null {
  const d = parseDayKey(k);
  return d && dateKey(new Date(d + "T00:00:00")) === d && puzzleNumber(d) >= 1 && d < dateKey() ? d : null;
}

/** Archive round from the hash: `#classic&date=2026-12-13`. */
export const hashDate = (): DayKey | null => validPast(location.hash.match(/&date=(\d{4}-\d{2}-\d{2})/)?.[1]);
/** Archive round from the query string: `?date=2026-12-13`. */
export const queryDate: DayKey | null = validPast(params.get("date"));

/** The mode this page load starts in. Secret modes (`back9`) only open via explicit URL hash/query, never via `oea:mode`. */
export function startMode(): Mode {
  const asked = hashMode() || normalizeMode(params.get("mode")); // an explicit click (hash) beats a ?mode= link
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem("oea:mode");
  } catch {}
  return isMode(asked) ? asked : isPublicMode(remembered) ? remembered : "classic";
}

/** Starting hole number (1..18) when booting in Back 9 mode. */
export function startHole(): number {
  const asked = hashHole();
  if (asked !== null) return asked;
  try {
    const cur = Number(localStorage.getItem("oea:back9:cur"));
    if (Number.isInteger(cur) && cur >= 1 && cur <= BACK9_HOLES) return cur;
    for (let i = 1; i <= BACK9_HOLES; i++) {
      const raw = localStorage.getItem("oea:back9:hole:" + i);
      if (!raw) return i;
      const parsed = JSON.parse(raw) as { done?: boolean } | null;
      if (!parsed?.done) return i;
    }
  } catch {}
  return 1;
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
    for (const m of PUBLIC_MODES) localStorage.removeItem("oea:game:" + m);
    localStorage.removeItem("oea:back9:cur");
    for (let i = 1; i <= BACK9_HOLES; i++) localStorage.removeItem("oea:back9:hole:" + i);
  } catch {}
}
