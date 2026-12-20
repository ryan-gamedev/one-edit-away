// "How did everyone do": a per-puzzle stroke histogram from the Worker. Sends only the puzzle number and mode, nothing about the player.
// Anything short of a good answer (no server configured, opted out, offline, a tiny sample) resolves to null and the panel stays hidden.
import { MIN_SAMPLE, crowdUrl, parseCrowd, type Crowd, type Mode } from "../domain";
import { telemetryAllowed } from "./telemetry";

const asked = new Map<string, Promise<Crowd | null>>();
const TIMEOUT_MS = 4000;

/** Will `fetchCrowd` really ask a server for this puzzle (so a placeholder is worth showing while it answers)? */
export const crowdEnabled = (mode: Mode, n: number): boolean =>
  telemetryAllowed() && crowdUrl(import.meta.env.VITE_TELEMETRY_URL ?? "", mode, n) !== null;

/** Today's crowd for a puzzle, or null. Never throws and never waits longer than a few seconds. */
export function fetchCrowd(mode: Mode, n: number): Promise<Crowd | null> {
  const url = telemetryAllowed() ? crowdUrl(import.meta.env.VITE_TELEMETRY_URL ?? "", mode, n) : null;
  if (!url) return Promise.resolve(null);
  const hit = asked.get(url);
  if (hit) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const p = fetch(url, { signal: ctl.signal, credentials: "omit" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: unknown) => {
      const crowd = parseCrowd(data);
      return crowd && crowd.total >= MIN_SAMPLE ? crowd : null;
    })
    .catch(() => null)
    .finally(() => clearTimeout(timer));
  asked.set(url, p);
  void p.then((c) => c ?? asked.delete(url)); // a miss may be tried again later
  return p;
}
