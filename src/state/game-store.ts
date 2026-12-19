// The one place the game lives. Everything else reads `game()` and changes it with `dispatch`.
import { initialApp, isLive, reduce, type Action, type AppState, type Game, type Live } from "../domain";
import { key, startHole, startMode } from "./launch";

/** What a subscriber hears: the new state, the action that made it, and the state before. */
export type Listener = (next: AppState, action: Action, prev: AppState) => void;

const initialMode = startMode();
let app: AppState = initialApp(initialMode, key, initialMode === "back9" ? startHole() : undefined);
const listeners = new Set<Listener>();
/** Actions dispatched while subscribers are still running wait here, so every subscriber sees every action in order. */
const queue: Action[] = [];
let draining = false;

export const state = (): AppState => app;
export const game = (): Game => app.game;

/** The game on screen once it has a puzzle. Throws if called while loading or after a failed load: callers wait for `isReady()`. */
export function live(): Live {
  const g = app.game;
  if (!isLive(g)) throw new Error(`no puzzle on the board (phase: ${g.phase})`);
  return g;
}
export const isReady = (): boolean => isLive(app.game);

export function dispatch(action: Action): void {
  queue.push(action);
  if (draining) return;
  draining = true;
  try {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const prev = app;
      const after = reduce(prev, next);
      if (after === prev) continue;
      app = after;
      for (const fn of listeners) fn(after, next, prev);
    }
  } finally {
    draining = false;
  }
}

/** Call `fn` after every change, in the order subscribers were added. Returns the way to stop. */
export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
