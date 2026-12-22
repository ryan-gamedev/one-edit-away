// GET /s/<code> is a shared round's landing page; GET /s/<code>.png is its link-preview image.
// Everything is derived from the code and the puzzle tables: nothing is stored.
import { BACK9_TABLE } from "../../../src/data/back9";
import { BUNKERS } from "../../../src/data/bunkers";
import { GOAL_LOCKS } from "../../../src/data/bunker-goal-locks";
import { goalStuckIndex } from "./goal-stuck";
import { PUZZLES } from "../../../src/data/puzzles";
import {
  dayOfPuzzle,
  decodeHazards,
  parseShareCode,
  puzzleNumber,
  type DayKey,
  type PuzzleRow,
  type SharedRound,
} from "../../../src/domain";
import { sharePage } from "./page";
import { roundPng } from "./raster";

function rowFor(round: SharedRound): PuzzleRow | null {
  if (round.mode === "back9") {
    const entry = BACK9_TABLE[round.number - 1];
    if (!entry) return null;
    const [start = "", goal = "", parStr = "5", spec = ""] = entry.split(" ");
    const hazards = decodeHazards(spec);
    const b = hazards.find((h) => h.kind === "bunker");
    return { start, goal, par: Number(parStr), ...(b ? { lock: b.index } : {}), hazards };
  }
  // The furthest-ahead time zone is UTC+14. Past that, a link would reveal a puzzle nobody has been dealt yet.
  const latest = new Date(Date.now() + 14 * 36e5).toISOString().slice(0, 10) as DayKey;
  if (round.number > puzzleNumber(latest)) return null;
  const day = dayOfPuzzle(round.number);
  if (round.mode === "bunker") {
    const hit = BUNKERS[day];
    return hit ? { start: hit[0], goal: hit[1], par: hit[2], lock: hit[3] } : null;
  }
  const hit = PUZZLES[day];
  return hit ? { start: hit[0], goal: hit[1], par: hit[2] } : null;
}

// V8 runs the renderer several times slower until it has seen it run, and most previews are drawn by a freshly booted
// Worker. Startup code is timed separately from a request's 10 ms CPU limit, so the warming up happens here.
for (let i = 0; i < 10; i++)
  roundPng(
    { mode: "classic", number: 1, kinds: ["~", "+", "-", "~"], mulligan: false, practice: false },
    { start: "swim", goal: "fits", par: 5 },
    -1,
  );

export async function share(url: URL, ctx: ExecutionContext): Promise<Response> {
  const m = /^\/s\/([^/]+?)(\.png)?$/.exec(url.pathname);
  const code = m?.[1] ?? "",
    round = parseShareCode(code),
    row = round && rowFor(round);
  // A link we can't read (mangled in transit, or older than the tables) still gets the person to the game.
  if (!round || !row) return Response.redirect(url.origin + "/", 302);
  const bunkerGoal = row.hazards?.find((h) => h.kind === "bunker")?.goalIndex;
  const stuck = goalStuckIndex(row, bunkerGoal ?? GOAL_LOCKS[dayOfPuzzle(round.number)]);
  if (!m?.[2])
    return new Response(sharePage(round, row, stuck, { origin: url.origin, code }), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
    });
  const key = new Request(url.origin + url.pathname);
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const res = new Response(roundPng(round, row, stuck), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
  });
  ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}
