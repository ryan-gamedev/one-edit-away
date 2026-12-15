// Things that happen because the game changed. Views never call these; they just dispatch.
import type { Action } from "../domain";
import { subscribe } from "./game-store";
import { persist } from "./storage";

/** Actions after which the game on screen is worth saving. */
const SAVED_AFTER: ReadonlySet<Action["type"]> = new Set(["step", "stats", "restart", "undo"]);

/** Start reacting to the game. Call once, at boot. */
export function startEffects(): void {
  subscribe((_app, action) => {
    if (SAVED_AFTER.has(action.type)) persist();
  });
}
