// How everyone did: the per-puzzle stroke histogram the Worker serves, and the maths on it. Counts only.

/** Fewer plays than this and the panel stays hidden (a handful of players is not a crowd). */
export const MIN_SAMPLE = 50;

export interface Crowd {
  total: number;
  /** Players by final stroke count. */
  counts: Record<number, number>;
}

/** The server's answer as a Crowd, or null if it is not well-formed. */
export function parseCrowd(data: unknown): Crowd | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const raw = (data as { counts?: unknown }).counts;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const counts: Record<number, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(raw)) {
    const strokes = Number(k);
    if (!Number.isInteger(strokes) || strokes < 1 || strokes > 99) return null;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 1e9) return null;
    counts[strokes] = v;
    total += v;
  }
  return { total, counts };
}

/** Percent of players you beat (finished in more strokes than `mine`), and the percent who finished with exactly your score. */
export function beatShare(crowd: Crowd, mine: number): { beat: number; same: number } {
  if (crowd.total <= 0) return { beat: 0, same: 0 };
  let worse = 0;
  for (const [k, v] of Object.entries(crowd.counts)) if (Number(k) > mine) worse += v;
  return {
    beat: Math.round((100 * worse) / crowd.total),
    same: Math.round((100 * (crowd.counts[mine] ?? 0)) / crowd.total),
  };
}

/** The histogram endpoint beside the events one (`/e` becomes `/h`), or null when no server is configured. */
export function crowdUrl(events: string, mode: string, n: number): string | null {
  return /\/e$/.test(events) ? `${events.replace(/\/e$/, "/h")}?n=${n}&mode=${mode}` : null;
}
