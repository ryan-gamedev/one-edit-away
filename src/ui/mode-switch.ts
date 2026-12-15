import { $ } from "./dom";
import { EASE, anim, pop } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { localSource as source } from "../puzzles/local-source";
import { LIVE_DAY, key } from "../state/launch";
import { restore } from "../state/storage";
import { S, modeName, type GameState, type Loaded } from "../state/store";
import { puzzleFromRow, type Mode, type Puzzle } from "../domain";
import { introBunker } from "./intro";
import { closeModal } from "./modal";
import { mount, showSkeleton } from "./mount";

export const fresh = (p: Puzzle): GameState => ({
  path: [p.start],
  locks: [[p.lock as number]],
  done: false,
  tb: 0,
});

/** What loadMode hands to its callback: the puzzle, the game on it, and (for a parked or finished game) its saved result. */
export type Then = (p: Puzzle, st: GameState, ses: Loaded | null) => void;

/** Load today's puzzle for `mode`: pre-built (instant) or computed after a paint, behind a skeleton. */
export function loadMode(mode: Mode, then: Then): void {
  const ses = S.sessions[mode];
  if (ses) return then(ses.puzzle, ses.state, ses);
  const start = (q: Puzzle) => {
    const r = restore(mode, q);
    return r ? then(q, r.st, r.st.done ? { finalStats: r.stats } : null) : then(q, fresh(q), null);
  };
  const row = source.peekRow(key, mode);
  if (row) return start(puzzleFromRow(key, mode, row));
  showSkeleton();
  void source.getPuzzleRow(key, mode).then((r) => start(puzzleFromRow(key, mode, r)));
}

// the pill's gold highlight slides (FLIP: jump to the new spot, animate from the old one)
export function placeThumb(animate: boolean): void {
  const th = $("m-thumb"),
    a = $(S.bunker ? "m-bunker" : "m-classic");
  if (!a.offsetWidth) return;
  const old = { left: th.offsetLeft, width: th.offsetWidth };
  th.style.left = a.offsetLeft + "px";
  th.style.width = a.offsetWidth + "px";
  if (animate && old.width)
    anim(
      th,
      [
        { transform: `translateX(${old.left - a.offsetLeft}px) scaleX(${old.width / a.offsetWidth})` },
        { transform: "none" },
      ],
      { duration: 260, easing: EASE.out },
    ); // no overshoot
  for (const [id, mode] of [
    ["m-classic", "classic"],
    ["m-bunker", "bunker"],
  ] as const) {
    const on = (mode === "bunker") === S.bunker;
    $(id).classList.toggle("on", on);
    on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  }
}

export function switchMode(mode: Mode): void {
  if (S.switching) {
    S.pendingMode = mode;
    return;
  }
  if (mode === modeName()) return;
  S.switching = true;
  S.ready = false;
  S.sessions[modeName()] = { puzzle: S.puzzle, state: S.state, finalStats: S.finalStats };
  closeModal($("result"));
  closeModal($("help"));
  const dir = mode === "bunker" ? 1 : -1,
    parts = [$("hud"), $("chain")];
  S.bunker = mode === "bunker";
  cue(S.bunker ? CUE.MODE_BUNKER : CUE.MODE_CLASSIC);
  document.body.classList.toggle("bunker", S.bunker); // header edge colour eases over
  if (LIVE_DAY)
    try {
      localStorage.setItem("oea:mode", mode);
    } catch {}
  try {
    history.replaceState(null, "", "#" + mode + (LIVE_DAY ? "" : "&date=" + key));
  } catch {
    try {
      location.hash = mode;
    } catch {}
  }
  placeThumb(true);
  // out: the board slides away from the new mode's side …
  const outs = parts.map((n) =>
    anim(
      n,
      [
        { transform: "none", opacity: 1 },
        { transform: `translateX(${-dir * 16}px)`, opacity: 0 },
      ],
      { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
    ),
  ); // a gentle nudge; the keyboard stays put
  const swap = () => {
    outs.forEach((a) => a?.cancel());
    loadMode(mode, (p, st, ses) => {
      const m = mount(p, st, ses);
      // … in: the other mode's board arrives from the other side
      parts.forEach((n) =>
        anim(
          n,
          [
            { transform: `translateX(${dir * 16}px)`, opacity: 0 },
            { transform: "none", opacity: 1 },
          ],
          { duration: 320, easing: EASE.out },
        ),
      );
      if (!ses) {
        const first = m.rows[0] as HTMLElement;
        pop(first.firstElementChild, { duration: 260 });
        [...first.querySelectorAll(".t")].forEach((t, i) => pop(t, { duration: 260, delay: 140 + i * 40 }));
      }
      S.switching = false;
      if (S.bunker) introBunker();
      if (S.pendingMode && S.pendingMode !== modeName()) {
        const q = S.pendingMode;
        S.pendingMode = null;
        switchMode(q);
      } else S.pendingMode = null;
    });
  };
  outs[0] ? outs[0].finished.then(swap, swap) : swap();
}
