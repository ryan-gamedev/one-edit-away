// Things that happen because the game changed. Views never call these; they just dispatch.
import type { Action, Mode } from "../domain";
import { dispatch, subscribe } from "./game-store";
import { LIVE_DAY, key } from "./launch";
import { recordStats } from "./stats";
import { persist } from "./storage";

/** Actions after which the game on screen is worth saving. */
const SAVED_AFTER: ReadonlySet<Action["type"]> = new Set(["step", "stats", "restart", "undo"]);

/** Remember the mode and put it in the address (the hash is what the hosted viewer can pass back). */
function rememberMode(mode: Mode): void {
  if (LIVE_DAY)
    try {
      localStorage.setItem("oea:mode", mode);
    } catch {}
  try {
    history.replaceState(null, "", "#" + mode + (LIVE_DAY ? "" : "&date=" + key));
  } catch {
    try {
      location.hash = mode;
    } catch {}
  }
}

/** Start reacting to the game. Call once, at boot. */
export function startEffects(): void {
  subscribe((app, action) => {
    // finishing a live hole records the stats (a replay is a throwaway round and never does)
    if (action.type === "step" && app.game.phase === "finished" && !app.game.replay)
      dispatch({ type: "stats", stats: recordStats() });
    if (SAVED_AFTER.has(action.type)) persist();
    if (action.type === "load") rememberMode(app.game.mode);
  });
}
