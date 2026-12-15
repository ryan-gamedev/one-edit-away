import { need, nth } from "../domain";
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
import { defineVoices, letterPitch, SC } from "./voices";
import { SOUND, type CueOptions, type Kit, type NoiseOpts, type Tier, type ToneOpts, type Voice } from "./sound-types";

export { SOUND };
export type { CueOptions, Kit, Tier, Voice };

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
  const bus = () => need(cur.bus, "audio bus"); // the gain node (and volume) the voice being built right now writes to
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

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
  defineVoices(voices, k);

  // ---- public ----
  function play(name: string, o: CueOptions = {}) {
    const fn = voices.get(name);
    if (!on || !armed || !fn || (typeof document !== "undefined" && document.hidden) || !init()) return;
    const now = ctx.currentTime;
    if (!o.delay) {
      // don't stack the same sound inside 18 ms, and shed load if a burst gets out of hand
      if (lastAt[name] && now - lastAt[name]! < 0.018) return;
      lastAt[name] = now;
      while (recent.length && now - nth(recent, 0) > 0.12) recent.shift();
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
