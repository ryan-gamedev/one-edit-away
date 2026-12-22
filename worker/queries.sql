-- Handy reads. Run with: npx wrangler d1 execute word-golf --remote --command "<sql>"  (or paste a block).
-- Days are UTC; ts is in milliseconds.

-- Daily players and the funnel: opened -> struck a ball -> finished -> shared
SELECT date(ts/1000,'unixepoch') AS day,
       COUNT(DISTINCT pid)                                    AS players,
       COUNT(DISTINCT CASE WHEN e='first_stroke' THEN pid END) AS started,
       COUNT(DISTINCT CASE WHEN e='finish'       THEN pid END) AS finished,
       COUNT(DISTINCT CASE WHEN e='share'        THEN pid END) AS shared
FROM events WHERE live=1 GROUP BY day ORDER BY day DESC LIMIT 30;

-- How hard is each puzzle? Average strokes against par, and the share of players who finish it.
SELECT n, mode,
       COUNT(CASE WHEN e='finish' THEN 1 END)                          AS finishes,
       ROUND(AVG(CASE WHEN e='finish' THEN strokes - par END), 2)      AS avg_vs_par,
       ROUND(100.0 * COUNT(DISTINCT CASE WHEN e='finish' THEN pid END)
                   / COUNT(DISTINCT CASE WHEN e='first_stroke' THEN pid END)) AS finish_pct
FROM events WHERE live=1 GROUP BY n, mode ORDER BY n DESC LIMIT 30;

-- Retention: of players first seen on a day, how many came back 1 and 7 days later
WITH first AS (SELECT pid, MIN(date(ts/1000,'unixepoch')) AS d0 FROM events GROUP BY pid),
     seen  AS (SELECT DISTINCT pid, date(ts/1000,'unixepoch') AS d FROM events)
SELECT f.d0 AS cohort_day, COUNT(*) AS new_players,
       SUM(EXISTS (SELECT 1 FROM seen s WHERE s.pid=f.pid AND s.d=date(f.d0,'+1 day'))) AS back_day1,
       SUM(EXISTS (SELECT 1 FROM seen s WHERE s.pid=f.pid AND s.d=date(f.d0,'+7 day'))) AS back_day7
FROM first f GROUP BY f.d0 ORDER BY f.d0 DESC LIMIT 30;

-- Do undo and restart get used, and does Bunker get played?
SELECT mode, e, COUNT(*) AS n FROM events WHERE live=1 GROUP BY mode, e ORDER BY mode, n DESC;

-- Housekeeping: drop events older than a year
-- DELETE FROM events WHERE ts < (strftime('%s','now') - 365*86400) * 1000;

-- Why submitted words get refused
SELECT mode, why, COUNT(*) AS times, COUNT(DISTINCT pid) AS players
FROM events WHERE e='reject' AND live=1 GROUP BY mode, why ORDER BY times DESC;
