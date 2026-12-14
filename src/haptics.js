// Haptic library: every vibration the game can make, by name. Same idea as sounds.js.
//
//   import { haptics, HAPTIC } from "./haptics.js";
//   haptics.play(HAPTIC.REJECT);
//
// The game fires cues (src/cues.js); the cue table picks the haptic. To change a feel, edit a pattern below or replace it from anywhere:
//
//   haptics.register(HAPTIC.REJECT, [30, 40, 30]);   // a navigator.vibrate pattern: ms on, ms off, ms on …
//
// Works wherever navigator.vibrate does (Android browsers); everywhere else it quietly does nothing.

export const HAPTIC = Object.freeze({
  TICK: "tick",                       // a letter key
  LIGHT: "light",                     // a stroke lands, a control is armed or flipped
  MEDIUM: "medium",                   // restart, a quiet finish
  REJECT: "reject",                   // not a valid move
  CELEBRATE: "celebrate",             // par or better
  CELEBRATE_SMALL: "celebrate.small", // bogey
});

export const haptics = (() => {
  let on = true;
  const patterns = new Map([
    [HAPTIC.TICK, 5],
    [HAPTIC.LIGHT, 8],
    [HAPTIC.MEDIUM, 14],
    [HAPTIC.REJECT, [18, 30, 18]],
    [HAPTIC.CELEBRATE, [14, 40, 14, 40, 14, 40, 50]],
    [HAPTIC.CELEBRATE_SMALL, [12, 40, 24]],
  ]);
  return {
    play(name) {
      const p = patterns.get(name);
      if (!on || p == null) return;
      try { (typeof p === "function" ? p() : navigator.vibrate?.(p)); } catch {}
    },
    /** Replace (or add) a haptic: a vibrate pattern (number or array), or a function that does its own thing. */
    register(name, pattern) { patterns.set(name, pattern); },
    has: name => patterns.has(name),
    names: () => [...patterns.keys()],
    get enabled() { return on; },
    setEnabled(v) { on = !!v; },
  };
})();
