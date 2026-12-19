// A finished round as a short code for a share link, e.g. "c6-sasds" or "b6-sasds-m":
// mode, puzzle number, one letter per stroke (swap / add / drop), then optional flags. It holds no words.
import { editKind } from "./moves";
import type { Mode, Word } from "./types";

type Kind = ReturnType<typeof editKind>;

export interface SharedRound {
  mode: Mode;
  number: number;
  kinds: Kind[];
  mulligan: boolean;
  /** An archive play or a replay, so the preview never reads as the daily score. */
  practice: boolean;
}

/** Longer rounds don't get a link of their own: the drawing would be unreadable. */
export const MAX_SHARED_STROKES = 30;

const MODE_LETTER: Record<Mode, string> = { classic: "c", bunker: "b", back9: "n" };
const KIND_LETTER: Record<Kind, string> = { "~": "s", "+": "a", "-": "d" };
const LETTER_KIND: Record<string, Kind> = { s: "~", a: "+", d: "-" };

export const editKinds = (path: readonly Word[]): Kind[] => path.slice(1).map((w, i) => editKind(path[i] ?? w, w));

/** The code for `round`, or null if it can't be shared as a link. */
export function shareCode(round: SharedRound): string | null {
  const n = round.kinds.length;
  if (n < 1 || n > MAX_SHARED_STROKES || !Number.isInteger(round.number) || round.number < 1) return null;
  const flags = (round.mulligan ? "m" : "") + (round.practice ? "p" : "");
  const strokes = round.kinds.map((k) => KIND_LETTER[k]).join("");
  return `${MODE_LETTER[round.mode]}${round.number}-${strokes}${flags ? "-" + flags : ""}`;
}

/** The round in `code`, or null. Only canonical codes parse, so each round has exactly one address. */
export function parseShareCode(code: string): SharedRound | null {
  const m = /^([cbn])([1-9]\d{0,5})-([sad]+)(?:-(m|p|mp))?$/.exec(code);
  if (!m) return null;
  const [, mode, number = "", strokes = "", flags = ""] = m;
  if (strokes.length > MAX_SHARED_STROKES) return null;
  return {
    mode: mode === "n" ? "back9" : mode === "b" ? "bunker" : "classic",
    number: Number(number),
    kinds: [...strokes].map((c) => LETTER_KIND[c] ?? "~"),
    mulligan: flags.includes("m"),
    practice: flags.includes("p"),
  };
}
