// The queue behind telemetry: batches events and hands them to the network. No browser globals, so tests can drive it.
import type { GameEvent } from "../domain";

const FLUSH_AT = 10;
const FLUSH_AFTER_MS = 4000;

export interface OutboxDeps {
  /** Where to post; empty means off. */
  url: string;
  /** The random id of this device. */
  pid: () => string;
  /** Whether the person allows sending right now. */
  allowed: () => boolean;
  /** Hand a JSON body to the network. Must not throw or wait. */
  post: (url: string, body: string) => void;
  /** Run `fn` after `ms` (replaceable in tests). */
  later: (fn: () => void, ms: number) => void;
}

export interface Outbox {
  track: (ev: GameEvent) => void;
  flush: () => void;
}

/** A queue that batches events and posts them. Nothing is queued while sending is off. */
export function createOutbox(deps: OutboxDeps): Outbox {
  let queue: GameEvent[] = [];
  let timer = false;
  const flush = (): void => {
    if (!queue.length) return;
    const events = queue;
    queue = [];
    if (!deps.url || !deps.allowed()) return;
    try {
      deps.post(deps.url, JSON.stringify({ pid: deps.pid(), events }));
    } catch {}
  };
  return {
    flush,
    track(ev) {
      if (!deps.url || !deps.allowed()) return;
      queue.push(ev);
      if (queue.length >= FLUSH_AT) return flush();
      if (!timer) {
        timer = true;
        deps.later(() => {
          timer = false;
          flush();
        }, FLUSH_AFTER_MS);
      }
    },
  };
}
