// Pure game logic: no DOM access, so it runs in the browser and in Node tests.

/** True if a and b differ by exactly one insert, delete, or substitution. */
export function isOneEdit(a, b) {
  if (a === b) return false;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = la < lb ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
}

/** Graph of valid words; neighbors are found via "wildcard" buckets. */
export class WordGraph {
  constructor(words) {
    this.words = new Set(words);
    this.buckets = new Map();
    for (const w of this.words) for (const k of this.keys(w)) {
      let b = this.buckets.get(k);
      if (!b) this.buckets.set(k, (b = []));
      b.push(w);
    }
  }
  // Same-length words share a "*" key; a word and its one-letter-shorter
  // relative share a "#" key (the shorter word with a gap, the longer without a letter).
  keys(w) {
    const ks = [];
    for (let i = 0; i < w.length; i++) {
      ks.push(w.slice(0, i) + "*" + w.slice(i + 1));
      ks.push("#" + w.slice(0, i) + w.slice(i + 1));
    }
    return ks;
  }
  has(w) { return this.words.has(w); }
  neighbors(w) {
    const out = new Set();
    for (let i = 0; i < w.length; i++) {
      for (const x of this.buckets.get(w.slice(0, i) + "*" + w.slice(i + 1)) ?? []) out.add(x); // substitute
      const d = w.slice(0, i) + w.slice(i + 1);
      if (this.words.has(d)) out.add(d); // delete
    }
    for (const x of this.buckets.get("#" + w) ?? []) out.add(x); // insert
    out.delete(w);
    return [...out].filter(x => isOneEdit(w, x));
  }
  /** BFS from `start`: Map word -> {d, prev}. */
  bfs(start) {
    const info = new Map([[start, { d: 0, prev: null }]]);
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const w = q[h], d = info.get(w).d;
      for (const n of this.neighbors(w)) if (!info.has(n)) { info.set(n, { d: d + 1, prev: w }); q.push(n); }
    }
    return info;
  }
  /** Shortest path start..goal inclusive, or null. */
  shortestPath(start, goal) {
    const info = this.bfs(start);
    if (!info.has(goal)) return null;
    const path = [];
    for (let w = goal; w; w = info.get(w).prev) path.push(w);
    return path.reverse();
  }
}

export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Par is one stroke over the true minimum, so finding the shortest route beats par (a birdie). */
export const MINLEN = 3; // dictionary words are 3–6 letters
export const PAR_SLACK = 1;

export const EPOCH = "2026-12-12"; // puzzle #1
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function puzzleNumber(key) {
  const t = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(key) - t(EPOCH)) / 864e5) + 1;
}

/** True if some shortest start→goal route in `g` (length `d`) contains an add or remove, not only letter swaps. */
export function hasLengthChange(g, start, goal, d) {
  const a = g.bfs(start), b = g.bfs(goal);
  for (const [w, x] of a) {
    const y = b.get(w); if (!y || x.d + y.d !== d) continue;
    for (const n of g.neighbors(w)) if (n.length !== w.length && a.get(n)?.d === x.d + 1 && b.get(n)?.d === y.d - 1) return true;
  }
  return false;
}

/** Everyday-word neighbours of `w` in the known graph (0 if `w` isn't a known word). Memoised per graph. */
const degCache = new WeakMap();
export function knownDegree(known, w) {
  let m = degCache.get(known); if (!m) degCache.set(known, (m = new Map()));
  let d = m.get(w); if (d === undefined) m.set(w, (d = known.has(w) ? known.neighbors(w).length : 0));
  return d;
}
/** Start and goal each need at least MIN_ENDS known-word edges, so the first move and the last move always have a choice. (Edges are symmetric: goal "incoming" = start "outgoing".) */
export const MIN_ENDS = 2, MAX_USES = 3, MAX_HARD_ROUTES = 2;
const rankCache = new WeakMap();
/** Word -> frequency rank (the KNOWN list order), as the app's scorecard uses it. */
export function knownRank(known) { let r = rankCache.get(known); if (!r) rankCache.set(known, (r = new Map([...known.words].map((w, i) => [w, i])))); return r; }
const goodEnd = (known, w) => knownDegree(known, w) >= MIN_ENDS;

