// Cues: the one place that says what the game *feels* like. The game fires a cue by event name; this table decides which sound and which
// haptic go with it. Neither sounds.js nor haptics.js knows about game events, and main.js knows nothing about sounds or vibration.
//
//   import { cue, CUE } from "./cues";
//   cue(CUE.TILE_PLACE, { letter: "a" });
//
// To retune the game, change a row here (point an event at a different SOUND / HAPTIC), or re-register a sound or haptic by name.
// Set `sound` / `haptic` to a name, to a function of the cue's options returning a name (or null), or leave it out for none.
// Options go through to the sound, so `v` (volume 0-1) and `delay` (seconds) work on any cue.

import { sounds, SOUND, type CueOptions } from "./sounds";
import { haptics, HAPTIC } from "./haptics";

export const CUE = Object.freeze({
  // typing
  TILE_PLACE: "tile.place",
  TILE_REPLACE: "tile.replace",
  TILE_REMOVE: "tile.remove",
  TILE_REPEAT: "tile.repeat",
  ROW_CLEAR: "row.clear",
  CARET_MOVE: "caret.move",
  ROW_FULL: "row.full",
  KEY_REJECTED: "key.rejected",
  // checking a move
  MOVE_READY: "move.ready",
  MOVE_REJECTED: "move.rejected",
  MOVE_REJECTED_LOCK: "move.rejected.lock",
  // strokes and the finish
  STROKE_SWAP: "stroke.swap",
  STROKE_ADD: "stroke.add",
  STROKE_REMOVE: "stroke.remove",
  OVER_PAR: "stroke.overpar",
  HOLED_OUT: "hole.out",
  WIN_NOTE: "win.note",
  CELEBRATE: "win.celebrate",
  CONFETTI: "win.confetti",
  // scorecard
  RESULT_STAMP: "result.stamp",
  RESULT_GLINT: "result.glint",
  RESULT_TICK: "result.tick",
  RESULT_STREAK: "result.streak",
  SHARE_TAP: "share.tap",
  SHARE_OK: "share.ok",
  SHARE_FAIL: "share.fail",
  // chrome
  DIALOG_OPEN: "dialog.open",
  DIALOG_CLOSE: "dialog.close",
  PAGE_NEXT: "page.next",
  PAGE_BACK: "page.back",
  MODE_CLASSIC: "mode.classic",
  MODE_BUNKER: "mode.bunker",
  THEME_DARK: "theme.dark",
  THEME_LIGHT: "theme.light",
  SOUND_ON: "sound.on",
  RESTART_ARM: "restart.arm",
  RESTART_GO: "restart.go",
});

// o.tier is "birdie" | "par" | "bogey" | "rough" where a score matters.
const grade = (o: CueOptions) =>
  o.tier === "birdie" || o.tier === "par"
    ? HAPTIC.CELEBRATE
    : o.tier === "bogey"
      ? HAPTIC.CELEBRATE_SMALL
      : HAPTIC.MEDIUM;

