import { nth } from "./util";
import { puzzleNumber } from "./calendar";
import type { WordGraph } from "./graph";
import { hashString, mulberry32 } from "./rng";
import { PAR_SLACK } from "./scoring";
import { VARIETY_PICKS, pickVariety, profileOf, stem } from "./scheduling";
import { bestPath, countRoutes, hasLengthChange, knownDegree, knownRank, lockedSearch } from "./search";
import type { DayKey, Puzzle, ScheduleContext, Word } from "./types";

/** Start and goal each need at least MIN_ENDS known-word edges, so the first move and the last move always have a choice. (Edges are symmetric: goal "incoming" = start "outgoing".) */
export const MIN_ENDS = 2,
  MAX_USES = 3,
  MAX_HARD_ROUTES = 2;
const goodEnd = (known: WordGraph, w: Word) => knownDegree(known, w) >= MIN_ENDS;

/** The word graphs a puzzle is built from. `known` (everyday words) turns on the quality rules; without it only the basics apply. */
export interface WordLists {
  friendly: WordGraph;
  common: Word[];
  full: WordGraph;
  known?: WordGraph | null;
}

/** What the daily builder remembers across days. All optional: the browser builds a puzzle with none of it. */
export interface Scheduling {
  /** How often each word has been a start/goal so far (no word dominates the calendar). */
  uses?: Map<Word, number> | null;
  /** Recent history: which words are blocked and what the last days looked like. */
  ctx?: ScheduleContext | null;
  /** Bunker only: start+goal pairs already used, in either order. */
  taken?: Set<string>;
}

/**
 * Deterministic daily puzzle: same date => same puzzle for everyone.
 * Start/goal are common words. The reference solution is routed through
 * everyday words (`friendly` graph); `par` is the true minimum over the full
 * dictionary (4-6 edits); `par` is that minimum + PAR_SLACK, so the optimal route scores a birdie.
 */
export function dailyPuzzle(key: DayKey, words: WordLists, scheduling: Scheduling = {}): Puzzle {
  const { friendly, common, full, known = null } = words;
  const { uses = null, ctx = null } = scheduling;
  const rng = mulberry32(hashString("one-edit-away:" + key)),
    found: Puzzle[] = [],
    fresh = (w: Word) => !ctx || !ctx.blocked.has(stem(w));
  // with a ctx, gather a few valid puzzles and keep the freshest
  for (let attempt = 0; attempt < 500 && found.length < (ctx ? VARIETY_PICKS : 1); attempt++) {
    const start = nth(common, Math.floor(rng() * common.length));
    if (!fresh(start)) continue; // no start/goal repeats within REPEAT_GAP days
    if (known && !goodEnd(known, start)) continue; // the first move needs a real choice
    if (uses && (uses.get(start) ?? 0) >= MAX_USES) continue; // builders pass a use-count so no word dominates the calendar
    const info = friendly.bfs(start);
    const cands = common.filter((w) => {
      const e = info.get(w);
      return (
        e &&
        e.d >= 4 &&
        e.d <= 6 &&
        fresh(w) &&
        stem(w) !== stem(start) &&
        (!known || goodEnd(known, w)) &&
        (!uses || (uses.get(w) ?? 0) < MAX_USES)
      );
    });
    if (!cands.length) continue;
    const goal = nth(cands, Math.floor(rng() * cands.length));
    const best = full.bfs(start).get(goal)?.d;
    if (!best || best < 4) continue;
    if (known && known.bfs(start).get(goal)?.d !== best) continue; // the shortest route must be walkable with words players recognise
    if (known && ((/s$/.test(start) && /s$/.test(goal)) || !hasLengthChange(known, start, goal, best))) continue; // variety: not two plurals, and a route that adds or removes a letter somewhere
    if (known && best >= 6 && countRoutes(known, start, goal) <= MAX_HARD_ROUTES) continue; // no par-7 with a near-unique route
    const p: Puzzle = {
      key,
      number: puzzleNumber(key),
      start,
      goal,
      par: best + PAR_SLACK,
      solution: friendly.shortestPath(start, goal),
    };
    if (ctx)
      p.profile = profileOf(
        { day: p.number, mode: "classic", start, goal, par: p.par },
        (known && bestPath(full, start, goal, { rank: knownRank(known) })?.path) || p.solution,
      );
    found.push(p);
  }
  if (!found.length) throw new Error("no puzzle found for " + key);
  return pickVariety(found, ctx, rng);
}