/** Number of distinct shortest start→goal routes in `g` (0 if unreachable). */
export function countRoutes(g, start, goal) {
  const a = g.bfs(start), b = g.bfs(goal), D = a.get(goal)?.d;
  if (D === undefined) return 0;
  const on = [...a].filter(([w, x]) => b.get(w) && x.d + b.get(w).d === D).map(([w]) => w).sort((p, q) => a.get(p).d - a.get(q).d);
  const onS = new Set(on), n = new Map([[start, 1]]);
  for (const w of on) { if (w === start) continue; let c = 0; for (const p of g.neighbors(w)) if (onS.has(p) && a.get(p).d === a.get(w).d - 1) c += n.get(p) ?? 0; n.set(w, c); }
  return n.get(goal) ?? 0;
}

// ---- Variety + no-repeat scheduling ----
/** A start/goal word may not come back within REPEAT_GAP days (either mode; "seed"/"seeds" count as one word). */
export const REPEAT_GAP = 30, VARIETY_PICKS = 4;
export const stem = w => w.replace(/s$/, "");
/** Count a route's edits: {s: swaps, a: adds, r: removes}. */
export function kindsOf(path) {
  const k = { s: 0, a: 0, r: 0 };
  for (let i = 1; i < (path?.length ?? 0); i++) { const a = path[i - 1].length, b = path[i].length; k[a === b ? "s" : a < b ? "a" : "r"]++; }
  return k;
}
/** What the scheduler remembers about a built puzzle (`day` = puzzle number). */
export const profileOf = (day, mode, start, goal, par, path, lock = -1) => ({ day, mode, start, goal, par, lock, kinds: kindsOf(path) });
/**
 * Scheduling context for the puzzle on `day`, from the history built so far (profiles from profileOf, any order):
 * `blocked` = stems of every start/goal used in the last REPEAT_GAP days (both modes), `recent` = profiles, newest first.
 */
export function contextFor(hist, day) {
  const recent = hist.filter(h => h.day < day).sort((a, b) => b.day - a.day), blocked = new Set();
  for (const h of recent) if (day - h.day <= REPEAT_GAP) { blocked.add(stem(h.start)); blocked.add(stem(h.goal)); }
  return { blocked, recent };
}
const dominant = k => (k.s >= k.a && k.s >= k.r ? "s" : k.a >= k.r ? "a" : "r");
/** How much variety candidate `c` adds against the recent days (higher = fresher). */
export function varietyScore(c, recent) {
  const same = recent.filter(r => r.mode === c.mode), last = same[0];
  let s = 0;
  if (last && last.par === c.par) s -= 3;                                                       // not the same length of route two days running
  s -= same.slice(0, 7).filter(r => r.par === c.par).length;                                   // ...and spread the pars over the week
  s -= same.slice(0, 5).filter(r => r.start.length === c.start.length && r.goal.length === c.goal.length).length;
  const letters = recent.slice(0, 8).flatMap(r => [r.start[0], r.goal[0]]);                    // fresh first letters (last ~4 days, both modes)
  for (const w of [c.start, c.goal]) s -= letters.filter(l => l === w[0]).length * 0.75;
  const ends = recent.slice(0, 4).flatMap(r => [r.start.at(-1), r.goal.at(-1)]);
  for (const w of [c.start, c.goal]) s -= ends.filter(l => l === w.at(-1)).length * 0.5;
  s += ["s", "a", "r"].filter(t => c.kinds[t] > 0).length;                                       // a route with swaps AND adds AND removes is more interesting
  if (last && dominant(last.kinds) !== dominant(c.kinds)) s += 1;                                 // change the flavour of the route from yesterday
  if (c.start.length !== c.goal.length) s += 1;                                                  // the word grows or shrinks along the way
  if (c.mode === "bunker" && last && last.lock === c.lock) s -= 1;                               // move the stuck tile around
  return s;
}
/** Of the valid candidates (each carries `profile`), the freshest; ties and near-ties are broken by the seeded rng so it stays deterministic. */
function pickVariety(found, ctx, rng) {
  if (!ctx || found.length === 1) return found[0];
  let best = null, top = -Infinity;
  for (const f of found) { const v = varietyScore(f.profile, ctx.recent) + rng() * 0.9; if (v > top) { top = v; best = f; } }
  return best;
}

/**
 * Deterministic daily puzzle: same date => same puzzle for everyone.
 * Start/goal are common words. The reference solution is routed through
 * everyday words (`friendly` graph); `par` is the true minimum over the full
 * dictionary (4-6 edits); `par` is that minimum + PAR_SLACK, so the optimal route scores a birdie.
 */
