// Sound and haptics that follow the game. Views never decide these: a stroke, a restart or a mode change is an action,
// and what it should sound like is decided here. (Cues for input itself, such as a key press, stay with the input.)
import { editKind, currentWord, isLive, strokes, type Mode } from "../domain";
import { subscribe } from "../state/game-store";
import { cue, CUE, strokeCue } from "../feedback/cues";
import { hardMode } from "../state/hard-mode";

const MODE_CUE: Record<Mode, string> = {
  classic: CUE.MODE_CLASSIC,
  bunker: CUE.MODE_BUNKER,
  back9: CUE.MODE_BUNKER,
};

/** Start playing the game's sounds. Call once, at boot. */
export function startFeedback(): void {
  subscribe((app, action, prev) => {
    const g = app.game;
    switch (action.type) {
      case "step":
        if (!isLive(g) || !isLive(prev.game)) return;
        cue(strokeCue(editKind(currentWord(prev.game), currentWord(g))));
        if (g.phase === "finished")
          cue(CUE.HOLED_OUT, { delay: 0.09 }); // the ball drops in the cup, just after the stroke lands
        else if (!hardMode() && strokes(g) === g.puzzle.par + 1) cue(CUE.OVER_PAR, { delay: 0.12 }); // the stroke that goes past par
        break;
      case "restart":
      case "undo":
      case "replay":
        cue(CUE.RESTART_GO);
        break;
      case "load":
        if (prev.game.mode !== g.mode) cue(MODE_CUE[action.mode]);
        break;
      default:
    }
  });
}