/**
 * Deterministic daily Bunker puzzle. Same shape as dailyPuzzle plus `lock` (index of the stuck tile in `start`).
 * The locked route is 3-5 edits over everyday words and verified over the full dictionary; `par` is that + PAR_SLACK.
 * Early attempts insist the bunker actually changes the route (locked distance > unlocked distance).
 */
export function dailyBunker(key: DayKey, words: WordLists, scheduling: Scheduling = {}): Puzzle {
  const { friendly, common, full, known = null } = words;
  const { uses = null, ctx = null, taken = new Set<string>() } = scheduling;
  const rng = mulberry32(hashString("one-edit-away:bunker:" + key)),
    found: Puzzle[] = [],
    fresh = (w: Word) => !ctx || !ctx.blocked.has(stem(w));
  for (let attempt = 0; attempt < 400 && found.length < (ctx ? VARIETY_PICKS : 1); attempt++) {
    const start = nth(common, Math.floor(rng() * common.length));
    if (!fresh(start)) continue;
    const lock = Math.floor(rng() * start.length);
    if (known && (lock === 0 || lock === start.length - 1)) continue; // the stuck tile starts inside the word, so it has room to slide both ways
    if (known && !goodEnd(known, start)) continue; // the first move needs a real choice
    if (uses && (uses.get(start) ?? 0) >= MAX_USES) continue;
    const near = lockedSearch(friendly, start, lock, { maxD: 5 }),
      free = friendly.bfs(start),
      pick = attempt < 60;
    const cands = common.filter((w) => {
      const d = near.get(w);
      return (
        d !== undefined &&
        d >= 3 &&
        d <= 5 &&
        !taken.has(start + w) &&
        !taken.has(w + start) &&
        (!pick || (free.get(w)?.d ?? Infinity) < d) &&
        fresh(w) &&
        stem(w) !== stem(start) &&
        (!known || goodEnd(known, w)) &&
        (!uses || (uses.get(w) ?? 0) < MAX_USES)
      ); // cheap on the everyday graph
    });
    if (!cands.length) continue;
    const goal = nth(cands, Math.floor(rng() * cands.length));
    const best = lockedSearch(full, start, lock, { goal })?.d;
    if (!best || best < 3 || best > 5) continue;
    if (known && lockedSearch(known, start, lock, { goal })?.d !== best) continue; // as in Classic: a known-words route of minimum length must exist
    let route: Word[] | null = null;
    if (known) {
      // variety, as in Classic, plus: the tile ends inside the goal too
      const kb = bestPath(full, start, goal, { rank: knownRank(known), lock }); // the very route the scorecard will show (same graph, same ranking as the app)
      if (!kb) continue;
      const edge = kb.locks.at(-1) === 0 || kb.locks.at(-1) === goal.length - 1;
      const repeats = new Set(kb.path).size !== kb.path.length; // a route that revisits a word (meet>met>meet) reads like a glitch
      route = kb.path;
      if (
        edge ||
        repeats ||
        (/s$/.test(start) && /s$/.test(goal)) ||
        !kb.path.some((w, i) => i && w.length !== nth(kb.path, i - 1).length)
      )
        continue;
    }
    if (pick && (full.bfs(start).get(goal)?.d ?? 0) >= best) continue; // confirm over the full dictionary
    const p: Puzzle = { key, number: puzzleNumber(key), start, goal, lock, par: best + PAR_SLACK, bunker: true };
    if (ctx) p.profile = profileOf({ day: p.number, mode: "bunker", start, goal, par: p.par, lock }, route);
    found.push(p);
  }
  if (!found.length) throw new Error("no bunker puzzle found for " + key);
  return pickVariety(found, ctx, rng);
}