export function dailyPuzzle(key, friendly, common, full, known = null, uses = null, ctx = null) {
  const rng = mulberry32(hashString("one-edit-away:" + key)), found = [], fresh = w => !ctx || !ctx.blocked.has(stem(w));
  for (let attempt = 0; attempt < 500 && found.length < (ctx ? VARIETY_PICKS : 1); attempt++) {   // with a ctx, gather a few valid puzzles and keep the freshest
    const start = common[Math.floor(rng() * common.length)];
    if (!fresh(start)) continue;                                       // no start/goal repeats within REPEAT_GAP days
    if (known && !goodEnd(known, start)) continue;                    // the first move needs a real choice
    if (uses && (uses.get(start) ?? 0) >= MAX_USES) continue;         // builders pass a use-count so no word dominates the calendar
    const info = friendly.bfs(start);
    const cands = common.filter(w => { const e = info.get(w); return e && e.d >= 4 && e.d <= 6 && fresh(w) && stem(w) !== stem(start) && (!known || goodEnd(known, w)) && (!uses || (uses.get(w) ?? 0) < MAX_USES); });
    if (!cands.length) continue;
    const goal = cands[Math.floor(rng() * cands.length)];
    const best = full.bfs(start).get(goal)?.d;
    if (!best || best < 4) continue;
    if (known && known.bfs(start).get(goal)?.d !== best) continue;   // the shortest route must be walkable with words players recognise
    if (known && (/s$/.test(start) && /s$/.test(goal) || !hasLengthChange(known, start, goal, best))) continue;   // variety: not two plurals, and a route that adds or removes a letter somewhere
    if (known && best >= 6 && countRoutes(known, start, goal) <= MAX_HARD_ROUTES) continue;   // no par-7 with a near-unique route
    const p = { key, number: puzzleNumber(key), start, goal, par: best + PAR_SLACK, solution: friendly.shortestPath(start, goal) };
    if (ctx) p.profile = profileOf(p.number, "classic", start, goal, p.par, (known && bestPath(full, start, goal, knownRank(known))?.path) || p.solution);
    found.push(p);
  }
  if (!found.length) throw new Error("no puzzle found for " + key);
  return pickVariety(found, ctx, rng);
}

// ---- Bunker mode: one tile is stuck. It can't be swapped or removed, but letters can be added on either side, so it slides along the word. ----

/** Where the locked tile can sit after moving cur -> next without touching the tile at index L (usually one index; two when an equal letter is inserted beside it). */
export function lockStep(cur, L, next) {
  const out = new Set(), n = cur.length;
  if (next.length === n) {
    let e = 0; while (e < n && cur[e] === next[e]) e++;
    if (e < n && e !== L && cur.slice(e + 1) === next.slice(e + 1)) out.add(L);                                   // swap
  } else if (next.length === n + 1) {
    for (let p = 0; p <= n; p++) if (cur.slice(0, p) + next[p] + cur.slice(p) === next) out.add(p <= L ? L + 1 : L); // add
  } else if (next.length === n - 1) {
    for (let q = 0; q < n; q++) if (q !== L && cur.slice(0, q) + cur.slice(q + 1) === next) out.add(q < L ? L - 1 : L); // remove
  }
  return [...out];
}

/**
 * checkMove, plus: some edit from cur to next must leave the stuck tile alone. `Ls` = every index the tile could be at in `cur`
 * (usually one; two after an equal letter is added beside it). On success also returns `locks`: where it could be in `next`.
 */
export function checkBunkerMove(cur, Ls, next, graph) {
  const r = checkMove(cur, next, graph);
  if (!r.ok) return r;
  const locks = [...new Set(Ls.flatMap(L => lockStep(cur, L, r.word)))];
  if (!locks.length) {
    return { ok: false, lock: true, lockAt: Ls, reason: "Cannot edit bunker letter" };
  }
  return { ...r, locks };
}

/**
 * BFS over (word, lock index) states. With `goal`, returns {d, path} for the shortest locked route (or null); without it,
 * returns Map word -> shortest locked distance (searching no deeper than maxD).
 */
