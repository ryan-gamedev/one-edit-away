// The one place shared, mutable game state lives. UI-local state stays private to the ui module that owns it.
import { DICTIONARY } from "../data/words";
import { startMode } from "./launch";
import type { Mode, Puzzle, Word } from "../domain";
import type { Stats } from "./stats";

export interface GameState {
  path: Word[];
  /** locks[i] = indices the stuck tile could be at in path[i] (Bunker only; [] in Classic). */
  locks: number[][];
  done: boolean;
  /** Mulligans (restarts + undos) this hole: the score stands, but the card is marked. */
  tb: number;
  /** Set while replaying a finished hole as a throwaway round. */
  replay?: { orig: GameState; origStats: FinalStats | null };
}

/** Lifetime stats after this game, plus the totals before it (so the scorecard can roll old → new). */
export type FinalStats = Stats & { was?: Partial<Stats> };

/** One mode's game, parked while the other mode is on screen. */
export interface Session {
  puzzle: Puzzle;
  state: GameState;
  finalStats: FinalStats | null;
}

/** What `mount` needs from a parked or restored game. */
export interface Loaded {
  finalStats: FinalStats | null;
}

export const S = {
  /** The puzzle on screen. Only valid once `ready`; before that it is a placeholder. */
  puzzle: null as unknown as Puzzle,
  ready: false,
  state: { path: [], locks: [], done: false, tb: 0 } as GameState,
  finalStats: null as FinalStats | null,
  /** The scorecard's numbers have rolled up (they do it once per game). */
  counted: false,
  bunker: startMode() === "bunker",
  switching: false,
  /** A tap during a mode switch is queued, so the last tap wins. */
  pendingMode: null as Mode | null,
  /** Each mode keeps its own game while you play the other. */
  sessions: {} as Partial<Record<Mode, Session>>,
};

export const modeName = (): Mode => (S.bunker ? "bunker" : "classic");
export const path = (): Word[] => S.state.path;
export const current = (): Word => S.state.path.at(-1) as Word;
/** Indices the stuck tile could be at in the current word (Bunker). */
export const lockIdx = (): number[] => (S.bunker ? ((S.state.locks.at(-1) as number[] | undefined) ?? []) : []);

/** Validation only needs set membership. The expensive word graph is built lazily, and only when a puzzle has to be computed. */
export const DICT = new Set<string>(DICTIONARY);
