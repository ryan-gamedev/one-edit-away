// What the UI still needs besides the game: transient flags, and the dictionary. The game itself is in `game-store.ts`.
import { DICTIONARY } from "../data/words";
import type { HazardSpec, Mode, Puzzle, StepState, Word } from "../domain";
import { currentLocks, currentStep, currentWord, hazardsOf } from "../domain";
import { game, isReady, live, state } from "./game-store";
import { hardMode } from "./hard-mode";
import type { FinalStats, Rules, Saved } from "../domain";
import { rulesFor } from "../domain";

export const S: { counted: boolean; switching: boolean; pendingMode: Mode | null } = {
  /** The scorecard's numbers have rolled up (they do it once per game). */
  counted: false,
  switching: false,
  /** A tap during a mode switch is queued, so the last tap wins. */
  pendingMode: null,
};

/** A puzzle is on the board and no mode switch is under way. */
export const ready = (): boolean => isReady() && !S.switching;

export const modeName = (): Mode => game().mode;
export const puzzle = (): Puzzle => live().puzzle;
export const path = (): Word[] => live().round.path;
export const current = (): Word => currentWord(live());
/** Indices the stuck tile could be at in the current word (Bunker). */
export const lockIdx = (): number[] => currentLocks(live());
export const stepState = (): StepState => currentStep(live());
export const activeHazards = (): readonly HazardSpec[] => hazardsOf(puzzle());
export const isBack9 = (): boolean => game().mode === "back9";

/** Validation only needs set membership. The expensive word graph is built lazily, and only when a puzzle has to be computed. */
export const DICT = new Set<string>(DICTIONARY);

/** The rules of the mode on screen. */
export const rules = (): Rules => rulesFor(game().mode);
export const done = (): boolean => game().phase === "finished";
/** Mulligans used this round. */
export const mulligans = (): number => live().round.tb;
export const replaying = (): boolean => isReady() && live().replay !== null;
/** The tutorial's practice hole is on the board. */
export const practising = (): boolean => isReady() && !!live().practice;
/** Hard mode, except on the practice hole, which always shows par and allows Undo. */
export const hidesPar = (): boolean => hardMode() && !practising();
/** Lifetime stats after the game on screen (the saved game's, while it is replayed). */
export function finalStats(): FinalStats | null {
  const g = game();
  return g.phase === "finished" ? g.stats : g.phase === "playing" ? (g.replay?.stats ?? null) : null;
}
/** The saved round a replay will return to (null when not replaying). */
export const replay = (): Saved | null => (isReady() ? live().replay : null);
/** The other mode's game is parked and finished. */
export const parkedDone = (mode: Mode): boolean => state().parked[mode]?.phase === "finished";