export function lockedSearch(graph, start, L, { goal = null, maxD = 99 } = {}) {
  const sk = (w, l) => w + "|" + l, root = { w: start, l: L, d: 0, prev: null };
  const seen = new Set([sk(start, L)]), q = [root], dist = new Map([[start, 0]]);
  for (let h = 0; h < q.length; h++) {
    const s = q[h]; if (s.d >= maxD) continue;
    for (const n of graph.neighbors(s.w)) for (const l of lockStep(s.w, s.l, n)) {
      const k = sk(n, l); if (seen.has(k)) continue; seen.add(k);
      const o = { w: n, l, d: s.d + 1, prev: s }; q.push(o);
      if (!dist.has(n)) dist.set(n, o.d);
      if (n === goal) { const path = []; for (let x = o; x; x = x.prev) path.push(x.w); return { d: o.d, path: path.reverse() }; }
    }
  }
  return goal ? null : dist;
}

/**
 * Deterministic daily Bunker puzzle. Same shape as dailyPuzzle plus `lock` (index of the stuck tile in `start`).
 * The locked route is 3-5 edits over everyday words and verified over the full dictionary; `par` is that + PAR_SLACK.
 * Early attempts insist the bunker actually changes the route (locked distance > unlocked distance).
 */
export function dailyBunker(key, friendly, common, full, taken = new Set(), known = null, uses = null, ctx = null) {
  const rng = mulberry32(hashString("one-edit-away:bunker:" + key)), found = [], fresh = w => !ctx || !ctx.blocked.has(stem(w));
  for (let attempt = 0; attempt < 400 && found.length < (ctx ? VARIETY_PICKS : 1); attempt++) {
    const start = common[Math.floor(rng() * common.length)];
    if (!fresh(start)) continue;
    const lock = Math.floor(rng() * start.length);
    if (known && (lock === 0 || lock === start.length - 1)) continue;   // the stuck tile starts inside the word, so it has room to slide both ways
    if (known && !goodEnd(known, start)) continue;                      // the first move needs a real choice
    if (uses && (uses.get(start) ?? 0) >= MAX_USES) continue;
    const near = lockedSearch(friendly, start, lock, { maxD: 5 }), free = friendly.bfs(start), pick = attempt < 60;
    const cands = common.filter(w => {
      const d = near.get(w);
      return d >= 3 && d <= 5 && !taken.has(start + w) && !taken.has(w + start) && (!pick || free.get(w).d < d)
        && fresh(w) && stem(w) !== stem(start) && (!known || goodEnd(known, w)) && (!uses || (uses.get(w) ?? 0) < MAX_USES);   // cheap on the everyday graph
    });
    if (!cands.length) continue;
    const goal = cands[Math.floor(rng() * cands.length)];
    const best = lockedSearch(full, start, lock, { goal })?.d;
    if (!best || best < 3 || best > 5) continue;
    if (known && lockedSearch(known, start, lock, { goal })?.d !== best) continue;   // as in Classic: a known-words route of minimum length must exist
    let route = null;
    if (known) {                                                                      // variety, as in Classic, plus: the tile ends inside the goal too
      const kb = bestPath(full, start, goal, knownRank(known), lock);   // the very route the scorecard will show (same graph, same ranking as main.js)
      const edge = kb.locks.at(-1) === 0 || kb.locks.at(-1) === goal.length - 1;
      const repeats = new Set(kb.path).size !== kb.path.length;                       // a route that revisits a word (meet>met>meet) reads like a glitch
      route = kb.path;
      if (edge || repeats || /s$/.test(start) && /s$/.test(goal) || !kb.path.some((w, i) => i && w.length !== kb.path[i - 1].length)) continue;
    }
    if (pick && full.bfs(start).get(goal).d >= best) continue;     // confirm over the full dictionary
    const p = { key, number: puzzleNumber(key), start, goal, lock, par: best + PAR_SLACK, bunker: true };
    if (ctx) p.profile = profileOf(p.number, "bunker", start, goal, p.par, route, lock);
    found.push(p);
  }
  if (!found.length) throw new Error("no bunker puzzle found for " + key);
  return pickVariety(found, ctx, rng);
}

/**
 * The best route for the scorecard: always a true-minimum route over the full dictionary (nothing shorter exists), and among the
 * routes of that length, the one that leans hardest on everyday words. `rank` maps known words to their frequency rank; a word
 * not in it costs far more than any known one, so a route made only of known words wins whenever one exists, and ties go to the
 * more common words (then to whichever the search reached first, so the answer is deterministic). `lock` (Bunker) is the stuck
 * tile's index in `start`. Returns {path, locks} (locks[i] = the stuck tile's index in path[i]) or null.
 */
