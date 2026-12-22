// What the telemetry endpoint accepts. Pure, so the main test suite can run it. Anything off-spec rejects the whole batch.
// The lists below must match src/domain/events.ts; test/unit/telemetry.test.ts checks they do.

export const EVENTS = ["view", "first_stroke", "finish", "undo", "restart", "replay", "share", "reject"] as const;
export const REASONS = [
  "empty",
  "not_letters",
  "too_short",
  "same_word",
  "not_one_edit",
  "not_in_list",
  "bunker_letter",
  "water_letter",
  "hot_early",
  "hot_missed",
  "cart_path",
  "dogleg_missed",
  "no_putts",
] as const;
export const MODES = ["classic", "bunker", "back9"] as const;
export const MAX_EVENTS = 20;
export const MAX_BODY = 8192;

export interface Row {
  e: string;
  mode: string;
  n: number;
  live: 0 | 1;
  strokes: number | null;
  par: number | null;
  tb: number | null;
  why: string | null;
}
export interface Batch {
  pid: string;
  rows: Row[];
}

const int = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (list: readonly string[], v: unknown): v is string => typeof v === "string" && list.includes(v);

/** The rows to store, or null if the body is not a well-formed batch. Only known fields are kept. */
export function parseBatch(text: string): Batch | null {
  if (text.length > MAX_BODY) return null;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(body) || typeof body.pid !== "string" || !/^[0-9a-f-]{16,40}$/.test(body.pid)) return null;
  const events = body.events;
  if (!Array.isArray(events) || events.length < 1 || events.length > MAX_EVENTS) return null;
  const rows: Row[] = [];
  for (const ev of events as unknown[]) {
    if (
      !isObj(ev) ||
      !has(EVENTS, ev.e) ||
      !has(MODES, ev.mode) ||
      !int(ev.n, 1, 99999) ||
      typeof ev.live !== "boolean"
    )
      return null;
    for (const [k, lo, hi] of [
      ["strokes", 0, 99],
      ["par", 1, 30],
      ["tb", 0, 99],
    ] as const)
      if (ev[k] !== undefined && !int(ev[k], lo, hi)) return null;
    if (ev.e === "reject" ? !has(REASONS, ev.why) : ev.why !== undefined) return null;
    rows.push({
      e: ev.e,
      mode: ev.mode,
      n: ev.n,
      live: ev.live ? 1 : 0,
      strokes: (ev.strokes as number | undefined) ?? null,
      par: (ev.par as number | undefined) ?? null,
      tb: (ev.tb as number | undefined) ?? null,
      why: (ev.why as string | undefined) ?? null,
    });
  }
  return { pid: body.pid, rows };
}

// ---- GET /h: how everyone did on one puzzle (counts of final strokes only) ----
export const CROWD_MODES = ["classic", "bunker"] as const;

/** The puzzle a histogram request asks about, or null if the query is not exactly `n` and `mode` with sane values. */
export function parseCrowdQuery(params: URLSearchParams): { n: number; mode: string } | null {
  const n = Number(params.get("n"));
  const mode = params.get("mode");
  if ([...params.keys()].some((k) => k !== "n" && k !== "mode")) return null;
  if (!/^\d{1,5}$/.test(params.get("n") ?? "") || !int(n, 1, 99999) || !has(CROWD_MODES, mode)) return null;
  return { n, mode };
}

/** The response body for a set of `(strokes, players)` rows. Anything out of range is dropped. */
export function crowdBody(rows: readonly { strokes: number; c: number }[]): {
  total: number;
  counts: Record<string, number>;
} {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const { strokes, c } of rows) {
    if (!int(strokes, 1, 99) || !int(c, 1, 1e9)) continue;
    counts[strokes] = (counts[strokes] ?? 0) + c;
    total += c;
  }
  return { total, counts };
}
