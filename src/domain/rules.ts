import { need, nth } from "./util";
import { puzzleNumber } from "./calendar";
import { bunkerHazard } from "./hazards";
import { checkBunkerMove, checkMove } from "./moves";
import type { WordGraph } from "./graph";
import type { DayKey, HazardSpec, Mode, ModeCode, MoveResult, Puzzle, Word } from "./types";

/** A puzzle as a source delivers it (prebuilt table, live search, or one day from a server): just the facts, no derived fields. */
export interface PuzzleRow {
  start: Word;
  goal: Word;
  par: number;
  /** Bunker only: index of the stuck tile in `start`. */
  lock?: number;
  /** Back 9 only: stacked course hazards. */
  hazards?: readonly HazardSpec[];
}

type Dictionary = Pick<WordGraph, "has">;
/** The part of a puzzle the rules read. */
type Tee = Pick<Puzzle, "start" | "lock" | "hazards" | "bunker">;

/**
 * Everything that differs between ways of playing. The game, the views and the share text call these and never ask which mode
 * it is, so a new way of playing is one new object that has to satisfy this interface.
 */
export interface Rules {
  readonly id: Mode;
  /** Names a puzzle on the scorecard and in the header: "Hole #12", "Bunker #12". */
  readonly noun: string;
  /** First line of the share text. */
  readonly shareTitle: string;
  /** The other way of playing, offered once this one is finished. */
  readonly other: Mode;
  /** Where the stuck tile can be in the tee word, as the first entry of `Round.locks` ([] when nothing is stuck). */
  startLocks(p: Tee): number[][];
  /** Index of the stuck tile in the tee word, or -1. */
  stuckIndex(p: Tee): number;
  /** The stuck letter, wherever it can land, or null. */
  stuckLetter(p: Tee): string | null;
  /** Share-text suffix for the second line (" · stuck R"), or "". */
  shareDetail(p: Tee): string;
  /** Validate a move from `cur`. `locks` = where the stuck tile can be in `cur`. Success carries the tile's places in the new word. */
  checkMove(cur: Word, locks: number[], next: string, dict: Dictionary): MoveResult;
  /** The key this mode keeps its lifetime stats under. */
  readonly statsKey: string;
  /** One letter naming this mode in history entries and archive lookups. */
  readonly code: ModeCode;
  /** Whether saved games and moves carry the stuck tile's places. */
  readonly tracksLock: boolean;
  /** Whether this mode is shown in the public switcher and daily archive/history. */
  readonly public: boolean;
  /** Whether puzzles are keyed by calendar day rather than a fixed hole number. */
  readonly daily: boolean;
  /** Name shown on the "other mode" button and the scorecard. */
  readonly name: string;
  /** Button text that invites the player to this mode. */
  readonly invite: string;
  /** Appended to the page address in share links ("" for the default mode). */
  readonly shareHash: string;
  /** The help slide that opens on a first visit to this mode, or null when the first-ever tutorial covers it. */
  readonly introSlide: number | null;
}

export const classic: Rules = {
  id: "classic",
  noun: "Hole",
  shareTitle: "⛳ Word Golf",
  other: "bunker",
  startLocks: () => [],
  stuckIndex: () => -1,
  stuckLetter: () => null,
  shareDetail: () => "",
  checkMove: (cur, _locks, next, dict) => checkMove(cur, next, dict),
  statsKey: "oea:stats",
  code: "c",
  tracksLock: false,
  public: true,
  daily: true,
  name: "Classic",
  invite: "Now try Classic",
  shareHash: "",
  introSlide: null,
};

export const bunker: Rules = {
  id: "bunker",
  noun: "Bunker",
  shareTitle: "🏖️ Word Golf Bunker",
  other: "classic",
  startLocks: (p) => [[lockOf(p)]],
  stuckIndex: (p) => lockOf(p),
  stuckLetter: (p) => p.start[lockOf(p)] ?? null,
  shareDetail: (p) => ` · stuck ${nth(p.start, lockOf(p)).toUpperCase()}`,
  checkMove: (cur, locks, next, dict) => checkBunkerMove(cur, locks, next, dict),
  statsKey: "oea:stats:bunker",
  code: "b",
  tracksLock: true,
  public: true,
  daily: true,
  name: "Bunker",
  invite: "Now try Bunker: one tile is stuck",
  shareHash: "#bunker",
  introSlide: 1,
};

