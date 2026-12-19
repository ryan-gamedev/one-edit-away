// Anonymous play events: what happened (counts and scores), never which words. See docs/BACKEND.md.
// Off unless a build sets VITE_TELEMETRY_URL, and off for anyone who switches it off in Settings or sends Do Not Track.
// Sending never affects play: events are queued, posted in small batches, and every failure is swallowed.
import { eventsFor, gameEvent, rejectEvents, type EventName, type RejectReason } from "../domain";
import { isReady, live, subscribe } from "./game-store";
import { LIVE_DAY, NO_SAVE } from "./launch";
import { createOutbox } from "./outbox";
import { load, save } from "./storage";

const OPT_OUT_KEY = "oea:telemetry";
const ID_KEY = "oea:pid";

// ---- the browser wiring ----

/** Do Not Track and Global Privacy Control both mean no. */
const browserSaysNo = (): boolean =>
  navigator.doNotTrack === "1" ||
  (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

/** On unless switched off in Settings. */
export const telemetryOn = (): boolean => load<string | null>(OPT_OUT_KEY, null) !== "off";
export function setTelemetry(on: boolean): void {
  save(OPT_OUT_KEY, on ? "on" : "off");
}
/** May anything be sent or fetched at all: a server is configured, the player has not opted out, no Do Not Track. */
export const telemetryAllowed = (): boolean => !NO_SAVE && telemetryConfigured() && telemetryOn() && !browserSaysNo();
/** Is a destination configured at all (so Settings only shows the switch when it does something)? */
export const telemetryConfigured = (): boolean => (import.meta.env.VITE_TELEMETRY_URL ?? "") !== "";

function deviceId(): string {
  const have = load<string | null>(ID_KEY, null);
  if (typeof have === "string" && /^[0-9a-f-]{16,40}$/.test(have)) return have;
  const id =
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  save(ID_KEY, id);
  return id;
}

/** `text/plain` keeps this a "simple" request, so the browser sends no CORS preflight. */
function post(url: string, body: string): void {
  if (navigator.sendBeacon?.(url, body)) return;
  void fetch(url, { method: "POST", body, keepalive: true, mode: "no-cors" }).catch(() => {});
}

const telemetry = createOutbox({
  url: NO_SAVE ? "" : (import.meta.env.VITE_TELEMETRY_URL ?? ""),
  pid: deviceId,
  allowed: () => telemetryOn() && !browserSaysNo(),
  post,
  later: (fn, ms) => void setTimeout(fn, ms),
});

/** Report something the views know about (the game on screen supplies mode and puzzle). */
export function track(name: EventName): void {
  if (!isReady()) return;
  telemetry.track(gameEvent(name, live(), LIVE_DAY));
}

/** Report a submitted word being refused. A refusal changes no state, so there is no action to derive it from. */
export function trackReject(why: RejectReason): void {
  if (!isReady()) return;
  for (const ev of rejectEvents(why, live(), LIVE_DAY)) telemetry.track(ev);
}

/** Start reporting how the game goes. Call once, at boot. */
export function startTelemetry(): void {
  subscribe((app, action, prev) => {
    for (const ev of eventsFor(app, action, prev, LIVE_DAY)) telemetry.track(ev);
  });
  addEventListener("pagehide", telemetry.flush);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && telemetry.flush());
}
