import { nth } from "./util";
// The whole game as data: one `Game` for the day on screen, the other mode's game parked beside it, and a pure reducer.
// No DOM, no storage, no clock. Views read this state; only `reduce` produces the next one.
import type { WordGraph } from "./graph";
import { rulesFor } from "./rules";
import type { DayKey, FinalStats, Mode, MoveResult, Puzzle, Word } from "./types";

/** One attempt at a hole. `locks[i]` = where the stuck tile can be in `path[i]` (Bunker; `[]` in Classic). */
export interface Round {
  path: Word[];
  locks: number[][];
  /** Mulligans (restarts + undos) this hole: the score stands, but the card is marked. */
  tb: number;
}

/** What a replay returns to: the saved round and its scorecard numbers. */
export interface Saved {
  round: Round;
  stats: FinalStats | null;
}

export interface Loading {
  phase: "loading";
  mode: Mode;
  day: DayKey;
}
export interface Failed {
  phase: "error";
  mode: Mode;
  day: DayKey;
  message: string;
}
export interface Playing {
  phase: "playing";
  mode: Mode;
  puzzle: Puzzle;
  round: Round;
  /** Set while a finished hole is being replayed as a throwaway round. */
  replay: Saved | null;
}
export interface Finished {
  phase: "finished";
  mode: Mode;
  puzzle: Puzzle;
  round: Round;
  /** Lifetime stats after this game; null until recorded, and for practice rounds. */
  stats: FinalStats | null;
  replay: Saved | null;
}

export type Game = Loading | Failed | Playing | Finished;
/** A game with a puzzle on the board. */
export type Live = Playing | Finished;

export interface AppState {
  game: Game;
  /** The other mode's game, kept while this one is on screen. */
  parked: Partial<Record<Mode, Live>>;
}

export type Action =
  | { type: "load"; mode: Mode; day: DayKey }
  | { type: "loaded"; puzzle: Puzzle; saved?: Saved | null }
  | { type: "failed"; message: string }
  | { type: "step"; word: Word; locks?: number[] }
  | { type: "stats"; stats: FinalStats | null }
  | { type: "restart" }
  | { type: "undo" }
  | { type: "replay" }
  | { type: "endReplay" };

export const isLive = (g: Game): g is Live => g.phase === "playing" || g.phase === "finished";

export const initialApp = (mode: Mode, day: DayKey): AppState => ({
  game: { phase: "loading", mode, day },
  parked: {},
});

const freshRound = (mode: Mode, p: Puzzle, tb = 0): Round => ({
  path: [p.start],
  locks: rulesFor(mode).startLocks(p),
  tb,
});

/** The next state. Actions that make no sense in the current phase return the same object, so subscribers do not fire. */
export function reduce(app: AppState, a: Action): AppState {
  const g = app.game;
  switch (a.type) {
    case "load": {
      const parked = { ...app.parked };
      if (isLive(g)) parked[g.mode] = g;
      const resume = parked[a.mode];
      delete parked[a.mode];
      return { game: resume ?? { phase: "loading", mode: a.mode, day: a.day }, parked };
    }
    case "loaded": {
      if (g.phase !== "loading") return app;
      const round = a.saved?.round ?? freshRound(g.mode, a.puzzle);
      const done = round.path.at(-1) === a.puzzle.goal;
      return {
        ...app,
        game: done
          ? { phase: "finished", mode: g.mode, puzzle: a.puzzle, round, stats: a.saved?.stats ?? null, replay: null }
          : { phase: "playing", mode: g.mode, puzzle: a.puzzle, round, replay: null },
      };
    }
    case "failed":
      return g.phase === "loading"
        ? { ...app, game: { phase: "error", mode: g.mode, day: g.day, message: a.message } }
        : app;
    case "step": {
      if (g.phase !== "playing") return app;
      const round: Round = {
        ...g.round,
        path: [...g.round.path, a.word],
        locks: a.locks ? [...g.round.locks, a.locks] : g.round.locks,
      };
      return {
        ...app,
        game:
          a.word === g.puzzle.goal
            ? {
                phase: "finished",
                mode: g.mode,
                puzzle: g.puzzle,
                round,
                stats: g.replay?.stats ?? null,
                replay: g.replay,
              }
            : { ...g, round },
      };
    }
    case "stats":
      return g.phase === "finished" ? { ...app, game: { ...g, stats: a.stats } } : app;
    case "restart":
    case "undo": {
      if (g.phase !== "playing" || g.round.path.length < 2) return app;
      const tb = g.round.tb + 1;
      const round: Round =
        a.type === "restart"
          ? freshRound(g.mode, g.puzzle, tb)
          : { path: g.round.path.slice(0, -1), locks: g.round.locks.slice(0, g.round.path.length - 1), tb };
      return { ...app, game: { ...g, round } };
    }
    case "replay": {
      if (g.phase !== "finished") return app;
      const back: Saved = g.replay ?? { round: g.round, stats: g.stats };
      return {
        ...app,
        game: {
          phase: "playing",
          mode: g.mode,
          puzzle: g.puzzle,
          round: freshRound(g.mode, g.puzzle, 1),
          replay: back,
        },
      };
    }
    case "endReplay": {
      if (!isLive(g) || !g.replay) return app;
      return {
        ...app,
        game: {
          phase: "finished",
          mode: g.mode,
          puzzle: g.puzzle,
          round: g.replay.round,
          stats: g.replay.stats,
          replay: null,
        },
      };
    }
  }
}

/** Where the stuck tile can be in the word the player is on. */
export const currentLocks = (g: Live): number[] => g.round.locks.at(-1) ?? [];
export const currentWord = (g: Live): Word => nth(g.round.path, -1);
export const strokes = (g: Live): number => g.round.path.length - 1;

/** Judge a typed word against the game on screen. The only caller of a rule's `checkMove`. */
export function tryMove(g: Live, text: string, dict: Pick<WordGraph, "has">): MoveResult {
  return rulesFor(g.mode).checkMove(currentWord(g), currentLocks(g), text, dict);
}
