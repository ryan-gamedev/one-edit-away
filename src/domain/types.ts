// Shared vocabulary of the pure game logic. No behaviour lives here.

/** A lower-case dictionary word (3–6 letters). */
export type Word = string;

/** A local calendar day, `YYYY-MM-DD`. Only `dateKey` and `parseDayKey` create one. */
export type DayKey = string & { readonly __brand: "DayKey" };

export type Mode = "classic" | "bunker" | "back9";
export type PublicMode = "classic" | "bunker";
export type ModeCode = "c" | "b" | "n";
/** Public daily ways of playing, in tab order. */
export const PUBLIC_MODES: readonly PublicMode[] = ["classic", "bunker"];
/** Every way of playing, including secret beta modes. */
export const MODES: readonly Mode[] = ["classic", "bunker", "back9"];
export const BACK9_HOLES = 18;
/** `s` as a Mode, when it names one. */
export const isMode = (s: string | null | undefined): s is Mode => MODES.some((m) => m === s);
export const isPublicMode = (s: string | null | undefined): s is PublicMode => PUBLIC_MODES.some((m) => m === s);

/** Declarative, JSON-serializable hazard descriptors stacked on a puzzle. */
export type HazardSpec =
  | { readonly kind: "bunker"; readonly index: number; readonly goalIndex?: number }
  | { readonly kind: "water"; readonly letters: string }
  | { readonly kind: "dogleg"; readonly letter: string }
  | { readonly kind: "hot"; readonly index: number; readonly turn: number }
  | { readonly kind: "no_putts" }
  | { readonly kind: "cart_path" };

export type HazardKind = HazardSpec["kind"];

export type EditKind = "~" | "+" | "-";

/** One atomic 1-edit operation transforming `cur` into `next`. */
export type EditOp = { readonly kind: EditKind; readonly at: number };

/** One consistent alignment history from `puzzle.start` to `path[i]`. */
export interface AlignmentBranch {
  readonly lock: number;
  readonly hot: number;
  readonly lastAt: number;
}

/** Complete hazard state after `i` strokes (at `round.path[i]`). */
export interface StepState {
  readonly branches: readonly AlignmentBranch[];
  readonly doglegMet: boolean;
}

/** Counts of each kind of edit on a route: swaps, adds, removes. */
export interface Kinds {
  s: number;
  a: number;
  r: number;
}

/** What the scheduler remembers about a built puzzle (`day` = puzzle number). */
export interface Profile {
  day: number;
  mode: Mode;
  start: Word;
  goal: Word;
  par: number;
  lock: number;
  kinds: Kinds;
}

/** Scheduling context for one day: start/goal stems that may not return yet, and recent profiles (newest first). */
export interface ScheduleContext {
  blocked: Set<string>;
  recent: Profile[];
}

/** One generated puzzle. Classic puzzles carry `solution`; Bunker puzzles carry `bunker: true` and `lock`; Back 9 puzzles carry `mode: "back9"` and `hazards`. */
export interface Puzzle {
  key: DayKey;
  number: number;
  start: Word;
  goal: Word;
  par: number;
  mode?: Mode;
  lock?: number;
  bunker?: boolean;
  hazards?: readonly HazardSpec[];
  solution?: Word[] | null;
  profile?: Profile;
}

/** A prebuilt Classic puzzle: [start, goal, par]. */
export type ClassicRow = [Word, Word, number];

/** A prebuilt Bunker puzzle: [start, goal, par, index of the stuck tile in start]. */
export type BunkerRow = [Word, Word, number, number];

/** What `bfs` records for each reached word: distance from the start and the word before it. */
export interface BfsNode {
  d: number;
  prev: Word | null;
}

/** A route plus, in Bunker/Back 9, where the stuck/hot tiles sit in each word of it. */
export interface BestRoute {
  path: Word[];
  locks: number[];
  hots?: number[];
}

/** Why a typed word was refused, as a stable code (the `reason` beside it is display text and free to change). */
export const REJECT_REASONS = [
  "empty",
  "not_letters",
  "too_short",
  "same_word",
  "not_one_edit",
  "not_in_list",
  "bunker_letter",
  "water_letter",
  "hot_early",
  "hot_missed",
  "cart_path",
  "dogleg_missed",
  "no_putts",
] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export type MoveResult =
  | { ok: true; word: Word; locks?: number[]; step?: StepState }
  | { ok: false; code: RejectReason; reason: string; lock?: true; lockAt?: number[]; culpritAt?: number };

/** Lifetime stats for one mode. */
export interface Stats {
  played: number;
  streak: number;
  best: number;
  lastDay: string | null;
  birdies: number;
  perfect: number;
}

/** Lifetime stats after a game, plus the totals before it (so the scorecard can roll old → new). */
export type FinalStats = Stats & { was?: Partial<Stats> };
