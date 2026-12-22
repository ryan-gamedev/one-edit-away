import { nth } from "./util";
// The whole game as data: one `Game` for the day on screen, the other mode's game parked beside it, and a pure reducer.
// No DOM, no storage, no clock. Views read this state; only `reduce` produces the next one.
import { evaluateMove, hazardsOf, startStepState, traceRound } from "./hazards";
import type { WordGraph } from "./graph";
import { practiceStep } from "./practice";
import { rulesFor } from "./rules";
import type { DayKey, FinalStats, Mode, MoveResult, Puzzle, StepState, Word } from "./types";

/** One attempt at a hole. `locks[i]` = where the stuck tile can be in `path[i]` (Bunker; `[]` in Classic). */
export interface Round {
  path: Word[];
  locks: number[][];
  steps?: readonly StepState[];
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
  hole?: number;
}
export interface Failed {
  phase: "error";
  mode: Mode;
  day: DayKey;
  hole?: number;
  message: string;
}
export interface Playing {
  phase: "playing";
  mode: Mode;
  puzzle: Puzzle;
  round: Round;
  /** Set while a finished hole is being replayed as a throwaway round. */
  replay: Saved | null;
  /** Set while the tutorial's practice hole is on the board: the real game to go back to. */
  practice?: Live;
}
export interface Finished {
  phase: "finished";
  mode: Mode;
  puzzle: Puzzle;
  round: Round;
  /** Lifetime stats after this game; null until recorded, and for practice rounds. */
  stats: FinalStats | null;
  replay: Saved | null;
  practice?: Live;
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
  | { type: "load"; mode: Mode; day: DayKey; hole?: number }
  | { type: "loaded"; puzzle: Puzzle; saved?: Saved | null }
  | { type: "failed"; message: string }
  | { type: "step"; word: Word; locks?: number[]; step?: StepState }
  | { type: "stats"; stats: FinalStats | null }
  | { type: "restart" }
  | { type: "undo" }
  | { type: "replay" }
  | { type: "endReplay" }
  | { type: "practice"; puzzle: Puzzle }
  | { type: "endPractice" };

export const isLive = (g: Game): g is Live => g.phase === "playing" || g.phase === "finished";

export const initialApp = (mode: Mode, day: DayKey, hole?: number): AppState => ({
  game: { phase: "loading", mode, day, ...(hole !== undefined ? { hole } : {}) },
  parked: {},
});

const freshRound = (mode: Mode, p: Puzzle, tb = 0): Round => ({
  path: [p.start],
  locks: rulesFor(mode).startLocks(p),
  steps: [startStepState(p)],
  tb,
});

/** The next state. Actions that make no sense in the current phase return the same object, so subscribers do not fire. */
export function reduce(app: AppState, a: Action): AppState {
  const g = app.game;
  switch (a.type) {
    case "load": {
      const parked = { ...app.parked };
      if (isLive(g)) parked[g.mode] = g.practice ?? g; // a practice hole is never parked
      const candidate = parked[a.mode];
      const resume = candidate && (a.hole === undefined || candidate.puzzle.number === a.hole) ? candidate : undefined;
      if (resume) delete parked[a.mode];
      return {
        game: resume ?? {
          phase: "loading",
          mode: a.mode,
          day: a.day,
          ...(a.hole !== undefined ? { hole: a.hole } : {}),
        },
        parked,
      };
    }
    case "loaded": {
      if (g.phase !== "loading") return app;
      const raw = a.saved?.round ?? freshRound(g.mode, a.puzzle);
      const round: Round = raw.steps
        ? raw
        : { ...raw, steps: traceRound(a.puzzle, raw.path)?.steps ?? [startStepState(a.puzzle)] };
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
        ? {
            ...app,
            game: {
              phase: "error",
              mode: g.mode,
              day: g.day,
              ...(g.hole !== undefined ? { hole: g.hole } : {}),
              message: a.message,
            },
          }
        : app;
    case "step": {
      if (g.phase !== "playing") return app;
      const prevStep = currentStep(g);
      let nextStep = a.step;
      if (!nextStep) {
        const res = evaluateMove(
          hazardsOf(g.puzzle),
          { cur: currentWord(g), goal: g.puzzle.goal, nextStroke: g.round.path.length, state: prevStep },
          a.word,
          { has: () => true },
        );
        nextStep = res.ok && res.step ? res.step : prevStep;
      }
      const steps = [...(g.round.steps ?? [startStepState(g.puzzle)]), nextStep];
      const round: Round = {
        ...g.round,
        path: [...g.round.path, a.word],
        locks: a.locks ? [...g.round.locks, a.locks] : g.round.locks,
        steps,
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
                ...(g.practice ? { practice: g.practice } : {}),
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
          : {
              path: g.round.path.slice(0, -1),
              locks: g.round.locks.slice(0, g.round.path.length - 1),
              ...(g.round.steps ? { steps: g.round.steps.slice(0, g.round.path.length - 1) } : {}),
              tb,
            };
      return { ...app, game: { ...g, round } };
    }
    case "replay": {
      if (g.phase !== "finished" || g.practice) return app;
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
    case "practice":
      if (!isLive(g) || g.practice) return app;
      return {
        ...app,
        game: {
          phase: "playing",
          mode: g.mode,
          puzzle: a.puzzle,
          round: freshRound(g.mode, a.puzzle),
          replay: null,
          practice: g,
        },
      };
    case "endPractice":
      return isLive(g) && g.practice ? { ...app, game: g.practice } : app;
  }
}

/** Where the stuck tile can be in the word the player is on. */
export const currentLocks = (g: Live): number[] => g.round.locks.at(-1) ?? [];
export const currentStep = (g: Live): StepState => g.round.steps?.at(-1) ?? startStepState(g.puzzle);
export const stepAt = (g: Live, i: number): StepState => g.round.steps?.[i] ?? startStepState(g.puzzle);
export const currentWord = (g: Live): Word => nth(g.round.path, -1);
export const strokes = (g: Live): number => g.round.path.length - 1;

/** Judge a typed word against the game on screen. The only caller of a rule's `checkMove` / `evaluateMove`. */
export function tryMove(g: Live, text: string, dict: Pick<WordGraph, "has">): MoveResult {
  // the practice hole is scripted: only the next word of the script is a move
  const scripted = g.practice ? practiceStep(g.mode, strokes(g))?.word : undefined;
  if (scripted && text.trim().toLowerCase() !== scripted)
    return { ok: false, code: "not_in_list", reason: `For practice, type ${scripted.toUpperCase()}` };
  const hz = hazardsOf(g.puzzle);
  if (hz.length) {
    return evaluateMove(
      hz,
      { cur: currentWord(g), goal: g.puzzle.goal, nextStroke: g.round.path.length, state: currentStep(g) },
      text,
      dict,
    );
  }
  return rulesFor(g.mode).checkMove(currentWord(g), currentLocks(g), text, dict);
}
