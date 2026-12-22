// What the dashboard reads: everything is aggregated here, in SQL, from the events table. Days are UTC.
const DAY = 86_400_000;
const D = "date(ts/1000,'unixepoch')";

export interface Summary {
  days: number;
  today: string;
  totals: { players: number; started: number; finished: number; shared: number; avg_vs_par: number | null };
  daily: { day: string; players: number; started: number; finished: number; shared: number }[];
  puzzles: {
    n: number;
    mode: string;
    started: number;
    finished: number;
    avg_vs_par: number | null;
    birdies: number;
    mulligans: number;
  }[];
  retention: { cohort: string; players: number; day1: number; day7: number }[];
  features: { mode: string; e: string; count: number }[];
  rejects: { mode: string; why: string; count: number; players: number }[];
}

/** Clamp the requested window to 1..90 days (30 when missing or not a number). */
export const windowDays = (raw: number): number =>
  Number.isFinite(raw) && raw >= 1 ? Math.min(90, Math.floor(raw)) : 30;

export async function summary(db: D1Database, rawDays: number): Promise<Summary> {
  const days = windowDays(rawDays);
  const since = Date.now() - days * DAY;
  const rows = async <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
    (
      await db
        .prepare(sql)
        .bind(...args)
        .all<T>()
    ).results;
  const funnel = `COUNT(DISTINCT pid) AS players,
    COUNT(DISTINCT CASE WHEN e='first_stroke' THEN pid END) AS started,
    COUNT(DISTINCT CASE WHEN e='finish' THEN pid END) AS finished,
    COUNT(DISTINCT CASE WHEN e='share' THEN pid END) AS shared`;

  const [totals] = await rows<Summary["totals"]>(
    `SELECT ${funnel}, ROUND(AVG(CASE WHEN e='finish' THEN strokes - par END), 2) AS avg_vs_par
     FROM events WHERE live = 1 AND ts >= ?`,
    since,
  );
  return {
    days,
    today: new Date().toISOString().slice(0, 10),
    totals: totals ?? { players: 0, started: 0, finished: 0, shared: 0, avg_vs_par: null },
    daily: await rows(
      `SELECT ${D} AS day, ${funnel} FROM events WHERE live = 1 AND ts >= ? GROUP BY day ORDER BY day`,
      since,
    ),
    puzzles: await rows(
      `SELECT n, mode,
              COUNT(DISTINCT CASE WHEN e='first_stroke' THEN pid END) AS started,
              COUNT(DISTINCT CASE WHEN e='finish' THEN pid END) AS finished,
              ROUND(AVG(CASE WHEN e='finish' THEN strokes - par END), 2) AS avg_vs_par,
              COUNT(CASE WHEN e='finish' AND strokes < par THEN 1 END) AS birdies,
              COUNT(CASE WHEN e='finish' AND tb > 0 THEN 1 END) AS mulligans
       FROM events WHERE live = 1 AND ts >= ? GROUP BY n, mode ORDER BY n DESC, mode`,
      since,
    ),
    retention: await rows(
      `WITH first AS (SELECT pid, MIN(${D}) AS d0 FROM events GROUP BY pid),
            seen AS (SELECT DISTINCT pid, ${D} AS d FROM events)
       SELECT f.d0 AS cohort, COUNT(*) AS players,
              SUM(EXISTS (SELECT 1 FROM seen s WHERE s.pid = f.pid AND s.d = date(f.d0, '+1 day'))) AS day1,
              SUM(EXISTS (SELECT 1 FROM seen s WHERE s.pid = f.pid AND s.d = date(f.d0, '+7 day'))) AS day7
       FROM first f WHERE f.d0 >= date(?, 'unixepoch') GROUP BY f.d0 ORDER BY f.d0 DESC`,
      Math.floor(since / 1000),
    ),
    rejects: await rows(
      `SELECT mode, why, COUNT(*) AS count, COUNT(DISTINCT pid) AS players
       FROM events WHERE e = 'reject' AND live = 1 AND ts >= ? GROUP BY mode, why ORDER BY count DESC`,
      since,
    ),
    features: await rows(
      `SELECT mode, e, COUNT(*) AS count FROM events WHERE live = 1 AND ts >= ? GROUP BY mode, e ORDER BY mode, count DESC`,
      since,
    ),
  };
}
