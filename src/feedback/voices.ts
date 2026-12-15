// The voices: one synthesized sound per name. Each is (t, o, k): start time on the audio clock, the play() options, the toolkit.
import { nth } from "../domain";
import { SOUND, type Kit, type Tier, type TierSpec, type Voice } from "./sound-types";

export const letterPitch = (c: string) => 0.92 + ((((c.toLowerCase().charCodeAt(0) - 97) % 9) + 9) % 9) * 0.02; // a-z spread over ±8%

// D major pentatonic (D E F# A B): every pitched sound lives here, so overlapping sounds never clash.   A3 B3 D4 E4 F#4 A4 B4 D5 E5 F#5 A5 B5 D6 E6
export const SC: number[] = [
  220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51,
];
// The win run: one note per tile, climbing. `end` = scale degree it lands on; `n` caps the notes (double bogey or worse is just two).
const sc = (i: number) => nth(SC, i);
const TIER: Record<Tier, TierSpec> = {
  birdie: { end: 12, v: 1, dur: 0.9, extra: "chord", conf: 1, glint: 1 },
  par: { end: 10, v: 0.9, dur: 0.75, extra: "settle", conf: 1, glint: 0.5 },
  bogey: { end: 7, v: 0.7, dur: 0.5, extra: null, conf: 0.5, glint: 0 },
  rough: { end: 7, v: 0.55, dur: 0.4, extra: null, conf: 0, glint: 0, n: 2 },
};

