// The telemetry endpoint. POST /e stores a batch of anonymous play events; GET /admin/summary reads them back.
// Stores no IP address, user agent or words: only the validated fields in validate.ts plus a server timestamp.
import { MIGRATIONS, SCHEMA } from "./schema";
import { share } from "./share/route";
import { summary } from "./summary";
import { MAX_BODY, crowdBody, parseBatch, parseCrowdQuery } from "./validate";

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
  ready ??= (async () => {
    await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
    for (const sql of MIGRATIONS)
      await db
        .prepare(sql)
        .run()
        .catch((err: unknown) => {
          if (!String(err).includes("duplicate column")) throw err;
        });
  })().catch((err: unknown) => {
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
    "INSERT INTO events (ts, pid, e, mode, n, live, strokes, par, tb, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  await env.DB.batch(
    batch.rows.map((r) => insert.bind(now, batch.pid, r.e, r.mode, r.n, r.live, r.strokes, r.par, r.tb, r.why)),
  );
  return reply(204);
}

async function summaryResponse(req: Request, env: Env): Promise<Response> {
  const given = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!env.ADMIN_TOKEN || !sameToken(given, env.ADMIN_TOKEN)) return reply(401);
  await ensureSchema(env.DB);
  return json(await summary(env.DB, Number(new URL(req.url).searchParams.get("days"))));
}

/** One finish per device (its best) for a live daily hole: a histogram of strokes. Counts only. */
async function crowd(url: URL, env: Env): Promise<Response> {
  const q = parseCrowdQuery(url.searchParams);
  if (!q) return reply(400);
  await ensureSchema(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT strokes, COUNT(*) AS c FROM (
       SELECT MIN(strokes) AS strokes FROM events
       WHERE e = 'finish' AND live = 1 AND n = ? AND mode = ? AND strokes IS NOT NULL GROUP BY pid
     ) GROUP BY strokes`,
  )
    .bind(q.n, q.mode)
    .all<{ strokes: number; c: number }>();
  return reply(200, JSON.stringify(crowdBody(results)), {
    "content-type": "application/json",
    "cache-control": "public, max-age=120",
  });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;
    try {
      if (pathname.startsWith("/s/") && req.method === "GET") return await share(url, ctx);
      if (pathname === "/e" && req.method === "POST") return await store(req, env);
      if (pathname === "/h" && req.method === "GET") return await crowd(url, env);
      if (pathname === "/admin/summary" && req.method === "GET") return await summaryResponse(req, env);
    } catch {
      return reply(500);
    }
    return reply(404);
  },
} satisfies ExportedHandler<Env>;
