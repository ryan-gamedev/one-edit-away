// The one place the game lives. Everything else reads `game()` and changes it with `dispatch`.
import { initialApp, isLive, reduce, type Action, type AppState, type Game, type Live } from "../domain";
import { key, startMode } from "./launch";

let app: AppState = initialApp(startMode(), key);
const listeners = new Set<(a: AppState, action: Action) => void>();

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
  const next = reduce(app, action);
  if (next === app) return;
  app = next;
  for (const fn of listeners) fn(app, action);
}

/** Call `fn` after every change. Returns the way to stop. */
export function subscribe(fn: (a: AppState, action: Action) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