function back9ShareDetail(p: Tee): string {
  const tags = (p.hazards ?? []).map((h) => {
    switch (h.kind) {
      case "bunker":
        return `🏖️${nth(p.start, h.index).toUpperCase()}`;
      case "water":
        return `💧${[...h.letters].map((c) => c.toUpperCase()).join(",")}`;
      case "dogleg":
        return `↱${h.letter.toUpperCase()}`;
      case "hot":
        return `🔥#${h.turn}`;
      case "no_putts":
        return "~̸";
      case "cart_path":
        return "🛞";
    }
  });
  return tags.length ? ` · ${tags.join(" · ")}` : "";
}

export const back9: Rules = {
  id: "back9",
  noun: "Back 9",
  shareTitle: "⛳ Word Golf Back 9",
  other: "classic",
  startLocks: (p) => {
    const b = bunkerHazard(p);
    return b ? [[b.index]] : [];
  },
  stuckIndex: (p) => bunkerHazard(p)?.index ?? -1,
  stuckLetter: (p) => {
    const b = bunkerHazard(p);
    return b ? (p.start[b.index] ?? null) : null;
  },
  shareDetail: back9ShareDetail,
  checkMove: (cur, locks, next, dict) =>
    locks.length ? checkBunkerMove(cur, locks, next, dict) : checkMove(cur, next, dict),
  statsKey: "oea:stats:back9",
  code: "n",
  tracksLock: false,
  public: false,
  daily: false,
  name: "Back 9",
  invite: "Try Back 9",
  shareHash: "#back9",
  introSlide: 1,
};

/** Every way of playing, keyed by mode: the compiler fails here when a Mode has no Rules. */
export const RULES: Record<Mode, Rules> = { classic, bunker, back9 };

export const rulesFor = (mode: Mode): Rules => RULES[mode];
export const rulesOfPuzzle = (p: Pick<Puzzle, "bunker" | "mode" | "hazards">): Rules =>
  p.mode ? RULES[p.mode] : p.hazards?.length ? back9 : p.bunker ? bunker : classic;

/** Build the puzzle the app plays from a row. Classic puzzles carry `lock: -1`, as the UI expects. */
export function puzzleFromRow(day: DayKey, mode: Mode, row: PuzzleRow, hole?: number): Puzzle {
  const b = row.hazards?.find((h) => h.kind === "bunker");
  const lock = mode === "bunker" ? need(row.lock, "bunker lock") : (b?.index ?? -1);
  return {
    key: day,
    number: mode === "back9" ? (hole ?? 1) : puzzleNumber(day),
    start: row.start,
    goal: row.goal,
    par: row.par,
    ...(mode === "back9" ? { mode } : {}),
    lock,
    bunker: mode === "bunker",
    ...(row.hazards?.length ? { hazards: row.hazards } : {}),
  };
}

/** The row for a puzzle (the inverse of `puzzleFromRow`). */
export function rowOf(p: Puzzle): PuzzleRow {
  if (p.mode === "back9" || p.hazards?.length) {
    return {
      start: p.start,
      goal: p.goal,
      par: p.par,
      ...(p.lock !== undefined && p.lock >= 0 ? { lock: p.lock } : {}),
      ...(p.hazards?.length ? { hazards: p.hazards } : {}),
    };
  }
  return p.bunker
    ? { start: p.start, goal: p.goal, par: p.par, lock: lockOf(p) }
    : { start: p.start, goal: p.goal, par: p.par };
}

/** The stuck tile's index in a Bunker puzzle. */
const lockOf = (p: { lock?: number }): number => need(p.lock, "bunker lock");
