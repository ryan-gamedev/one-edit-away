// Names and shapes shared by the sound library and its voices.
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

export interface ToneOpts {
  to?: number;
  dur?: number;
  type?: OscillatorType;
  g?: number;
  a?: number;
  send?: number;
  lp?: number;
}
export interface NoiseOpts {
  dur?: number;
  type?: BiquadFilterType;
  f?: number;
  to?: number;
  q?: number;
  g?: number;
  a?: number;
  send?: number;
}
export interface TierSpec {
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
