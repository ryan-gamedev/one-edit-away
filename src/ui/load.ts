// Getting the day's puzzle onto the board. The result is always a state change: `loaded` or `failed`.
import { puzzleFromRow, type Mode } from "../domain";
import { localSource as source } from "../puzzles/local-source";
import { dispatch, game } from "../state/game-store";
import { restore } from "../state/storage";
import { $, el } from "./dom";
import { showSkeleton } from "./mount";
import { arrive, holdSkeleton, retrying } from "./error-motion";

function loadRow(row: Parameters<typeof puzzleFromRow>[2], hole?: number): void {
  const g = game();
  if (g.phase !== "loading") return;
  const puzzle = puzzleFromRow(g.day, g.mode, row, hole);
  dispatch({ type: "loaded", puzzle, saved: restore(g.mode, puzzle) });
}

/** Say that today's puzzle could not be loaded, and offer another try. */
function showError(message: string, retry: () => void): void {
  const li = el("li", "load-error");
  li.setAttribute("role", "alert");
  const retryBtn = el("button", "retry", "Try again");
  retryBtn.type = "button";
  retryBtn.addEventListener("click", () => retrying(li, retry));
  li.append(el("p", "", "Couldn't load this puzzle."), el("small", "", message), retryBtn);
  $("hud").classList.remove("loading");
  const tiles = holdSkeleton();
  $("chain").replaceChildren(li);
  arrive(li, tiles);
}

/**
 * Make sure the game on screen has its puzzle, then call `then`. A pre-built puzzle is instant; a computed one shows a skeleton first.
 * If the source fails the game goes to its error state and `then` runs after a successful retry.
 */
export function ensureLoaded(then: () => void): void {
  const g = game();
  if (g.phase === "playing" || g.phase === "finished") return then();
  const hole = g.hole;
  if (g.phase === "error") {
    dispatch({ type: "load", mode: g.mode, day: g.day, ...(hole !== undefined ? { hole } : {}) });
    return ensureLoaded(then);
  }
  const row = source.peekRow(g.day, g.mode, hole);
  if (row) {
    loadRow(row, hole);
    return then();
  }
  showSkeleton();
  source.getPuzzleRow(g.day, g.mode, hole).then(
    (r) => {
      loadRow(r, hole);
      then();
    },
    (err: unknown) => {
      dispatch({ type: "failed", message: err instanceof Error ? err.message : String(err) });
      showError(err instanceof Error ? err.message : "Check your connection and try again.", () => ensureLoaded(then));
    },
  );
}

/** The mode whose game is being loaded. */
export const loadingMode = (): Mode => game().mode;
