// Things that happen because the game changed. Views never call these; they just dispatch.
import { rulesFor, type Action, type Mode } from "../domain";
import { dispatch, isReady, subscribe } from "./game-store";
import { LIVE_DAY, key } from "./launch";
import { markCaughtUp } from "./retention";
import { recordStats } from "./stats";
import { persist, rememberBack9Hole } from "./storage";

/** Actions after which the game on screen is worth saving. */
const SAVED_AFTER: ReadonlySet<Action["type"]> = new Set(["step", "stats", "restart", "undo"]);

/** Remember the mode and put it in the address (the hash is what the hosted viewer can pass back). */
function rememberMode(mode: Mode, hole?: number): void {
  if (mode === "back9") {
    const h = hole ?? (isReady() ? undefined : 1);
    if (h) rememberBack9Hole(h);
    const hash = "#back9" + (h ? "&hole=" + h : "");
    try {
      history.replaceState(null, "", hash);
    } catch {
      try {
        location.hash = hash.slice(1);
      } catch {}
    }
    return;
  }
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
    if (SAVED_AFTER.has(action.type)) persist();
    // finishing a live hole records the stats (a replay or the practice hole never does)
    if (action.type === "step" && app.game.phase === "finished" && !app.game.replay && !app.game.practice) {
      if (!LIVE_DAY && app.game.mode !== "back9") markCaughtUp(key, rulesFor(app.game.mode).code); // so catch-up moves on
      dispatch({ type: "stats", stats: recordStats() });
      if (app.game.mode !== "back9") persist();
    }
    if (action.type === "load" || (action.type === "loaded" && app.game.mode === "back9")) {
      const h = app.game.phase === "playing" || app.game.phase === "finished" ? app.game.puzzle.number : app.game.hole;
      rememberMode(app.game.mode, h);
    }
  });
}
