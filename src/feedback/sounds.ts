// Sound library: every sound the game can make, by name. Synthesized with Web Audio, so there are no files to load.
//
//   import { sounds, SOUND } from "./sounds";
//   sounds.play(SOUND.TILE_PLACE, { letter: "a" });
//
// The game never calls this directly: it fires *cues* (src/feedback/cues.ts), and the cue table picks the sound. To change how
// something sounds, either edit its voice here, or replace it from anywhere without touching the game:
//
//   sounds.register(SOUND.CUP, (t, o, k) => { ...build it from k.tone / k.noise / k.tok / k.bell, starting at time t... });
//   sounds.registerSample(SOUND.CUP, "audio/cup.mp3", { gain: .8 });   // or play a recorded file
//
// play() options (all optional): v = volume 0-1 for this one play, delay = seconds from now. Anything else is passed to the voice
// (letter, tier, i, n …). Nothing plays until the player's first tap or key (browsers block audio before that), when the context is unlocked.
// The bundler concatenates modules into one scope, so internals live inside the closure below.

export const SOUND = Object.freeze({
  TILE_PLACE: "tile.place",
  TILE_SWAP: "tile.swap",
  TILE_LIFT: "tile.lift",
  TILE_SWEEP: "tile.sweep",
  CARET: "caret",
  SOFT_STOP: "soft.stop",
  READY: "ready",
  REJECT: "reject",
  REJECT_LOCK: "reject.lock",
  STROKE_SWAP: "stroke.swap",
  STROKE_ADD: "stroke.add",
  STROKE_REMOVE: "stroke.remove",
  OVER_PAR: "par.over",
  CUP: "cup",
  WIN_NOTE: "win.note",
  CONFETTI: "confetti",
  STAMP: "stamp",
  FOIL: "foil",
  COUNT: "count",
  STREAK: "streak",
  CARD_OPEN: "card.open",
  CARD_CLOSE: "card.close",
  PAGE_NEXT: "page.next",
  PAGE_BACK: "page.back",
  TAP: "tap",
  SHARE_OK: "share.ok",
  THEME_DARK: "theme.dark",
  THEME_LIGHT: "theme.light",
  MODE_CLASSIC: "mode.classic",
  MODE_BUNKER: "mode.bunker",
  RESTART_ARM: "restart.arm",
  RESTART_GO: "restart.go",
});

export type Tier = "birdie" | "par" | "bogey" | "rough";

/** Options for `sounds.play` / `cue()`: v = volume 0-1, delay = seconds; the rest is handed to the voice. */
export interface CueOptions {
  v?: number;
  delay?: number;
  letter?: string;
  tier?: Tier;
  i?: number;
  n?: number;
  best?: boolean;
}

interface ToneOpts {
  to?: number;
  dur?: number;
  type?: OscillatorType;
  g?: number;
  a?: number;
  send?: number;
  lp?: number;
}
interface NoiseOpts {
  dur?: number;
  type?: BiquadFilterType;
  f?: number;
  to?: number;
  q?: number;
  g?: number;
  a?: number;
  send?: number;
}
interface TierSpec {
  end: number;
  v: number;
  dur: number;
  extra: "chord" | "settle" | null;
  conf: number;
  glint: number;
  n?: number;
}

/** The toolkit handed to every voice, so a replacement voice can reuse the building blocks. */
export interface Kit {
  readonly ctx: AudioContext;
  readonly out: GainNode;
  tone(t: number, f: number, o?: ToneOpts): void;
  noise(t: number, o?: NoiseOpts): void;
  tok(t: number, o?: { p?: number; v?: number }): void;
  bell(t: number, f: number, o?: { g?: number; dur?: number; send?: number }): void;
  SC: number[];
  rand(a: number, b: number): number;
  voice(name: string): Voice | undefined;
}
/** A voice: start time on the audio clock, the play() options, and the toolkit. */
export type Voice = (t: number, o: CueOptions, k: Kit) => void;