export function bestPath(graph, start, goal, rank, lock = -1) {
  const bunker = lock >= 0, sk = (w, l) => w + "|" + l;
  const cost = w => (rank.has(w) ? 1 + rank.get(w) / 1e5 : 1000), SWAP = 0.15;   // a small cost per letter swap: among equal routes, show the one that adds/removes letters
  const root = { w: start, l: lock, d: 0, c: 0, prev: null };
  const seen = new Map([[sk(start, lock), root]]), q = [root];
  let best = null, limit = Infinity;
  for (let h = 0; h < q.length; h++) {              // BFS order: every state of layer d is settled before any of layer d+1 expands
    const s = q[h];
    if (s.d >= limit) break;
    for (const n of graph.neighbors(s.w)) for (const l of bunker ? lockStep(s.w, s.l, n) : [-1]) {
      const k = sk(n, l), c = s.c + (n === goal ? 0 : cost(n)) + (n.length === s.w.length ? SWAP : 0);
      const old = seen.get(k);
      if (!old) { const o = { w: n, l, d: s.d + 1, c, prev: s }; seen.set(k, o); q.push(o); if (n === goal) { limit = o.d; if (!best || c < best.c) best = o; } }
      else if (old.d === s.d + 1 && c < old.c) { old.c = c; old.prev = s; if (n === goal && (!best || c < best.c)) best = old; }
    }
  }
  if (!best) return null;
  const path = [], locks = [];
  for (let x = best; x; x = x.prev) { path.push(x.w); locks.push(x.l); }
  return { path: path.reverse(), locks: locks.reverse() };
}

/** A hint path from `from` to `goal`: everyday words if possible, else any word. */
export function hintPath(from, goal, friendly, full) {
  return (friendly.has(from) && friendly.shortestPath(from, goal)) || full.shortestPath(from, goal);
}

/** Validate a move (revisiting a word is allowed — it just costs another stroke); returns {ok:true, word} or {ok:false, reason}. */
export function checkMove(current, next, graph) {
  next = next.trim().toLowerCase();
  if (!next) return { ok: false, reason: "Type a word" };
  if (!/^[a-z]+$/.test(next)) return { ok: false, reason: "Letters only, please" };
  if (next.length < MINLEN) return { ok: false, reason: "Needs at least 3 letters" };
  if (next === current) return { ok: false, reason: "Try a different word" };
  if (!isOneEdit(current, next)) return { ok: false, reason: "Make just one edit" };
  if (!graph.has(next)) return { ok: false, reason: "Not in our word list" };
  return { ok: true, word: next };
}

/** "~" substitute, "+" insert, "-" delete */
export function editKind(a, b) {
  return a.length === b.length ? "~" : a.length < b.length ? "+" : "-";
}

/** Golf-style label for strokes vs par. The true minimum is par - PAR_SLACK (birdie). */
export function scoreName(strokes, par) {
  const d = strokes - par;
  return d < 0 ? "Birdie" : d === 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : d === 3 ? "Triple bogey" : "In the rough";
}

/** The share text: verdict first, the same names as the card; opts {hints, url, streak, tb (mulligans, tracked; the text only says whether one was used)}. */
export function shareText(p, path, opts = {}) {
  const { hints = 0, url = "", streak = 0, tb = 0, tag = "" } = opts;   // tag: "archive" / "replay" marks a practice round so it never reads as the daily score
  const strokes = path.length - 1, d = strokes - p.par;
  const icon = { "~": "🟡", "+": "🟢", "-": "🔴" };   // the game's own edit colours: swap gold, add green, remove red
  const icons = path.slice(1).map((w, i) => icon[editKind(path[i], w)]).join("");
  const verdict = scoreName(strokes, p.par) + (d && d < 4 ? ` ${d < 0 ? "−" : "+"}${Math.abs(d)}` : "");
  const head = `${p.bunker ? "🏖️ Word Golf Bunker" : "⛳ Word Golf"} #${p.number}${tag ? ` (${tag})` : ""} · ${verdict}`;
  const stats = `${strokes} strokes · par ${p.par}${streak >= 2 ? ` · 🔥 ${streak}-day streak` : ""}${hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}`;
  return [head, `${p.start.toUpperCase()} → ${p.goal.toUpperCase()}${p.bunker ? ` · stuck ${p.start[p.lock].toUpperCase()}` : ""}`, icons, stats,
    tb ? "Mulligan Used" : "✓ clean card", ...(url ? [url] : [])].join("\n");
}
