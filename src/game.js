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

export const EPOCH = "2026-12-12"; // puzzle #1
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function puzzleNumber(key) {
  const t = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(key) - t(EPOCH)) / 864e5) + 1;
}

/**
 * Deterministic daily puzzle: same date => same puzzle for everyone.
 * Start/goal are common words. The reference solution is routed through
 * everyday words (`friendly` graph); `par` is the true minimum over the full
 * dictionary so nobody can beat it, and is kept between 4 and 6.
 */
export function dailyPuzzle(key, friendly, common, full) {
  const rng = mulberry32(hashString("one-edit-away:" + key));
  for (let attempt = 0; attempt < 500; attempt++) {
    const start = common[Math.floor(rng() * common.length)];
    const info = friendly.bfs(start);
    const cands = common.filter(w => { const e = info.get(w); return e && e.d >= 4 && e.d <= 6; });
    if (!cands.length) continue;
    const goal = cands[Math.floor(rng() * cands.length)];
    const par = full.bfs(start).get(goal)?.d;
    if (!par || par < 4) continue;
    return { key, number: puzzleNumber(key), start, goal, par, solution: friendly.shortestPath(start, goal) };
  }
  throw new Error("no puzzle found for " + key);
}

/** A hint path from `from` to `goal`: everyday words if possible, else any word. */
export function hintPath(from, goal, friendly, full) {
  return (friendly.has(from) && friendly.shortestPath(from, goal)) || full.shortestPath(from, goal);
}

/** Validate a move; returns {ok:true, word} or {ok:false, reason}. */
export function checkMove(current, next, graph, used) {
  next = next.trim().toLowerCase();
  if (!/^[a-z]+$/.test(next)) return { ok: false, reason: "Letters only." };
  if (next === current) return { ok: false, reason: "That's the same word." };
  if (!isOneEdit(current, next)) return { ok: false, reason: "Change exactly one letter: swap, add, or remove." };
  if (!graph.has(next)) return { ok: false, reason: `"${next}" isn't in the word list.` };
  if (used.includes(next)) return { ok: false, reason: "You've already used that word." };
  return { ok: true, word: next };
}

/** "~" substitute, "+" insert, "-" delete */
export function editKind(a, b) {
  return a.length === b.length ? "~" : a.length < b.length ? "+" : "-";
}

/** Golf-style label for strokes vs par (par is the true minimum, so never under). */
export function scoreName(strokes, par) {
  const d = strokes - par;
  return d <= 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : d === 3 ? "Triple bogey" : `+${d}`;
}

export function shareText(p, path, hints, backs = []) {
  const strokes = path.length - 1;
  const icon = { "~": "🟦", "+": "🟩", "-": "🟥" };
  const icons = path.slice(1).map((w, i) => backs.includes(i + 1) ? "⬜" : icon[editKind(path[i], w)]).join("");
  const extra = backs.length ? ` · ${backs.length} back${backs.length > 1 ? "s" : ""}` : "";
  return `⛳ Word Golf #${p.number}\n${p.start} → ${p.goal}\n${icons}\n${strokes} strokes (par ${p.par}) · ${scoreName(strokes, p.par)}${extra}`;
}
