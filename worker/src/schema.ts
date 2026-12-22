// The events table. The Worker creates it on first use, so a fresh database needs no manual setup.
// One row per event. No IP, user agent, words or paths: see docs/BACKEND.md.
export const SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS events (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    ts      INTEGER NOT NULL,  -- ms since epoch, set by the server
    pid     TEXT    NOT NULL,  -- random per-device id
    e       TEXT    NOT NULL,  -- view | first_stroke | finish | undo | restart | replay | share | reject
    mode    TEXT    NOT NULL,  -- classic | bunker
    n       INTEGER NOT NULL,  -- puzzle (hole) number
    live    INTEGER NOT NULL,  -- 1 = today's daily, 0 = archive day
    strokes INTEGER,           -- finish only
    par     INTEGER,           -- finish only
    tb      INTEGER,           -- finish only: mulligans used
    why     TEXT               -- reject only: reason code
  )`,
  "CREATE INDEX IF NOT EXISTS events_ts  ON events (ts)",
  "CREATE INDEX IF NOT EXISTS events_pid ON events (pid, ts)",
];

/** Columns added after the table first shipped. Run one by one: each fails harmlessly once the column exists. */
export const MIGRATIONS: readonly string[] = ["ALTER TABLE events ADD COLUMN why TEXT"];