export function defineVoices(voices: Map<string, Voice>, k: Kit): void {
  const { tone, noise, tok, bell, rand } = k;
  const def = (name: string, fn: Voice) => voices.set(name, fn);

  def(SOUND.TILE_PLACE, (t, o) => tok(t, { p: o.letter ? letterPitch(o.letter) : 1 }));
  def(SOUND.TILE_SWAP, (t) => {
    tok(t, { p: 1.18, v: 0.8 });
    noise(t + 0.02, { dur: 0.02, f: 5200, q: 2, g: 0.12 });
  });
  def(SOUND.TILE_LIFT, (t) => {
    tone(t, 230, { to: 150, dur: 0.07, g: 0.26, type: "triangle", lp: 1800 });
    noise(t, { dur: 0.07, f: 3800, to: 1400, q: 0.9, g: 0.14 });
  });
  def(SOUND.TILE_SWEEP, (t, o) => {
    const n = o.n ?? 5;
    for (let i = 0; i < n; i++) tok(t + i * 0.032 + rand(0, 0.01), { p: rand(0.9, 1.1), v: 0.7 - i * 0.06 });
    noise(t, { dur: 0.2, f: 3000, to: 1200, q: 0.6, g: 0.08 });
  });
  def(SOUND.CARET, (t) => {
    noise(t, { dur: 0.012, f: 4200, q: 2, g: 0.1 });
    tone(t, 1300, { dur: 0.02, g: 0.05 });
  });
  def(SOUND.SOFT_STOP, (t) => {
    tone(t, 170, { to: 130, dur: 0.09, g: 0.3, type: "triangle", lp: 900 });
    noise(t, { dur: 0.015, f: 1500, q: 1, g: 0.12 });
  });
  def(SOUND.READY, (t) => {
    bell(t, sc(9), { g: 0.13, dur: 0.28 });
    bell(t + 0.07, sc(10), { g: 0.15, dur: 0.4 });
  });
  def(SOUND.REJECT, (t) =>
    [0, 0.095].forEach((d, i) => {
      tone(t + d, i ? 150 : 185, { to: i ? 118 : 150, dur: 0.1, g: 0.34, type: "triangle", lp: 800 });
      noise(t + d, { dur: 0.015, f: 1200, q: 1, g: 0.12 });
    }),
  );
  def(SOUND.REJECT_LOCK, (t) => {
    tone(t, 120, { to: 70, dur: 0.16, g: 0.42, type: "triangle", lp: 700 });
    noise(t, { dur: 0.2, type: "lowpass", f: 1100, to: 300, q: 0.5, g: 0.26 });
    tone(t + 0.11, 105, { to: 70, dur: 0.12, g: 0.22, lp: 600 });
  });
  def(SOUND.STROKE_SWAP, (t) => {
    tok(t, { p: 1.05 });
    tok(t + 0.028, { p: 1.35, v: 0.55 });
    tone(t + 0.06, 1100, { dur: 0.05, g: 0.05 });
  });
  def(SOUND.STROKE_ADD, (t) => {
    noise(t, { dur: 0.09, f: 900, to: 2600, q: 1.1, g: 0.13 });
    tok(t + 0.07, { p: 1.1, v: 0.95 });
  });
  def(SOUND.STROKE_REMOVE, (t) => {
    tok(t, { p: 0.82, v: 0.9 });
    noise(t + 0.26, { dur: 0.13, f: 2600, to: 800, q: 1, g: 0.14 });
    tok(t + 0.4, { p: 0.9, v: 0.55 });
  }); // follows the 450 ms gap animation
  def(SOUND.OVER_PAR, (t) => {
    tone(t, 147, { dur: 0.45, g: 0.22, a: 0.01, send: 0.2 });
    tone(t, 294, { dur: 0.3, g: 0.06, a: 0.01 });
  });
  def(SOUND.CUP, (t) => {
    // a ball dropping into the hole: hollow plunk, then a tiny rattle
    tone(t, 300, { to: 120, dur: 0.16, g: 0.4, lp: 1200 });
    noise(t, { dur: 0.12, f: 520, q: 9, g: 0.3 });
    tone(t + 0.02, 520, { dur: 0.22, g: 0.08, send: 0.4 });
    noise(t + 0.13, { dur: 0.012, f: 5200, q: 3, g: 0.13 });
    noise(t + 0.17, { dur: 0.012, f: 4300, q: 3, g: 0.09 });
  });
  def(SOUND.WIN_NOTE, (t, o) => {
    // options: tier, i (this tile's index), n (tiles in the word)
    const T = TIER[o.tier ?? "par"],
      count = T.n ?? o.n ?? 4,
      i = o.i ?? 0;
    if (i >= count) return;
    bell(t, sc(T.end - (count - 1 - i) * (T.n ? 2 : 1)), { g: 0.2 * T.v, dur: T.dur });
    if (i === count - 1) {
      if (T.extra === "chord")
        [sc(7), sc(10), sc(12)].forEach((f, j) => bell(t + 0.09 + j * 0.02, f, { g: 0.09, dur: 1.3, send: 0.5 }));
      if (T.extra === "settle") bell(t + 0.13, sc(2), { g: 0.12, dur: 1, send: 0.4 });
    }
  });
  def(SOUND.CONFETTI, (t, o) => {
    // paper flutter; full for par or better, half for bogey, none beyond
    const s = TIER[o.tier ?? "par"].conf;
    if (!s) return;
    const n = s < 1 ? 6 : 12;
    for (let i = 0; i < n; i++)
      noise(t + i * rand(0.025, 0.05) + rand(0, 0.02), {
        dur: rand(0.05, 0.12),
        f: rand(4500, 8500),
        to: rand(2000, 3500),
        q: 0.7,
        g: rand(0.03, 0.07) * s,
        send: 0.15,
      });
    noise(t, { dur: 0.35, f: 4000, to: 1500, q: 0.4, g: 0.05 * s });
  });
  def(SOUND.STAMP, (t) => {
    tone(t, 120, { to: 55, dur: 0.16, g: 0.5 });
    noise(t, { dur: 0.04, type: "lowpass", f: 1600, q: 0.5, g: 0.22 });
    tone(t + 0.01, 300, { to: 200, dur: 0.06, g: 0.1, type: "triangle" });
  });
  def(SOUND.FOIL, (t, o) => {
    // the glint across the verdict: birdie full, par half, none beyond
    const s = TIER[o.tier ?? "birdie"].glint;
    if (!s) return;
    [2349, 3136, 3951].forEach((f, i) => tone(t + i * 0.06, f, { dur: 0.5, g: 0.045 * s, a: 0.01, send: 0.5 }));
    noise(t, { dur: 0.5, type: "highpass", f: 7000, q: 0.5, g: 0.02 * s, a: 0.1 });
  });
  def(SOUND.COUNT, (t, o) => tone(t, 1200 * (1 + (o.i || 0) * 0.06), { dur: 0.02, g: 0.05 }));
  def(SOUND.STREAK, (t, o) => {
    bell(t, sc(7), { g: 0.16, dur: 0.9 });
    bell(t + 0.09, sc(10), { g: 0.14, dur: 1 });
    if (o.best) bell(t + 0.2, sc(13), { g: 0.1, dur: 0.9 });
  });
  def(SOUND.CARD_OPEN, (t) => {
    noise(t, { dur: 0.17, f: 500, to: 1800, q: 0.8, g: 0.12 });
    tok(t + 0.15, { p: 0.9, v: 0.45 });
  });
  def(SOUND.CARD_CLOSE, (t) => noise(t, { dur: 0.11, f: 1700, to: 450, q: 0.8, g: 0.08 }));
  def(SOUND.PAGE_NEXT, (t) => noise(t, { dur: 0.07, f: 2200, to: 3600, q: 1.2, g: 0.1 }));
  def(SOUND.PAGE_BACK, (t) => noise(t, { dur: 0.07, f: 3600, to: 2200, q: 1.2, g: 0.1 }));
  def(SOUND.TAP, (t) => {
    noise(t, { dur: 0.014, f: 3600, q: 1.6, g: 0.12 });
    tone(t, 900, { to: 700, dur: 0.03, g: 0.06, type: "triangle" });
  });
  def(SOUND.SHARE_OK, (t) => bell(t, sc(10), { g: 0.16, dur: 0.5 }));
  def(SOUND.THEME_DARK, (t) => {
    tone(t, 520, { to: 320, dur: 0.05, g: 0.25, type: "triangle" });
    noise(t, { dur: 0.012, f: 3000, q: 2, g: 0.15 });
  });
  def(SOUND.THEME_LIGHT, (t) => {
    tone(t, 700, { to: 980, dur: 0.05, g: 0.22, type: "triangle" });
    noise(t, { dur: 0.012, f: 4200, q: 2, g: 0.15 });
  });
  def(SOUND.MODE_CLASSIC, (t) => {
    noise(t, { dur: 0.14, f: 1200, to: 2200, q: 1, g: 0.07 });
    tok(t + 0.2, { p: 1.1, v: 0.5 });
  });
  def(SOUND.MODE_BUNKER, (t) => {
    // the same slide, but with sand
    for (let i = 0; i < 14; i++)
      noise(t + rand(0, 0.2), { dur: 0.02, f: rand(3500, 7000), q: 0.8, g: rand(0.03, 0.07) });
    noise(t, { dur: 0.22, type: "lowpass", f: 1400, to: 400, q: 0.5, g: 0.07 });
    tok(t + 0.22, { p: 0.78, v: 0.45 });
  });
  def(SOUND.RESTART_ARM, (t) => {
    tok(t, { p: 1.5, v: 0.35 });
    tok(t + 0.07, { p: 1.8, v: 0.4 });
  });
  def(SOUND.RESTART_GO, (t) => {
    voices.get(SOUND.TILE_SWEEP)?.(t, { n: 7 }, k);
    [0.95, 1.05, 1.18].forEach((p, i) => tok(t + 0.34 + i * 0.07, { p, v: 0.6 }));
  });
}
