// The telemetry endpoint. POST /e stores a batch of anonymous play events; GET /admin/summary reads them back.
// Stores no IP address, user agent or words: only the validated fields in validate.ts plus a server timestamp.
import { SCHEMA } from "./schema";
import { MAX_BODY, parseBatch } from "./validate";

export interface Env {
  DB: D1Database;
  /** The site's origin; when set, browsers posting from anywhere else are refused. Not a security boundary: it cuts casual noise. */
  ALLOWED_ORIGIN?: string;
  /** A secret (dashboard: Settings → Variables and Secrets, or `wrangler secret put ADMIN_TOKEN`). Without it the admin routes are off. */
  ADMIN_TOKEN?: string;
}

const reply = (status: number, body: BodyInit | null = null, headers: HeadersInit = {}): Response =>
  new Response(body, { status, headers });

const json = (data: unknown): Response =>
  reply(200, JSON.stringify(data), { "content-type": "application/json", "cache-control": "no-store" });

/** Compare without leaking where the strings differ. */
function sameToken(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Create the table once per Worker instance (IF NOT EXISTS makes repeats harmless). */
let ready: Promise<unknown> | null = null;
function ensureSchema(db: D1Database): Promise<unknown> {
  ready ??= db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((err: unknown) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function store(req: Request, env: Env): Promise<Response> {
  const origin = req.headers.get("origin");
  if (env.ALLOWED_ORIGIN && origin && origin !== env.ALLOWED_ORIGIN) return reply(403);
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return reply(413);
  const batch = parseBatch(await req.text());
  if (!batch) return reply(400);
  await ensureSchema(env.DB);
  const now = Date.now();
  const insert = env.DB.prepare(
    "INSERT INTO events (ts, pid, e, mode, n, live, strokes, par, tb) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  await env.DB.batch(
    batch.rows.map((r) => insert.bind(now, batch.pid, r.e, r.mode, r.n, r.live, r.strokes, r.par, r.tb)),
  );
  return reply(204);
}

async function summary(req: Request, env: Env): Promise<Response> {
  const given = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!env.ADMIN_TOKEN || !sameToken(given, env.ADMIN_TOKEN)) return reply(401);
  await ensureSchema(env.DB);
  const days = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30));
  const since = Date.now() - days * 86_400_000;
  const daily = await env.DB.prepare(
    `SELECT date(ts/1000,'unixepoch') AS day,
            COUNT(DISTINCT pid) AS players,
            COUNT(DISTINCT CASE WHEN e='first_stroke' THEN pid END) AS started,
            COUNT(DISTINCT CASE WHEN e='finish' THEN pid END) AS finished,
            COUNT(DISTINCT CASE WHEN e='share' THEN pid END) AS shared,
            ROUND(AVG(CASE WHEN e='finish' THEN strokes - par END), 2) AS avg_vs_par
     FROM events WHERE live = 1 AND ts >= ? GROUP BY day ORDER BY day DESC`,
  )
    .bind(since)
    .all();
  return json({ days, daily: daily.results });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === "/e" && req.method === "POST") return await store(req, env);
      if (pathname === "/admin/summary" && req.method === "GET") return await summary(req, env);
    } catch {
      return reply(500);
    }
    return reply(404);
  },
} satisfies ExportedHandler<Env>;
