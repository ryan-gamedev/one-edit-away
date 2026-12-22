// What the game tells the outside world about how it is played. Pure: no network, storage or clock.
// Events carry counts and scores only. They never carry a word, a path or anything that identifies a person.
import type { Action, AppState, Live } from "./game";
import { isLive, strokes } from "./game";
import type { Mode, RejectReason } from "./types";

/** Every event the game can report. The server accepts exactly these (a test keeps the two lists in step). */
export const EVENT_NAMES = ["view", "first_stroke", "finish", "undo", "restart", "replay", "share", "reject"] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export interface GameEvent {
  e: EventName;
  mode: Mode;
  /** Puzzle number (hole #). */
  n: number;
  /** A live daily round; false for an archive day. */
  live: boolean;
  /** `finish` only: strokes taken, the hole's par, and mulligans used. */
  strokes?: number;
  par?: number;
  tb?: number;
  /** `reject` only: why a submitted word was refused. Never the word itself. */
  why?: RejectReason;
}

/** The event for `name` happening in game `g`. `liveDay` is whether the page follows today's date (not an archive link). */
export function gameEvent(name: EventName, g: Live, liveDay: boolean): GameEvent {
  const ev: GameEvent = { e: name, mode: g.mode, n: g.puzzle.number, live: liveDay };
  if (name === "finish") {
    ev.strokes = strokes(g);
    ev.par = g.puzzle.par;
    ev.tb = g.round.tb;
  }
  return ev;
}

/** The event for a submitted word being refused, or none during a replay or the practice hole. */
export function rejectEvents(why: RejectReason, g: Live, liveDay: boolean): GameEvent[] {
  return g.replay || g.practice ? [] : [{ ...gameEvent("reject", g, liveDay), why }];
}

/** The events one dispatched action causes (usually none). Replays report only `replay`; the practice hole, nothing. */
export function eventsFor(next: AppState, action: Action, prev: AppState, liveDay: boolean): GameEvent[] {
  const g = next.game;
  if (!isLive(g) || g.practice) return [];
  const at = (name: EventName): GameEvent[] => [gameEvent(name, g, liveDay)];
  switch (action.type) {
    case "loaded":
      return at("view");
    case "step":
      if (g.replay) return [];
      if (g.phase === "finished") return at("finish");
      return strokes(g) === 1 ? at("first_stroke") : [];
    case "undo":
    case "restart":
      return g.replay || !isLive(prev.game) ? [] : at(action.type);
    case "replay":
      return at("replay");
    default:
      return [];
  }
}
