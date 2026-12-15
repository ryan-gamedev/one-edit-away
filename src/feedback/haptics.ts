// Haptic library: every vibration the game can make, by name. Same idea as sounds.js.
//
//   import { haptics, HAPTIC } from "./haptics";
//   haptics.play(HAPTIC.REJECT);
//
// The game fires cues (src/cues.js); the cue table picks the haptic. To change a feel, edit a pattern below or replace it from anywhere:
//
//   haptics.register(HAPTIC.REJECT, [30, 40, 30]);   // a navigator.vibrate pattern: ms on, ms off, ms on …
//
// Works through navigator.vibrate (Android browsers) and, best-effort, through the hidden-switch trick on iOS Safari 17.4+; everywhere else it quietly does nothing.

export const HAPTIC = Object.freeze({
  TICK: "tick", // a letter key
  LIGHT: "light", // a stroke lands, a control is armed or flipped
  MEDIUM: "medium", // restart, a quiet finish
  REJECT: "reject", // not a valid move
  CELEBRATE: "celebrate", // par or better
  CELEBRATE_SMALL: "celebrate.small", // bogey
});

type Pattern = number | number[] | (() => void);

export const haptics = (() => {
  let on = true,
    ios: HTMLLabelElement | null = null;
  // iPhone and iPad Safari have no navigator.vibrate. Since iOS 17.4 a toggled <input type="checkbox" switch> ticks the Taptic Engine,
  // so on touch devices without vibrate we click a hidden one: one tick per "on" segment of the pattern. Best-effort: it only fires
  // inside the tap that caused it, and each tick is the system's own, so the pattern's lengths are ignored.
  const tickIOS = () => {
    if (!ios) {
      ios = document.createElement("label");
      ios.setAttribute("aria-hidden", "true");
      ios.style.cssText = "position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      const i = document.createElement("input");
      i.type = "checkbox";
      i.setAttribute("switch", "");
      i.tabIndex = -1;
      ios.append(i);
      document.body.append(ios);
    }
    ios.click();
  };
  const buzz = (p: number | number[]) => {
    if (typeof navigator === "undefined") return;
    if (navigator.vibrate) return navigator.vibrate(p);
    if (typeof document === "undefined" || !(navigator.maxTouchPoints > 0)) return;
    let t = 0;
    (typeof p === "number" ? [p] : p).forEach((ms, i) => {
      if (i % 2 === 0) {
        t ? setTimeout(tickIOS, t) : tickIOS();
      }
      t += ms;
    });
  };
  const patterns = new Map<string, Pattern>([
    [HAPTIC.TICK, 5],
    [HAPTIC.LIGHT, 8],
    [HAPTIC.MEDIUM, 14],
    [HAPTIC.REJECT, [18, 30, 18]],
    [HAPTIC.CELEBRATE, [14, 40, 14, 40, 14, 40, 50]],
    [HAPTIC.CELEBRATE_SMALL, [12, 40, 24]],
  ]);
  return {
    play(name: string) {
      const p = patterns.get(name);
      if (!on || p == null) return;
      try {
        typeof p === "function" ? p() : buzz(p);
      } catch {}
    },
    /** Replace (or add) a haptic: a vibrate pattern (number or array), or a function that does its own thing. */
    register(name: string, pattern: Pattern) {
      patterns.set(name, pattern);
    },
    has: (name: string) => patterns.has(name),
    names: () => [...patterns.keys()],
    get enabled() {
      return on;
    },
    setEnabled(v: unknown) {
      on = !!v;
    },
  };
})();