export interface CueRow {
  sound?: string | ((o: CueOptions) => string | null);
  haptic?: string | ((o: CueOptions) => string | null);
}
export const CUES: Record<string, CueRow> = {
  [CUE.TILE_PLACE]: { sound: SOUND.TILE_PLACE, haptic: HAPTIC.TICK },
  [CUE.TILE_REPLACE]: { sound: SOUND.TILE_SWAP, haptic: HAPTIC.TICK },
  [CUE.TILE_REMOVE]: { sound: SOUND.TILE_LIFT, haptic: HAPTIC.TICK },
  [CUE.TILE_REPEAT]: { sound: SOUND.TILE_LIFT }, // held backspace: lighter, no buzz (the caller passes v)
  [CUE.ROW_CLEAR]: { sound: SOUND.TILE_SWEEP },
  [CUE.CARET_MOVE]: { sound: SOUND.CARET },
  [CUE.ROW_FULL]: { sound: SOUND.SOFT_STOP, haptic: HAPTIC.TICK },
  [CUE.KEY_REJECTED]: { sound: SOUND.SOFT_STOP },

  [CUE.MOVE_READY]: { sound: SOUND.READY },
  [CUE.MOVE_REJECTED]: { sound: SOUND.REJECT, haptic: HAPTIC.REJECT },
  [CUE.MOVE_REJECTED_LOCK]: { sound: SOUND.REJECT_LOCK, haptic: HAPTIC.REJECT },

  [CUE.STROKE_SWAP]: { sound: SOUND.STROKE_SWAP, haptic: HAPTIC.LIGHT },
  [CUE.STROKE_ADD]: { sound: SOUND.STROKE_ADD, haptic: HAPTIC.LIGHT },
  [CUE.STROKE_REMOVE]: { sound: SOUND.STROKE_REMOVE, haptic: HAPTIC.LIGHT },
  [CUE.OVER_PAR]: { sound: SOUND.OVER_PAR },
  [CUE.HOLED_OUT]: { sound: SOUND.CUP },
  [CUE.WIN_NOTE]: { sound: SOUND.WIN_NOTE }, // once per tile as the wave passes; options: tier, i, n
  [CUE.CELEBRATE]: { haptic: grade }, // the finish, felt once (the sounds are WIN_NOTE / CONFETTI)
  [CUE.CONFETTI]: { sound: SOUND.CONFETTI },

  [CUE.RESULT_STAMP]: { sound: SOUND.STAMP },
  [CUE.RESULT_GLINT]: { sound: SOUND.FOIL },
  [CUE.RESULT_TICK]: { sound: SOUND.COUNT },
  [CUE.RESULT_STREAK]: { sound: SOUND.STREAK },
  [CUE.SHARE_TAP]: { sound: SOUND.TAP },
  [CUE.SHARE_OK]: { sound: SOUND.SHARE_OK },
  [CUE.SHARE_FAIL]: { sound: SOUND.REJECT },

  [CUE.DIALOG_OPEN]: { sound: SOUND.CARD_OPEN },
  [CUE.DIALOG_CLOSE]: { sound: SOUND.CARD_CLOSE },
  [CUE.PAGE_NEXT]: { sound: SOUND.PAGE_NEXT },
  [CUE.PAGE_BACK]: { sound: SOUND.PAGE_BACK },
  [CUE.MODE_CLASSIC]: { sound: SOUND.MODE_CLASSIC },
  [CUE.MODE_BUNKER]: { sound: SOUND.MODE_BUNKER },
  [CUE.THEME_DARK]: { sound: SOUND.THEME_DARK, haptic: HAPTIC.LIGHT },
  [CUE.THEME_LIGHT]: { sound: SOUND.THEME_LIGHT, haptic: HAPTIC.LIGHT },
  [CUE.SOUND_ON]: { sound: SOUND.TAP, haptic: HAPTIC.LIGHT },
  [CUE.RESTART_ARM]: { sound: SOUND.RESTART_ARM, haptic: HAPTIC.LIGHT },
  [CUE.RESTART_GO]: { sound: SOUND.RESTART_GO, haptic: HAPTIC.MEDIUM },
};

const STROKE_CUE = { "~": CUE.STROKE_SWAP, "+": CUE.STROKE_ADD, "-": CUE.STROKE_REMOVE } as const;

/** The cue for each kind of edit (swap, add, remove). */
export const strokeCue = (kind: "~" | "+" | "-"): string => STROKE_CUE[kind];

/** Fire a cue: its sound and its haptic. Unknown names do nothing. */
export function cue(name: string, opts: CueOptions = {}): void {
  const c = CUES[name];
  if (!c) return;
  const s = typeof c.sound === "function" ? c.sound(opts) : c.sound;
  const h = typeof c.haptic === "function" ? c.haptic(opts) : c.haptic;
  if (s) sounds.play(s, opts);
  if (h) haptics.play(h);
}