export const sounds = (() => {
  const STORE = "oea:sound";
  // ctx/out/verb/noiseBuf are assigned by init(); voices only ever run after it succeeds.
  let ctx!: AudioContext, out!: GainNode, verb!: ConvolverNode, noiseBuf!: AudioBuffer;
  let on = true,
    vol = 0.7;
  let armed = typeof addEventListener !== "function"; // false until the first tap or key: before that, sounds are dropped, not queued
  try {
    on = localStorage.getItem(STORE) !== "0";
  } catch {}
  const voices = new Map<string, Voice>(),
    cache = new Map<string, AudioBuffer | null>(),
    lastAt: Record<string, number> = {},
    recent: number[] = [];
  let cur: { bus: GainNode | null; v: number } = { bus: null, v: 1 };
  const bus = () => cur.bus as GainNode; // the gain node (and volume) the voice being built right now writes to
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const letterPitch = (c: string) => 0.92 + ((((c.toLowerCase().charCodeAt(0) - 97) % 9) + 9) % 9) * 0.02; // a-z spread over ±8%

  function init() {
    if (ctx) {
      if (ctx.state === "suspended") void ctx.resume?.();
      return true;
    }
    const AC =
      typeof window !== "undefined" &&
      (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 3;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    out = ctx.createGain();
    out.gain.value = vol;
    out.connect(comp);
    comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = Math.floor(ctx.sampleRate * 0.9),
      imp = ctx.createBuffer(2, len, ctx.sampleRate); // a small room: decaying noise
    for (let c = 0; c < 2; c++) {
      const ch = imp.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb = ctx.createConvolver();
    verb.buffer = imp;
    const vg = ctx.createGain();
    vg.gain.value = 0.5;
    verb.connect(vg);
    vg.connect(out);
    return true;
  }

  // ---- building blocks (handed to voices as `k`, so a replacement voice can reuse them) ----
  function tone(t: number, f: number, o: ToneOpts = {}) {
    // a decaying oscillator; `to` glides the pitch, `send` feeds the room reverb
    const { to, dur = 0.1, type = "sine", g = 0.3, a = 0.002, send = 0, lp } = o;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(e);
    let tail = e;
    if (lp) {
      const l = ctx.createBiquadFilter();
      l.type = "lowpass";
      l.frequency.value = lp;
      e.connect(l);
      tail = l;
    }
    tail.connect(bus());
    if (send) {
      const s = ctx.createGain();
      s.gain.value = send * cur.v;
      tail.connect(s);
      s.connect(verb);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  function noise(t: number, o: NoiseOpts = {}) {
    // a filtered burst of noise: clicks, air, grains
    const { dur = 0.05, type = "bandpass", f = 2000, to, q = 1, g = 0.2, a = 0.002, send = 0 } = o;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    fl.Q.value = q;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(e);
    e.connect(bus());
    if (send) {
      const x = ctx.createGain();
      x.gain.value = send * cur.v;
      e.connect(x);
      x.connect(verb);
    }
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }
  const tok = (t: number, { p = 1, v = 1 }: { p?: number; v?: number } = {}) => {
    // a wooden tile set on a board; p = pitch, v = relative loudness
    const r = rand(0.97, 1.03) * p; // a few percent of random pitch, so repeats never sound looped
    tone(t, 360 * r, { to: 230 * r, dur: 0.07, g: 0.38 * v, type: "triangle", lp: 2400 });
    tone(t, 150 * r, { to: 95 * r, dur: 0.09, g: 0.3 * v });
    noise(t, { dur: 0.018, f: 3200 * r, q: 1.4, g: 0.3 * v });
  };
  const bell = (
    t: number,
    f: number,
    { g = 0.2, dur = 0.6, send = 0.3 }: { g?: number; dur?: number; send?: number } = {},
  ) => {
    // a plucked kalimba tine
    tone(t, f, { dur, g, a: 0.003, send });
    tone(t, f * 2, { dur: dur * 0.45, g: g * 0.28, a: 0.002 });
    tone(t, f * 4.1, { dur: dur * 0.12, g: g * 0.18, a: 0.001 });
  };
  // D major pentatonic (D E F# A B): every pitched sound lives here, so overlapping sounds never clash.   A3 B3 D4 E4 F#4 A4 B4 D5 E5 F#5 A5 B5 D6 E6
  const SC: number[] = [
    220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51,
  ];
  // The win run: one note per tile, climbing. `end` = scale degree it lands on; `n` caps the notes (double bogey or worse is just two).
  const sc = (i: number) => SC[i] as number;
  const TIER: Record<Tier, TierSpec> = {
    birdie: { end: 12, v: 1, dur: 0.9, extra: "chord", conf: 1, glint: 1 },
    par: { end: 10, v: 0.9, dur: 0.75, extra: "settle", conf: 1, glint: 0.5 },
    bogey: { end: 7, v: 0.7, dur: 0.5, extra: null, conf: 0.5, glint: 0 },
    rough: { end: 7, v: 0.55, dur: 0.4, extra: null, conf: 0, glint: 0, n: 2 },
  };

  // ---- the voices. Each is (t, o, k): start time on the audio clock, the play() options, and the toolkit. ----
  const k: Kit = {
    get ctx() {
      return ctx;
    },
    get out() {
      return bus();
    },
    tone,
    noise,
    tok,
    bell,
    SC,
    rand,
    voice: (n: string) => voices.get(n),
  };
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

  // ---- public ----
  function play(name: string, o: CueOptions = {}) {
    const fn = voices.get(name);
    if (!on || !armed || !fn || (typeof document !== "undefined" && document.hidden) || !init()) return;
    const now = ctx.currentTime;
    if (!o.delay) {
      // don't stack the same sound inside 18 ms, and shed load if a burst gets out of hand
      if (lastAt[name] && now - (lastAt[name] as number) < 0.018) return;
      lastAt[name] = now;
      while (recent.length && now - (recent[0] as number) > 0.12) recent.shift();
      if (recent.length > 14) return;
      recent.push(now);
    }
    const g = ctx.createGain();
    g.gain.value = o.v ?? 1;
    g.connect(out);
    cur = { bus: g, v: o.v ?? 1 };
    try {
      fn(now + 0.01 + (o.delay || 0), o, k);
    } catch (e) {
      console.warn("sound failed:", name, e);
    }
    cur = { bus: null, v: 1 };
  }
  /** Replace (or add) a sound: fn(t, options, kit). */
  function register(name: string, fn: Voice) {
    voices.set(name, fn);
  }
  /** Replace a sound with a recorded file (any format the browser decodes). It loads on first use; until then the old sound plays. */
  function registerSample(name: string, url: string, { gain = 1 }: { gain?: number } = {}) {
    const synth = voices.get(name);
    voices.set(name, (t, o, kit) => {
      const hit = cache.get(url);
      if (hit instanceof AudioBuffer) {
        const s = ctx.createBufferSource(),
          g = ctx.createGain();
        s.buffer = hit;
        g.gain.value = gain;
        s.playbackRate.value = o.letter ? letterPitch(o.letter) : rand(0.98, 1.02);
        s.connect(g);
        g.connect(bus());
        s.start(t);
        return;
      }
      synth?.(t, o, kit);
      if (!cache.has(url)) {
        cache.set(url, null);
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b))
          .then(
            (b) => cache.set(url, b),
            () => cache.delete(url),
          );
      }
    });
  }
  // The first tap or key unlocks audio (browsers refuse to start it any earlier).
  if (typeof addEventListener === "function") {
    const unlock = () => {
      armed = true;
      init();
      removeEventListener("pointerdown", unlock, true);
      removeEventListener("keydown", unlock, true);
    };
    addEventListener("pointerdown", unlock, true);
    addEventListener("keydown", unlock, true);
    document.addEventListener("visibilitychange", () => {
      if (!ctx) return;
      document.hidden ? ctx.suspend?.() : ctx.resume?.();
    });
  }
  return {
    play,
    register,
    registerSample,
    has: (name: string) => voices.has(name),
    names: () => [...voices.keys()],
    get enabled() {
      return on;
    },
    setEnabled(v: unknown) {
      on = !!v;
      try {
        localStorage.setItem(STORE, on ? "1" : "0");
      } catch {}
    },
    setVolume(v: number) {
      vol = Math.max(0, Math.min(1, v));
      if (out) out.gain.value = vol;
    },
  };
})();
