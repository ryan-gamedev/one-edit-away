import { need, nth } from "./util";
import type { BfsNode, Word } from "./types";

/** True if a and b differ by exactly one insert, delete, or substitution. */
export function isOneEdit(a: Word, b: Word): boolean {
  if (a === b) return false;
  const la = a.length,
    lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = la < lb ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
}

/** Graph of valid words; neighbors are found via "wildcard" buckets. */
export class WordGraph {
  readonly words: Set<Word>;
  private readonly buckets = new Map<string, Word[]>();

  constructor(words: Iterable<Word>) {
    this.words = new Set(words);
    for (const w of this.words)
      for (const k of this.keys(w)) {
        let b = this.buckets.get(k);
        if (!b) this.buckets.set(k, (b = []));
        b.push(w);
      }
  }

  // Same-length words share a "*" key; a word and its one-letter-shorter
  // relative share a "#" key (the shorter word with a gap, the longer without a letter).
  private keys(w: Word): string[] {
    const ks: string[] = [];
    for (let i = 0; i < w.length; i++) {
      ks.push(w.slice(0, i) + "*" + w.slice(i + 1));
      ks.push("#" + w.slice(0, i) + w.slice(i + 1));
    }
    return ks;
  }

  has(w: Word): boolean {
    return this.words.has(w);
  }

  neighbors(w: Word): Word[] {
    const out = new Set<Word>();
    for (let i = 0; i < w.length; i++) {
      for (const x of this.buckets.get(w.slice(0, i) + "*" + w.slice(i + 1)) ?? []) out.add(x); // substitute
      const d = w.slice(0, i) + w.slice(i + 1);
      if (this.words.has(d)) out.add(d); // delete
    }
    for (const x of this.buckets.get("#" + w) ?? []) out.add(x); // insert
    out.delete(w);
    return [...out].filter((x) => isOneEdit(w, x));
  }

  /** BFS from `start`: Map word -> {d, prev}. */
  bfs(start: Word): Map<Word, BfsNode> {
    const info = new Map<Word, BfsNode>([[start, { d: 0, prev: null }]]);
    const q: Word[] = [start];
    for (let h = 0; h < q.length; h++) {
      const w = nth(q, h),
        d = need(info.get(w)).d;
      for (const n of this.neighbors(w))
        if (!info.has(n)) {
          info.set(n, { d: d + 1, prev: w });
          q.push(n);
        }
    }
    return info;
  }

  /** Shortest path start..goal inclusive, or null. */
  shortestPath(start: Word, goal: Word): Word[] | null {
    const info = this.bfs(start);
    if (!info.has(goal)) return null;
    const path: Word[] = [];
    for (let w: Word | null = goal; w; w = need(info.get(w)).prev) path.push(w);
    return path.reverse();
  }
}
