// Things that happen because the game changed. Views never call these; they just dispatch.
import type { Action } from "../domain";
import { dispatch, subscribe } from "./game-store";
import { recordStats } from "./stats";
import { persist } from "./storage";

/** Actions after which the game on screen is worth saving. */
const SAVED_AFTER: ReadonlySet<Action["type"]> = new Set(["step", "stats", "restart", "undo"]);

/** Start reacting to the game. Call once, at boot. */
export function startEffects(): void {
  subscribe((app, action) => {
    // finishing a live hole records the stats (a replay is a throwaway round and never does)
    if (action.type === "step" && app.game.phase === "finished" && !app.game.replay)
      dispatch({ type: "stats", stats: recordStats() });
    if (SAVED_AFTER.has(action.type)) persist();
  });
}
