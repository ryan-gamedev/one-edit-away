import { DICTIONARY, FRIENDLY, COMMON, KNOWN } from "./data/words";
import { PUZZLES } from "./data/puzzles";
import { BUNKERS } from "./data/bunkers";
import { renderCard, cardBlob } from "./ui/card";
import {
  WordGraph,
  bestPath,
  isOneEdit,
  dateKey,
  dailyPuzzle,
  dailyBunker,
  puzzleNumber,
  checkMove,
  checkBunkerMove,
  lockStep,
  editKind,
  shareText,
  scoreName,
} from "./domain";
import { calm, EASE, anim, pop, bump, wobble, tick, snap, glide, confetti, countUp } from "./feedback/fx";
import { cue, CUE } from "./feedback/cues";
import { sounds } from "./feedback/sounds";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const tile = (ch, cls = "") => el("span", "t " + cls, ch);

// Validation only needs set membership. The expensive word *graph* is built lazily, and only if today's puzzle isn't pre-computed.
const DICT = new Set(DICTIONARY);
const params = new URLSearchParams(location.search);
// Mode: #bunker / #classic in the URL (the hosted viewer only passes a plain hash) or ?mode=; otherwise the last mode played.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const hashMode = () => location.hash.slice(1).split("&")[0];
// An archive date must be a real calendar day, on or after hole #1, and strictly before today (no spoiling tomorrow's puzzle). Anything else is ignored: the link just opens today.
const validPast = (k) =>
  DATE_RE.test(k ?? "") && dateKey(new Date(k + "T00:00:00")) === k && puzzleNumber(k) >= 1 && k < dateKey();
const hashDate = () => {
  const k = location.hash.match(/&date=(\d{4}-\d{2}-\d{2})/)?.[1];
  return validPast(k) ? k : null;
}; // archive rounds: #classic&date=2026-12-13 (the hosted viewer only passes a hash)
const queryDate = validPast(params.get("date")) ? params.get("date") : null;
const asked = hashMode() || params.get("mode"); // an explicit click (hash) beats a ?mode= link
let remembered = null;
try {
  remembered = localStorage.getItem("oea:mode");
} catch {}
let BUNKER = (asked === "bunker" || asked === "classic" ? asked : remembered) === "bunker"; // Bunker: one tile is stuck and can only be built around. Switchable at runtime (no reload).
document.body.classList.toggle("bunker", BUNKER);
const key = hashDate() ?? queryDate ?? dateKey();
const LIVE_DAY = !(hashDate() ?? queryDate); // following today's date (not an archive link)
const loadedOn = dateKey();
// ?reset (validation): never restore or save the in-progress game, and clear what was saved, so every load starts from zero.
const NO_SAVE = params.has("reset") || location.hash === "#reset"; // #reset works where a query string can't be passed (the artifact viewer)
if (NO_SAVE) {
  try {
    for (const m of ["classic", "bunker"]) localStorage.removeItem("oea:game:" + m);
  } catch {}
}

// ---- persistence: lifetime streak/stats, plus each mode's game for the day in view (restored on reload; `?reset` turns this off) ----
const statsKey = () => (BUNKER ? "oea:stats:bunker" : "oea:stats"); // each mode keeps its own streak
const load = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

const gameKey = (m) => "oea:game:" + m;
function persist() {
  if (NO_SAVE || !LIVE_DAY || !puzzle || state.replay) return; // archive puzzles and replays are never saved
  save(gameKey(modeName()), {
    d: key,
    start: puzzle.start,
    goal: puzzle.goal,
    path: state.path,
    locks: state.locks,
    done: state.done,
    tb: state.tb,
    stats: finalStats,
  });
}
/** A saved game for this mode if it is for the same day and puzzle; otherwise null. */
function restore(mode, p) {
  if (NO_SAVE || !LIVE_DAY) return null;
  const g = load(gameKey(mode), null);
  if (!g || g.d !== key || g.start !== p.start || g.goal !== p.goal || !Array.isArray(g.path) || g.path[0] !== p.start)
    return null;
  if (
    !g.path.every((w) => typeof w === "string") ||
    (mode === "bunker" && (!Array.isArray(g.locks) || g.locks.length !== g.path.length))
  )
    return null;
  const done = g.path.at(-1) === p.goal;
  return {
    st: {
      path: g.path,
      locks: mode === "bunker" ? g.locks : [],
      done,
      tb: Number.isInteger(g.tb) && g.tb > 0 ? g.tb : 0,
    },
    stats: done ? (g.stats ?? null) : null,
  };
}

let puzzle = null,
  ready = false;
let state = { path: [], locks: [], done: false, tb: 0 }; // tb = mulligans (restarts + undos) this hole: the score stands, but the card is marked   // locks[i] = index of the stuck tile in path[i] (Bunker only)
const path = () => state.path;
const current = () => path().at(-1);
const lockIdx = () => (BUNKER ? state.locks.at(-1) : []); // indices the stuck tile could be at in the current word

// ---- draft row ----
// The last row of the chain is the one being typed. `draft` holds letters, `dEls` the tile elements (kept in step, so tiles keep their
// identity and can glide when neighbours are inserted/removed). `stop` walks caret positions:
// even 2c = caret in the gap before tile c (typing inserts), odd 2i+1 = tile i selected (typing replaces).
let draft = [],
  dEls = [],
  stop = 0,
  wasOk = false;
const MAXLEN = 6; // dictionary words are 3–6 letters, so every row fits the 6-column grid (--cols)
const word = () => draft.join("");
const KIND = { "~": ["sub", "~", "swap"], "+": ["add", "+", "add"], "-": ["del", "−", "del"] };
const kindHtml = (k) =>
  `<span class="g" role="img" aria-label="${k[2]}"></span><span class="w" aria-hidden="true"> ${k[2]}</span>`; // glyph (drawn in CSS) always, word hidden on narrow screens
const KIND_NAME = { "~": "swap", "+": "add", "-": "remove" };
const box = () => $("draft").lastElementChild;

/** One stroke row. Every row sits on the same 7-column grid, left-aligned, so unchanged letters stay under the row above. */
function rowEl(prev, w, locks = [], withGhost = false) {
  const li = document.createElement("li");
  const kind = prev ? editKind(prev, w) : null;
  let at = -1;
  if (kind) {
    at = 0;
    while (at < Math.min(prev.length, w.length) && prev[at] === w[at]) at++;
  }
  const lab = el("span", "lab " + (kind ? KIND[kind][0] : ""));
  lab.innerHTML = kind ? kindHtml(KIND[kind]) : "Start";
  if (kind) lab.setAttribute("aria-label", KIND[kind][2]); // the phone layout hides the glyph element and the word
  const tiles = el("div", "tiles");
  let col = 0;
  const put = (t) => {
    t.style.gridColumn = ++col;
    if (withGhost) t.style.gridRow = 1;
    tiles.append(t);
  }; // explicit row so the ghost may share a cell
  [...w].forEach((c, k) => {
    put(
      locks.includes(k) && !(kind === "+" && k === at)
        ? tile(c, "lock")
        : k === at && kind === "~"
          ? tile(c, "chg sub")
          : k === at && kind === "+"
            ? tile(c, locks.includes(k) ? "chg add lock" : "chg add")
            : tile(c),
    );
  });
  if (kind === "-" && withGhost) {
    // the removed letter sits where it stood, underneath; enter() slides the new word over it, then drops it
    const g = tile(prev[at], "ghost");
    g.style.gridColumn = at + 1;
    g.style.gridRow = 1;
    tiles.prepend(g);
  }
  li.append(lab, tiles);
  return li;
}

/** Live read-out of what the draft would do: {ok, kind, at, msg}. */
function status() {
  const cur = current(),
    w = word();
  if (!w) return { msg: `One edit from <b>${cur}</b>: swap, add or remove a letter` };
  if (w === cur)
    return { msg: "Tap a letter to <b>swap</b> it, or the gap between letters to <b>add</b> one. ⌫ <b>removes</b>." };
  const r = BUNKER ? checkBunkerMove(cur, lockIdx(), w, DICT) : checkMove(cur, w, DICT);
  if (r.ok) return { ok: true, kind: editKind(cur, w), msg: "", at: firstDiff(cur, w) };
  const one = isOneEdit(cur, w);
  return {
    kind: one ? editKind(cur, w) : null,
    at: r.lock ? -1 : one ? firstDiff(cur, w) : -1,
    msg: r.reason,
    bad: true,
  };
}
function firstDiff(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

// the "waiting" label is three static dots (no animation, so it doesn't read as loading)
const DOTS = ["•", "••", "•••"],
  dotN = 2;

// ---- draft tiles: surgical updates, never a rebuild ----
function ghostOut(t) {
  // a removed tile shrinks away from where it stood
  if (calm.matches) return t.remove();
  const r = t.getBoundingClientRect(),
    b = box().getBoundingClientRect(),
    g = t.cloneNode(true);
  t.remove();
  g.classList.remove("sel");
  g.classList.add("gone");
  g.style.cssText = `position:absolute;left:${r.left - b.left}px;top:${r.top - b.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none`;
  box().append(g);
  const a = anim(
    g,
    [
      { transform: "scale(1)", opacity: 1 },
      { transform: "scale(.5)", opacity: 0 },
    ],
    { duration: 120, fill: "forwards" },
  );
  if (a) a.onfinish = () => g.remove();
  else g.remove();
}
function insertTile(i, ch) {
  const t = tile(ch);
  dEls.splice(i, 0, t);
  draft.splice(i, 0, ch);
  box().insertBefore(t, dEls[i + 1] ?? null);
  pop(t);
}
function setTile(i, ch) {
  draft[i] = ch;
  dEls[i].textContent = ch;
  pop(dEls[i], { duration: 130 });
}
function dropTile(i) {
  const [t] = dEls.splice(i, 1);
  draft.splice(i, 1);
  ghostOut(t);
}
function wipe(silent) {
  while (dEls.length) {
    const t = dEls.pop();
    draft.pop();
    silent ? t.remove() : ghostOut(t);
  }
  stop = 0;
  wasOk = false;
}
function removeAtStop(forward) {
  const c = stop >> 1;
  if (stop & 1) {
    dropTile(c);
    stop = c * 2;
  } // selected tile
  else if (forward) {
    if (c < draft.length) dropTile(c);
  } // Delete key
  else if (c > 0) {
    dropTile(c - 1);
    stop = (c - 1) * 2;
  } // Backspace
}

let lastPrompt = "";
function prompt(html, cls = "") {
  // one persistent pill; it fades/slides via CSS, text only rewritten when it changes
  const sig = html + "|" + cls;
  if (sig === lastPrompt) return;
  lastPrompt = sig;
  const p = $("prompt"),
    was = p.classList.contains("show");
  if (html) {
    p.innerHTML = `<span>${html}</span>`;
    if (was)
      anim(
        p.firstChild,
        [
          { opacity: 0, transform: "translateY(5px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 160 },
      );
  }
  p.className = (html ? "show " : "") + cls;
  placePrompt();
}
// Phones: the pill floats above the keyboard. Desktop has no keyboard dock, so that spot is the bottom of the window, far from the
// tiles: there it sits just under the draft row instead.
const wide = matchMedia("(min-width:701px) and (pointer:fine)");
function placePrompt() {
  const p = $("prompt"),
    d = $("draft");
  if (!wide.matches || !d) {
    p.style.top = p.style.bottom = "";
    return;
  }
  const dock = $("dock").getBoundingClientRect(),
    r = d.getBoundingClientRect();
  p.style.bottom = "auto";
  p.style.top = `${Math.round(r.bottom - dock.top + 6)}px`;
}
addEventListener(
  "scroll",
  () => {
    if (wide.matches) placePrompt();
  },
  { passive: true },
);
addEventListener("resize", () => placePrompt());

/** Bunker: which draft tiles are the stuck sand tile. A one-edit draft gets the exact answer; while it's still being typed, the stuck letter
 *  is guessed at the tile where it could be (same spot, or one either side), so the sand tile stays visible the whole way. */
function lockMarks() {
  const marks = new Set();
  if (!BUNKER || !draft.length) return marks;
  const cur = current(),
    w = word(),
    Ls = lockIdx();
  if (w !== cur) for (const L of Ls) for (const q of lockStep(cur, L, w)) marks.add(q);
  if (!marks.size)
    for (const L of Ls)
      for (const q of [L, L - 1, L + 1])
        if (draft[q] === cur[L] && (q === L || draft.length > L)) {
          marks.add(q);
          break;
        }
  return marks;
}
function renderSlot(errMsg) {
  const li = $("draft");
  if (!li || state.done) return;
  if (errMsg == null) dEls.forEach((t) => t.classList.remove("bad"));
  const st = status(),
    cur = current(),
    lab = li.firstElementChild;
  const k = st.kind ? KIND[st.kind] : null,
    want = k ? k[0] : "wait";
  if (lab.dataset.k !== want) {
    lab.dataset.k = want;
    lab.className = "lab " + want;
    if (k) pop(lab, { duration: 150 });
  }
  const text = k ? kindHtml(k) : DOTS[dotN];
  if (lab.innerHTML !== text) lab.innerHTML = text;
  if (k) lab.setAttribute("aria-label", k[2]);
  else lab.removeAttribute("aria-label");
  const sand = lockMarks();
  dEls.forEach((t, i) => {
    t.classList.toggle("lock", sand.has(i));
    const sub = st.kind === "~" && i === st.at,
      add = st.kind === "+" && i === st.at;
    t.style.gridColumn = i + 1;
    t.dataset.i = i;
    t.classList.toggle("chg", sub || add);
    t.classList.toggle("sub", sub);
    t.classList.toggle("add", add);
    t.classList.toggle("sel", stop === i * 2 + 1);
  });
  li.setAttribute("aria-label", `Your next word: ${word() || "empty"}`);
  prompt(
    errMsg ?? (st.ok ? `<b>${KIND_NAME[st.kind]}</b> ${cur} → ${word()}` : ""),
    errMsg ? "err" : st.ok ? "ok" : "",
  );
  const go = document.querySelector("#kb .go");
  go?.classList.toggle("ready", !!st.ok);
  if (st.ok && !wasOk) {
    bump(go, 1.12);
    dEls.forEach((t, i) => bump(t, 1.07, { delay: i * 24 }));
    cue(CUE.MOVE_READY, { delay: 0.06 });
  } // "this move is good" cue
  wasOk = !!st.ok;
}

function jolt(t) {
  // a sharper, smaller shake for a single tile
  anim(
    t,
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-5px) rotate(-4deg)" },
      { transform: "translateX(5px) rotate(4deg)" },
      { transform: "translateX(-3px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 300, easing: "ease-out", fill: "none" },
  );
}
function rejectDraft(msg, lockAt) {
  const st = status(),
    culprit = st.at >= 0 && st.at < dEls.length ? dEls[st.at] : null;
  renderSlot(msg);
  dEls.forEach((t) => t.classList.remove("bad"));
  culprit?.classList.add("bad"); // stays marked until the next keystroke
  dEls.forEach((t) =>
    anim(
      t,
      [{ backgroundColor: t === culprit ? "var(--flash1)" : "var(--flash2)" }, { backgroundColor: "var(--tile)" }],
      { duration: 420, fill: "none" },
    ),
  );
  if (culprit) {
    jolt(culprit);
    wobble($("draft").firstElementChild);
  } else wobble($("draft")); // unknown culprit (not one edit away) → whole row
  if (BUNKER && lockAt) {
    // the stuck tile is in the row above: point at it
    const rows = [...$("chain").querySelectorAll("li:not(.draft):not(.goal)")],
      at = rows.at(-1)?.querySelectorAll(".t");
    for (const i of lockAt) {
      const t = at?.[i];
      if (t) {
        t.classList.remove("lockbad");
        void t.offsetWidth;
        t.classList.add("lockbad");
        jolt(t);
        setTimeout(() => t.classList.remove("lockbad"), 950);
      }
    }
  }
  cue(BUNKER && lockAt ? CUE.MOVE_REJECTED_LOCK : CUE.MOVE_REJECTED);
}

// ---- HUD: updated in place; numbers roll, new pips pop ----
const tiny = matchMedia("(max-width:360px)");
tiny.addEventListener?.("change", () => {
  if (puzzle) updateHud(false);
});
function updateHud(animate) {
  syncTray();
  const strokes = path().length - 1,
    s = $("h-strokes");
  const wasOver = s.classList.contains("over"),
    isOver = strokes > puzzle.par;
  s.classList.toggle("over", isOver);
  if (s.textContent !== String(strokes)) {
    s.textContent = strokes;
    if (animate) tick(s);
  }
  if (animate && isOver && !wasOver) bump(s, 1.35, { duration: 320, easing: EASE.spring }); // crossing par: the count turns red and pulses
  const pips = $("pips");
  if (tiny.matches) {
    pips.replaceChildren();
    return;
  } // too narrow for the pip row (it pushes PAR off-screen): the stroke count is enough
  const n = Math.max(puzzle.par, strokes);
  while (pips.children.length < n) {
    const p = el("span", "pip");
    pips.append(p);
    if (animate) pop(p, { duration: 260 });
  }
  [...pips.children].forEach((p, i) => {
    const on = i < strokes;
    if (animate && on && !p.classList.contains("on")) bump(p, 1.5, { duration: 260, easing: EASE.spring });
    p.classList.toggle("on", on);
    p.classList.toggle("over", i >= puzzle.par);
  });
}

// ---- scrolling: only move the page when the draft row would end up behind the keyboard dock ----
// Where a node really sits, ignoring any transform an animation is applying right now (so we can aim at where it is *going*).
function settled(node) {
  const r = node.getBoundingClientRect(),
    dy = new DOMMatrixReadOnly(getComputedStyle(node).transform).m42;
  return { top: r.top - dy, bottom: r.bottom - dy };
}
/** Auto-scroll after a stroke: the flag row (the goal) is the last thing in the chain, so keep *it* above the keyboard, so the player always sees where the hole is.
 *  The draft they type in comes first: it never gets pushed up under the sticky header to make room. */
function keepVisible(draftEl) {
  const goalEl = $("chain").querySelector(".goal") || draftEl;
  const dock = $("dock").getBoundingClientRect(),
    pin = $("pin").getBoundingClientRect().bottom;
  const g = settled(goalEl),
    d = settled(draftEl);
  let by = g.bottom + 24 - dock.top; // 24 = breathing room under the flag row (the status pill may briefly overlap it)
  if (by > 0)
    by = Math.min(by, d.top - pin - 8); // …but keep the draft row clear of the header
  else if (d.top < pin)
    by = d.top - pin - 12; // scrolled too far down: bring the draft back
  else return;
  if (Math.abs(by) < 1) return;
  window.scrollBy({ top: by, behavior: calm.matches ? "auto" : "smooth" });
}

// ---- modals: native <dialog> (focus trap, Esc, inert page) with animated open/close ----
function openModal(d) {
  if (d.open) return;
  disarm(); // an armed Restart / Undo must not stay armed behind a dialog
  cue(CUE.DIALOG_OPEN);
  for (const an of d.getAnimations({ subtree: true })) an.cancel(); // drop any leftover fill-forwards from a previous close
  d.showModal();
  anim(
    d,
    [
      { opacity: 0, transform: "translateY(20px) scale(.95)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 240, easing: EASE.spring },
  );
  if (!calm.matches)
    try {
      d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, pseudoElement: "::backdrop" });
    } catch {}
}
function closeModal(d) {
  if (!d.open || d.closing) return;
  cue(CUE.DIALOG_CLOSE);
  const done = () => {
    d.closing = false;
    d.close();
  };
  if (calm.matches) return done();
  d.closing = true;
  const a = d.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(14px) scale(.97)" },
    ],
    { duration: 130, easing: "ease-in", fill: "forwards" },
  );
  let b;
  try {
    b = d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards", pseudoElement: "::backdrop" });
  } catch {}
  a.onfinish = () => {
    done();
    a.cancel();
    b?.cancel();
  }; // cancel the backdrop's fill too, or its opacity:0 sticks and dims nothing on the next open
}
for (const d of document.querySelectorAll("dialog")) {
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeModal(d);
  }); // Esc
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest("[data-close]")) closeModal(d);
  }); // backdrop / ✕ / buttons
}
const modalOpen = () => !!document.querySelector("dialog[open]");
// Mouse/touch users: a clicked header button (theme, history, ?) or the button a closed dialog hands focus back to must not keep focus,
// or letters and Enter would be swallowed by it. Keyboard (Tab) users keep their focus ring and native Enter/Space on buttons.
let pointerNav = false;
addEventListener(
  "pointerdown",
  () => {
    pointerNav = true;
  },
  true,
);
addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Tab") pointerNav = false;
  },
  true,
);
const dropFocus = () => {
  if (pointerNav) document.activeElement?.closest?.("button, summary")?.blur();
};
for (const d of document.querySelectorAll("dialog")) d.addEventListener("close", dropFocus);
document.querySelector(".top").addEventListener("click", () => setTimeout(dropFocus, 0));
$("reopen").addEventListener("click", () => openModal($("result")));
// Replay: play the hole again as a throwaway round (like an archive puzzle). It starts with a mulligan already used and saves nothing;
// the saved scorecard stays exactly as it was and "Done" / "Back to my scorecard" returns to it.
$("replay").addEventListener("click", () => {
  if (!ready || switching || !state.done) return;
  const orig = state.replay?.orig ?? state,
    origStats = state.replay ? state.replay.origStats : finalStats;
  closeModal($("result"));
  state = { path: [puzzle.start], locks: [[puzzle.lock]], done: false, tb: 1, replay: { orig, origStats } };
  mount(puzzle, state, { finalStats: origStats });
  cue(CUE.RESTART_GO);
});
function endReplay() {
  // back to the saved scorecard
  if (!state.replay || !ready || switching) return;
  const { orig, origStats } = state.replay;
  closeModal($("result")); // lands on the finished board; "Show scorecard" reopens the saved result
  state = orig;
  mount(puzzle, state, { finalStats: origStats });
}
$("to-card").addEventListener("click", endReplay);
$("othermode").addEventListener("click", () => {
  const m = $("othermode").dataset.mode;
  closeModal($("result"));
  switchMode(m);
});
// ---- help: one rule per slide (swipe, or Back/Next) ----
const BASE_SLIDES = [
  ["k-goal", "1 · The goal", "", "", "", "goal"], // filled with today's real tee/pin words once the puzzle is known
  ["k-demo", "2 · Demo game", "", "", "", "demo"],
];
// One complete example game, played a stroke at a time (Enter / Next move): swap, swap, remove, add. The shortest route is 4, so par is 5 and this beats it by one.
const CLASSIC_DEMO = ["life", "wife", "wine", "win", "twin"];
// The Bunker demo: the sand tile (the A) is stuck, so it can't be swapped or removed, but it slides right when a letter is added before it. Swap, add, swap, remove; locked shortest route 4, par 5.
const BUNKER_DEMO = ["race", "pace", "place", "plane", "plan"],
  BUNKER_DEMO_LOCK = 1;
let DEMO = CLASSIC_DEMO,
  DEMO_LOCKS = DEMO.map(() => []),
  DEMO_PAR = 5;
function demoSet(words, lock = -1) {
  // which game the demo slide plays; a Bunker demo carries the stuck tile's index through every word
  DEMO = words;
  DEMO_LOCKS = [];
  words.forEach((w, i) =>
    DEMO_LOCKS.push(lock < 0 ? [] : i ? lockStep(words[i - 1], DEMO_LOCKS[i - 1][0], w) : [lock]),
  );
}
let demoN = 1; // words on the demo board (1 = just the start); DEMO.length = finished
const onDemo = () => SLIDES[slideN]?.[5] === "demo";
let demoTimers = [];
let demoHeard = false; // the demo makes sound on its first run only; the 10 s replay loop stays quiet
const STROKE_CUE = { "~": CUE.STROKE_SWAP, "+": CUE.STROKE_ADD, "-": CUE.STROKE_REMOVE };
const demoCue = (name, o) => {
  if (!demoHeard) cue(name, { v: 0.5, ...o });
};
function demoCancel() {
  // stop a typing animation and drop its draft row
  demoTimers.forEach(clearTimeout);
  demoTimers = [];
  $("demo-rows")?.querySelector("li.draft")?.remove();
}
function demoType() {
  // type the next word one letter at a time into a draft row, then commit it as a stroke
  const n = demoN,
    w = DEMO[n],
    ol = $("demo-rows");
  const li = document.createElement("li"),
    tiles = el("div", "tiles");
  li.className = "draft";
  li.append(el("span", "lab wait", "•••"), tiles);
  ol.append(li);
  [...w].forEach((c, i) =>
    demoTimers.push(
      setTimeout(
        () => {
          const t = tile(c, DEMO_LOCKS[n].includes(i) ? "lock" : "");
          t.style.gridColumn = i + 1;
          tiles.append(t);
          pop(t, { duration: 300 });
          demoCue(CUE.TILE_PLACE, { letter: c });
        },
        600 + i * 450,
      ),
    ),
  );
  demoTimers.push(
    setTimeout(
      () => {
        // a beat on the finished word, then it locks in; the next stroke follows by itself
        demoShow(n + 1);
        if (n + 1 < DEMO.length) demoTimers.push(setTimeout(demoType, 1900));
      },
      600 + w.length * 450 + 900,
    ),
  );
}
function demoStart(delay) {
  // the demo plays itself from the first word (reduced motion: shown finished)
  demoShow(1, true);
  if (calm.matches) return demoShow(DEMO.length, true);
  demoTimers.push(setTimeout(demoType, delay));
}
function demoShow(n, instant) {
  // put the demo board at n words
  demoCancel();
  const ol = $("demo-rows");
  while (ol.children.length > n) ol.lastElementChild.remove();
  for (let i = ol.children.length + 1; i <= n; i++) {
    const li = rowEl(i === 1 ? null : DEMO[i - 2], DEMO[i - 1], DEMO_LOCKS[i - 1]);
    ol.append(li);
    if (!instant && !calm.matches) pop(li, { duration: 480, easing: EASE.out });
    if (!instant && i === n && i > 1) demoCue(STROKE_CUE[editKind(DEMO[i - 2], DEMO[i - 1])]); // only the last row added: "Skip" must not stack every stroke
  }
  for (const li of ol.children) li.classList.remove("won");
  const done = n === DEMO.length;
  if (done) {
    ol.lastElementChild.classList.add("won");
    if (!instant && !calm.matches) bump(ol.lastElementChild, 1.06, { duration: 700 });
    if (!instant) {
      demoCue(CUE.HOLED_OUT, { delay: 0.09 });
      [...DEMO.at(-1)].forEach((_, j, a) =>
        demoCue(CUE.WIN_NOTE, { tier: "birdie", i: j, n: a.length, v: 0.4, delay: (280 + j * 70) / 1000 }),
      );
      demoHeard = true;
    }
  }
  demoN = n;
  navLabels();
  if (done && !calm.matches) demoTimers.push(setTimeout(() => demoStart(800), 10000)); // finished: wait 10s, then play it again
}
function navLabels() {
  const last = slideN === SLIDES.length - 1;
  $("h-next").textContent = last && demoN === DEMO.length ? "Let's play" : onDemo() ? "Skip" : "Next";
  $("h-prev").style.visibility = slideN ? "visible" : "hidden";
}
function helpNext() {
  if (onDemo() && demoN < DEMO.length) return demoShow(DEMO.length); // Next/Enter while it plays: skip to the finished game
  slideN === SLIDES.length - 1 ? closeModal($("help")) : goSlide(1);
}
function helpPrev() {
  goSlide(-1);
}
const BUNKER_SLIDE = [
  "k-bunker",
  "",
  "pace",
  "place",
  "One <b>sand tile</b> is stuck in the bunker. It can't be swapped or removed, but you can add letters either side, so it slides along. It ends up in the goal too.",
  "bunker",
];
const BUNKER_DEMO_SLIDE = ["k-demo", "Bunker demo", "", "", "", "demo"];
let SLIDES = [],
  slideN = 0;
function buildSlides() {
  // rebuilt whenever the mode changes: Bunker gets an extra slide
  SLIDES = BUNKER ? [BASE_SLIDES[0], BUNKER_SLIDE, BUNKER_DEMO_SLIDE] : [...BASE_SLIDES]; // Bunker has its own sequence: goal, the sand tile, a demo with a stuck tile
  if (BUNKER) demoSet(BUNKER_DEMO, BUNKER_DEMO_LOCK);
  else demoSet(CLASSIC_DEMO);
  $("slides").replaceChildren();
  $("dots").replaceChildren();
  slideN = 0;
  for (const [cls, title, from, to, text, kind] of SLIDES) {
    const sl = el("section", "slide"),
      h = el("h2", cls, `${$("slides").children.length + 1} · ${title.replace(/^\d · /, "") || "The bunker 🏖️"}`);
    const a = el("div", "big"),
      b = el("div", "big");
    if (kind === "goal") {
      const arrow = el("div", "arrow", "↓"),
        p = el("div", "gp");
      p.id = "goal-text";
      a.id = "goal-tee";
      b.id = "goal-pin";
      sl.append(h, a, arrow, b, p);
      $("slides").append(sl);
      $("dots").append(el("i", ""));
      continue;
    }
    if (kind === "demo") {
      sl.classList.add("slide-demo");
      const ends = el("div", "demo-ends");
      ends.innerHTML = `<b>${DEMO[0]}</b> → <b>${DEMO.at(-1)}</b> · par ${DEMO_PAR}`;
      const ol = el("ol", "demo");
      ol.id = "demo-rows";
      sl.append(h, ends, ol);
      $("slides").append(sl);
      $("dots").append(el("i", ""));
      continue;
    }
    if (kind === "bunker") {
      [...from].forEach((c, i) => a.append(tile(c, i === 1 ? "lock" : ""))); // pace -> place: the A is stuck, the new L goes in before it and pushes it along
      [...to].forEach((c, i) => b.append(tile(c, i === 2 ? "lock" : i === 1 ? "chg add" : "")));
      const p = el("p", "");
      p.innerHTML = text;
      sl.append(h, a, el("div", "arrow", "↓"), b, p);
      $("slides").append(sl);
      $("dots").append(el("i", ""));
      continue;
    }
    [...from].forEach((c) => a.append(tile(c)));
    const at = firstDiff(from, to);
    [...to].forEach((c, i) => b.append(tile(c, i === at && kind !== "del" ? "chg " + kind : "")));
    if (kind === "del") b.insertBefore(tile(from[at], "ghost"), b.children[at] ?? null); // the removed letter fades where it stood
    const p = el("p", "");
    p.innerHTML = text;
    sl.append(h, a, el("div", "arrow", "↓"), b, p);
    $("slides").append(sl);
    $("dots").append(el("i", ""));
  }
}
function fillGoal(p) {
  $("goal-tee").replaceChildren(...[...p.start].map((c) => tile(c)));
  $("goal-pin").replaceChildren(...[...p.goal].map((c) => tile(c, "pin")));
  const mv = (k, t) => `<li><span class="lab ${KIND[k][0]}">${kindHtml(KIND[k])}</span><span>${t}</span></li>`;
  $("goal-text").innerHTML =
    `Turn <b>${p.start.toUpperCase()}</b> into <b>${p.goal.toUpperCase()}</b> one word at a time. Type a new word <b>one edit</b> away from the previous each play. An edit can be:<ul class="moves">${mv("~", "Change one letter")}${mv("+", "Insert a letter")}${mv("-", "Take a letter out")}</ul>Aim for as few edits as you can.`;
}
function goSlide(d, instant) {
  const last = SLIDES.length - 1,
    was = slideN;
  slideN = Math.max(0, Math.min(last, slideN + d));
  $("slides").style.transform = `translateX(${-100 * slideN}%)`;
  [...$("dots").children].forEach((x, i) => x.classList.toggle("on", i === slideN));
  navLabels();
  if (slideN !== was) demoCancel();
  if (slideN !== was && !instant) cue(d > 0 ? CUE.PAGE_NEXT : CUE.PAGE_BACK);
  if (onDemo() && (slideN !== was || instant)) demoStart(instant ? 900 : 700); // plays once the slide has slid in   // the demo always starts from the beginning
  if (slideN !== was || instant) {
    // the changed tile pops as its slide arrives
    $("slides")
      .children[slideN].querySelectorAll(".pin")
      .forEach((t, i) => pop(t, { duration: 300, delay: (instant ? 350 : 220) + i * 70 })); // goal slide: pin letters pop in
    const t = $("slides").children[slideN].querySelector(".chg, .ghost");
    if (t)
      anim(
        t,
        [
          { transform: "scale(.4) rotate(-10deg)", opacity: 0 },
          { transform: "scale(1.2)", offset: 0.6 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 420, delay: instant ? 350 : 220, easing: EASE.out },
      );
  }
}
$("h-next").addEventListener("click", helpNext);
$("h-prev").addEventListener("click", helpPrev);
$("help").addEventListener("close", demoCancel);
$("help").addEventListener("keydown", (e) => {
  // Enter / → play the next step, ← goes back (Enter on Back keeps its native meaning)
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter" && e.target !== $("h-prev")) {
    e.preventDefault();
    helpNext();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    helpNext();
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    helpPrev();
  }
});
{
  // swipe
  let x0 = null;
  const vp = document.querySelector("#help .vp");
  vp.addEventListener("pointerdown", (e) => {
    x0 = e.clientX;
  });
  vp.addEventListener("pointerup", (e) => {
    if (x0 != null && Math.abs(e.clientX - x0) > 40) goSlide(e.clientX < x0 ? 1 : -1);
    x0 = null;
  });
  vp.addEventListener("pointercancel", () => {
    x0 = null;
  });
}
function openHelp(at = 0) {
  // opens on slide `at` (default 1st), without a visible slide-back
  demoHeard = false;
  const sl = $("slides");
  slideN = 0;
  sl.style.transition = "none";
  goSlide(at, true);
  void sl.offsetWidth;
  sl.style.transition = "";
  openModal($("help"));
}
$("help-btn").addEventListener("click", () => openHelp());

// ---- history: lifetime stats per mode + the most recent finished games (games are logged from now on) ----
function fillHistory() {
  const log = load("oea:history", []),
    body = $("hist-body");
  body.replaceChildren();
  for (const [name, sk, m] of [
    ["Classic", "oea:stats", "c"],
    ["Bunker", "oea:stats:bunker", "b"],
  ]) {
    const s = load(sk, { played: 0, streak: 0, best: 0, birdies: 0, perfect: 0 }),
      sec = el("section", "hsec");
    sec.append(el("h3", "", name));
    const g = el("div", "hstats");
    for (const [k, lab] of [
      ["played", "played"],
      ["streak", "streak"],
      ["best", "best"],
      ["birdies", "birdies"],
      ["perfect", "pars"],
    ]) {
      const c = document.createElement("div");
      c.append(el("b", "", s[k] ?? 0), el("small", "", lab));
      g.append(c);
    }
    sec.append(g);
    const mine = log
      .filter((x) => x.m === m)
      .slice(-8)
      .reverse();
    if (mine.length) {
      const ul = el("ul", "hlog");
      for (const x of mine) {
        const li = document.createElement("li"),
          d = x.s - x.p;
        li.append(
          el("span", "", `#${x.n} · ${x.d}`),
          el(
            "span",
            d < 0 ? "u" : d > 0 ? "o" : "",
            `${x.s}/${x.p} ${d < 0 ? "birdie" : d === 0 ? "par" : "+" + d}${x.t ? " · mulligan" : ""}`,
          ),
        );
        ul.append(li);
      }
      sec.append(ul);
    } else sec.append(el("p", "hempty", "Finished games will be listed here."));
    body.append(sec);
  }
}
// ---- theme: light/dark toggle. The inline script in index.html sets <html data-theme> before first paint; the choice is remembered, and until one is made we follow the OS. ----
const osDark = matchMedia("(prefers-color-scheme:dark)");
function applyTheme(t, saved) {
  document.documentElement.dataset.theme = t;
  document.querySelector("meta[name=theme-color]").content = t === "dark" ? "#0b2314" : "#f4efe0";
  $("sw-dark").setAttribute("aria-checked", String(t === "dark"));
  if (saved) {
    try {
      localStorage.setItem("oea:theme", t);
    } catch {}
  }
}
applyTheme(document.documentElement.dataset.theme || (osDark.matches ? "dark" : "light"), false);
$("sw-dark").addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
  cue(document.documentElement.dataset.theme === "dark" ? CUE.THEME_DARK : CUE.THEME_LIGHT);
});
osDark.addEventListener?.("change", (e) => {
  let s = null;
  try {
    s = localStorage.getItem("oea:theme");
  } catch {}
  if (!s) applyTheme(e.matches ? "dark" : "light", false);
});

// ---- settings: sound and dark mode as switches (the sounds themselves live in src/sounds.js; haptics are unaffected) ----
const syncSoundSwitch = () => $("sw-sound").setAttribute("aria-checked", String(sounds.enabled));
syncSoundSwitch();
$("sw-sound").addEventListener("click", () => {
  sounds.setEnabled(!sounds.enabled);
  syncSoundSwitch();
  cue(CUE.SOUND_ON);
});
$("settings-btn").addEventListener("click", () => {
  syncSoundSwitch();
  openModal($("settings"));
});

$("hist-btn").addEventListener("click", () => {
  fillHistory();
  openModal($("history"));
});

// ---- archive: every past puzzle, playable as a throwaway round (?date= reloads the page in archive mode, which saves nothing) ----
const todayKey = dateKey(),
  BASE = location.pathname;
function goToday(e) {
  e.preventDefault();
  if (location.search) location.href = BASE + "#" + modeName();
  else {
    location.hash = modeName();
  }
}
function fillArchive() {
  const body = $("arch-body"),
    days = [];
  for (let d = new Date(todayKey + "T00:00:00"); ;) {
    d.setDate(d.getDate() - 1);
    const k = dateKey(d);
    if (puzzleNumber(k) < 1) break;
    days.push(k);
  }
  body.replaceChildren();
  if (!LIVE_DAY) {
    const a = el("a", "gold", "← Back to today's puzzle");
    a.href = "#" + modeName();
    a.addEventListener("click", goToday);
    body.append(a);
  }
  if (!days.length) return body.append(el("p", "hempty", "Past puzzles will appear here after the first day."));
  const played = new Map(load("oea:history", []).map((x) => [x.d + x.m, x])); // read-only: archive rounds never write history
  const wrap = el("div", "alog");
  let ul = null,
    month = "";
  for (const k of days) {
    const dt = new Date(k + "T00:00:00"),
      mo = dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (mo !== month) {
      month = mo;
      wrap.append(el("h4", "mh", mo));
      ul = el("ul", "");
      wrap.append(ul);
    }
    const when = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      n = puzzleNumber(k);
    const li = document.createElement("li"),
      tx = el("span", "", `#${n} · ${when}`);
    const done = [
      ["classic", "c", "Classic"],
      ["bunker", "b", "Bunker"],
    ]
      .map(([, c, nm]) => {
        const x = played.get(k + c);
        return x ? `${nm} ${x.s}` : null;
      })
      .filter(Boolean);
    if (done.length) tx.append(el("small", "", "✓ " + done.join(" · ")));
    li.append(tx);
    for (const [m, name, c] of [
      ["classic", "Classic", "c"],
      ["bunker", "Bunker", "b"],
    ]) {
      const a = el("a", "", name),
        x = played.get(k + c);
      a.href = `#${m}&date=${k}`;
      a.setAttribute("aria-label", `${name}, hole ${n}, ${when}${x ? `, played: ${x.s} strokes` : ""}`);
      li.append(a);
    }
    ul.append(li);
  }
  body.append(wrap);
}
$("arch-btn").addEventListener("click", () => {
  closeModal($("history"));
  fillArchive();
  openModal($("archive"));
  $("arch-t").focus();
});
$("archive").addEventListener("close", () => {
  if (!pointerNav) $("hist-btn").focus();
}); // keyboard users land back on the button that opened it
$("to-today").addEventListener("click", goToday);
$("arch-home").addEventListener("click", (e) => {
  if (state.replay) {
    e.preventDefault();
    endReplay();
  } else goToday(e);
});
function introHelp() {
  // first ever visit: the ? tutorial opens by itself, once; nothing else is added to the board
  let seen = false;
  try {
    seen = !!localStorage.getItem("oea:seen-help");
    localStorage.setItem("oea:seen-help", "1");
  } catch {}
  if (!seen && !BUNKER)
    setTimeout(() => {
      if (!modalOpen() && !state.done) openHelp();
    }, 400); // a first visit straight into Bunker gets the Bunker intro instead
}
function introBunker() {
  // first time in Bunker: show how the bunker tile works
  let seen = false;
  try {
    seen = !!localStorage.getItem("oea:seen-bunker");
    localStorage.setItem("oea:seen-bunker", "1");
  } catch {}
  if (!seen)
    setTimeout(() => {
      if (BUNKER) openHelp(1);
    }, 500);
}

// ---- stats + result ----
function recordStats() {
  if (!LIVE_DAY) return null; // an old ?date= puzzle is practice: it must not touch the streak, stats or history
  const s = load(statsKey(), { played: 0, streak: 0, best: 0, lastDay: null, perfect: 0 });
  if (s.lastDay === key) return s;
  const was0 = { streak: s.streak, best: s.best }; // totals before this game
  const prev = new Date(key + "T00:00:00");
  prev.setDate(prev.getDate() - 1);
  const kept = s.lastDay === dateKey(prev);
  s.streak = kept ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak);
  s.played++;
  s.lastDay = key;
  s.birdies ??= 0;
  s.perfect ??= 0; // older saves lack these
  const strokes = path().length - 1;
  if (strokes < puzzle.par) s.birdies++;
  else if (strokes === puzzle.par) s.perfect++;
  const log = load("oea:history", []);
  log.push({
    d: key,
    m: BUNKER ? "b" : "c",
    n: puzzle.number,
    s: strokes,
    p: puzzle.par,
    ...(state.tb ? { t: state.tb } : {}),
  });
  save("oea:history", log.slice(-90));
  save(statsKey(), s);
  const hit = strokes < puzzle.par,
    par = strokes === puzzle.par; // what this game added, so the scorecard can roll from the old totals
  return {
    ...s,
    was: {
      played: s.played - 1,
      streak: kept ? was0.streak : 0,
      best: was0.best,
      birdies: s.birdies - (hit ? 1 : 0),
      perfect: s.perfect - (par ? 1 : 0),
    },
  };
}
// The scorecard's "best path": a true-minimum route that leans on the known (FRIENDLY) words. Needs the full word graph (~0.3s to build),
// so it is built on first win, after the celebration has started, and each puzzle's answer is cached.
const RANK = new Map(KNOWN.map((w, i) => [w, i]));
let fullGraph = null;
const bests = new WeakMap();
function fillBest() {
  const p = puzzle,
    ol = $("best-path");
  const show = (b) => {
    if (puzzle !== p) return; // the player flipped modes meanwhile
    const n = b.path.length - 1,
      mine = path().length - 1;
    $("best-lbl").textContent = `Best path · ${n} stroke${n > 1 ? "s" : ""}${mine === n ? " · you found it" : ""}`;
    ol.replaceChildren(
      ...b.path.map((w, i) => {
        const li = el("li", i ? { "~": "sub", "+": "add", "-": "del" }[editKind(b.path[i - 1], w)] : "end");
        [...w].forEach((c, k) =>
          li.append(p.bunker && k === b.locks[i] ? el("span", "lk", c) : document.createTextNode(c)),
        );
        return li;
      }),
    );
  };
  const hit = bests.get(p);
  if (hit) return show(hit);
  $("best-lbl").textContent = "Best path";
  ol.replaceChildren(el("li", "wait", "•••"));
  setTimeout(() => {
    fullGraph ??= new WordGraph(DICTIONARY);
    const b = bestPath(fullGraph, p.start, p.goal, RANK, p.bunker ? p.lock : -1);
    if (b) {
      bests.set(p, b);
      show(b);
    }
  }, 60);
}
let finalStats = null,
  counted = false;
/** The link that goes out with a share: this page (plus #bunker in Bunker mode), no query, so a practice ?date= link never leaks. */
const shareUrl = () => location.origin + location.pathname.replace(/index\.html$/, "") + (BUNKER ? "#bunker" : "");
function fillResult() {
  const moves = path().length - 1;
  $("r-lbl").textContent =
    `${BUNKER ? "Bunker" : "Hole"} #${puzzle.number} · ${$("date").textContent}${state.replay ? " · Replay" : LIVE_DAY ? "" : " · Archive"}`;
  $("r-num").textContent = moves;
  $("r-par").textContent = `strokes · par ${puzzle.par}`;
  $("r-pips").replaceChildren(
    ...Array.from({ length: Math.max(puzzle.par, moves) }, (_, i) =>
      el(
        "i",
        i < moves
          ? { "~": "s", "+": "p", "-": "m" }[editKind(path()[i], path()[i + 1])] + (i >= puzzle.par ? " over" : "")
          : "left",
      ),
    ),
  ); // one pip per stroke in that edit's colour (gold swap, green add, red remove: the share card's pips and emoji match); a ring marks strokes past par; hollow = under par
  $("result-title").textContent = scoreName(moves, puzzle.par).toUpperCase(); // same names as the share card
  const tb = state.tb,
    note = $("tk-note");
  note.className = tb ? "pencil" : "seal";
  note.innerHTML = tb
    ? `Mulligan Used <small>· the score stands</small>`
    : "✓ Clean card <small>· no mulligans</small>";
  const tag = state.replay ? "replay" : LIVE_DAY ? "" : "archive",
    practice = !!tag;
  if (state.replay) {
    // the saved score, so a worse replay never reads as a failure of the real one
    const o = state.replay.orig.path.length - 1;
    note.className = "pencil";
    note.innerHTML = `Your saved score: ${o} (${scoreName(o, puzzle.par).toLowerCase()}) <small>· replays aren't saved</small>`;
  }
  $("share-text").textContent = shareText(puzzle, path(), {
    url: shareUrl(),
    streak: practice ? 0 : (finalStats?.streak ?? 0),
    tb,
    tag,
  });
  for (const id of ["stats", "badge", "countdown"]) $(id).hidden = practice; // archive plays and replays leave no trace: no stats, streak or countdown
  $("to-today").hidden = LIVE_DAY;
  $("to-card").hidden = !state.replay;
  const s = finalStats,
    b = $("badge");
  document.querySelectorAll("#stats [data-s]").forEach((n) => {
    n.textContent = s ? (s.was?.[n.dataset.s] ?? s[n.dataset.s]) : 0;
  }); // show the old totals first, never a 0 that then jumps
  b.hidden = practice || !(s && s.streak >= 2);
  if (!b.hidden) b.textContent = `🔥 ${s.streak}-day streak${s.streak === s.best ? " · personal best!" : ""}`;
  fillBest();
  tickCountdown();
  const other = BUNKER ? "classic" : "bunker",
    g = load(gameKey(other), null),
    nm = other === "bunker" ? "Bunker" : "Classic";
  const otherDone = sessions[other]?.state.done || (LIVE_DAY && g && g.d === key && g.path?.at?.(-1) === g.goal);
  $("othermode").textContent = otherDone
    ? `See today's ${nm} result`
    : other === "bunker"
      ? "Now try Bunker: one tile is stuck"
      : "Now try Classic";
  $("othermode").dataset.mode = other;
}
function playStats() {
  // numbers roll up the first time the scorecard opens; afterwards they just sit there
  const s = finalStats;
  if (!s || counted) return;
  counted = true;
  countUp($("r-num"), path().length - 1, 450, 60);
  [...$("r-pips").children].forEach((p, i) => pop(p, { duration: 220, delay: 100 + i * 45 }));
  anim(
    $("result-title"),
    [
      { transform: "scale(.5) rotate(-6deg)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 340, delay: 160, easing: EASE.spring },
  );
  const vd = $("result-title");
  vd.classList.remove("sheen");
  void vd.offsetWidth;
  if (!calm.matches) setTimeout(() => vd.classList.add("sheen"), 480); // foil glint after the stamp lands
  document
    .querySelectorAll("#stats [data-s]")
    .forEach((n, i) => countUp(n, s[n.dataset.s], 500, 300 + i * 60, s.was?.[n.dataset.s] ?? s[n.dataset.s])); // old total -> new total
  cue(CUE.RESULT_STAMP, { delay: 0.16 }); // the verdict lands
  cue(CUE.RESULT_GLINT, { tier: gradeOf(path().length - 1), delay: 0.48 }); // the foil glint
  for (let i = 0; i < 5; i++) cue(CUE.RESULT_TICK, { i, delay: 0.06 + i * 0.09 }); // the numbers rolling
  if (!$("badge").hidden) cue(CUE.RESULT_STREAK, { best: s.streak === s.best, delay: 0.56 });
  const b = $("badge");
  if (!b.hidden)
    anim(
      b,
      [
        { transform: "scale(.4) rotate(-8deg)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 340, delay: 560, easing: EASE.spring },
    );
}
function tickCountdown() {
  const n = new Date(),
    next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.max(0, Math.floor((next - n) / 1000)),
    p = (x) => String(x).padStart(2, "0");
  $("countdown").textContent = `Next puzzle in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
function checkNewDay() {
  if (LIVE_DAY && dateKey() !== loadedOn) location.reload();
} // the game is saved, so a reload at midnight loses nothing
setInterval(() => {
  if (state.done) tickCountdown();
  checkNewDay();
}, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkNewDay();
});
new MutationObserver(() => {
  if ($("result").open) playStats();
}).observe($("result"), { attributes: true, attributeFilter: ["open"] });

// ---- a stroke lands. The draft's own tiles + label are moved into the committed row (same elements, same spot), so they
//      visibly *become* the stroke: dashed → solid, a little hop, label stamps on. ----
const GAP_MS = 450,
  GAP_OPEN = 130 / GAP_MS,
  GAP_HOLD = 260 / GAP_MS; // removed-letter choreography: open 0–130ms, hold, close 260–450ms (was 1600ms, then 700ms)
function enter(row) {
  anim(
    row.firstElementChild,
    [
      { transform: "scale(1.45) rotate(-7deg)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 260, easing: EASE.spring },
  );
  const ghost = row.querySelector(".ghost"),
    slid = new Set();
  if (ghost) {
    // old word shows with the removed letter in red, then the tiles to its right slide left over it
    const at = parseInt(ghost.style.gridColumn, 10),
      tl = ghost.parentElement;
    const step = ghost.offsetWidth + (parseFloat(getComputedStyle(tl).columnGap) || 0);
    const done = () => ghost.remove();
    row._lag = calm.matches ? 0 : GAP_MS + 60;
    if (calm.matches) done();
    else {
      let last = null;
      // the word opens a gap for the red tile (0–200ms), holds, then closes over it (400–700ms): same clock as the ghost's own animation
      const open = [
        { transform: "translateX(0)", easing: EASE.out },
        { transform: `translateX(${step}px)`, offset: GAP_OPEN, easing: "linear" },
        { transform: `translateX(${step}px)`, offset: GAP_HOLD, easing: EASE.soft },
        { transform: "translateX(0)" },
      ];
      [...tl.children].forEach((t) => {
        if (t !== ghost && parseInt(t.style.gridColumn, 10) >= at) {
          slid.add(t);
          last = anim(t, open, { duration: GAP_MS, delay: 60, easing: "linear" });
        }
      });
      // one animation for the ghost: pops in (0–360ms), holds, then fades as the word slides over it (900–1600ms)
      const tail = !slid.size; // last letter removed: nothing slides over it, so it tucks left under the word's new last tile instead
      const fade = anim(
        ghost,
        [
          { transform: "scale(.4) rotate(-10deg)", opacity: 0, easing: EASE.spring },
          { transform: "none", opacity: 1, offset: GAP_OPEN, easing: "linear" },
          { transform: "none", opacity: 1, offset: GAP_HOLD, easing: tail ? EASE.soft : "linear" },
          { transform: tail ? `translateX(${-step}px)` : "none", opacity: 0 },
        ],
        { duration: GAP_MS, delay: 60, easing: "linear", fill: "both" },
      );
      (last || fade).finished.then(done, done);
    }
  }
  [...row.querySelectorAll(".t")].forEach((t, i) => {
    if (t === ghost || slid.has(t)) return;
    if (t.classList.contains("chg"))
      anim(
        t,
        [{ transform: "scale(1)" }, { transform: "scale(1.22) rotate(3deg)", offset: 0.45 }, { transform: "none" }],
        { duration: 380, easing: EASE.out },
      );
    else bump(t, 1.06, { delay: i * 20, duration: 180 });
  });
}
function morphInto(row, li) {
  const tiles = row.lastElementChild;
  [...tiles.children]
    .filter((t) => !t.classList.contains("ghost"))
    .forEach((nt, k) => {
      const t = dEls[k];
      if (!t) return;
      t.style.gridColumn = nt.style.gridColumn;
      t.style.gridRow = nt.style.gridRow;
      t.className = nt.className;
      t.removeAttribute("data-i");
      nt.replaceWith(t);
    });
  const dl = li.firstElementChild,
    rl = row.firstElementChild;
  dl.className = rl.className;
  dl.innerHTML = rl.innerHTML;
  delete dl.dataset.k;
  rl.replaceWith(dl);
  li.prepend(el("span", "lab"));
  dEls = [];
  draft = [];
  stop = 0;
  wasOk = false;
}

/** The score as a name the sound library understands. */
const gradeOf = (moves) =>
  moves < puzzle.par ? "birdie" : moves === puzzle.par ? "par" : moves === puzzle.par + 1 ? "bogey" : "rough";

function celebrate(row, moves) {
  const st = state; // the player may flip modes before the scorecard opens
  const over = moves - puzzle.par,
    tier = over <= 0 ? "par" : over === 1 ? "bogey" : "rest";
  const ts = [...row.querySelectorAll(".t:not(.ghost)")];
  const lag = row._lag || 0,
    grade = gradeOf(moves);
  cue(CUE.CELEBRATE, { tier: grade });
  ts.forEach((_, i) => cue(CUE.WIN_NOTE, { tier: grade, i, n: ts.length, delay: (280 + lag + i * 70) / 1000 })); // one note per tile, on the same clock as the hop
  setTimeout(() => row.classList.add("won"), 200 + lag); // tiles fade to pine after they've locked in
  const hop = tier === "par" ? 14 : tier === "bogey" ? 10 : 6; // a lift, not a leap: the whole word stays readable
  ts.forEach((t, i) =>
    anim(
      t,
      [{ transform: "none" }, { transform: `translateY(-${hop}px) scale(1.1)`, offset: 0.4 }, { transform: "none" }],
      { duration: 560, delay: 280 + lag + i * 70, easing: EASE.soft },
    ),
  );
  const r = row.getBoundingClientRect(),
    cy = r.top + r.height / 2;
  if (tier !== "rest")
    [...$("pips").children].forEach((p, i) =>
      bump(p, 1.7, { delay: 250 + i * 60, duration: 320, easing: EASE.spring }),
    ); // pips ripple
  const peak = lag + 280 + Math.max(0, ts.length - 1) * 35 + 220; // when the middle of the wave is at the top of its hop
  if (tier === "par") {
    const gold = ["#c9a227", "#e6c34a", "#1f7a40", "#c0392b", "#d9c27a", "#f4efe0"];
    setTimeout(() => {
      confetti(r.left + r.width / 2, cy, gold, 40, 1.05);
      cue(CUE.CONFETTI, { tier: grade });
    }, peak); // one burst, launched from the finished word
  } else if (tier === "bogey") {
    setTimeout(() => {
      confetti(r.left + r.width / 2, cy, ["#d9c27a", "#c9a227", "#f4efe0"], 16, 0.8);
      cue(CUE.CONFETTI, { tier: grade });
    }, peak); // a small, muted pop
  }
  setTimeout(
    () => {
      if (state === st && st.done) openModal($("result"));
    },
    calm.matches ? 250 : lag + (tier === "par" ? 700 : 550),
  ); // let the player see the finished word land   // wait for the removed-letter gap, then the wave
}

// the keyboard slides away and is replaced by a "show scorecard" bar (no empty gap)
function retireKeyboard() {
  const dock = $("dock"),
    kb = $("kb"),
    bar = $("resbar");
  const swap = () => {
    dock.classList.add("done");
    bar.hidden = false;
    anim(bar, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 380, easing: EASE.spring });
  };
  const a = anim(
    kb,
    [
      { transform: "none", opacity: 1 },
      { transform: "translateY(45%)", opacity: 0 },
    ],
    { duration: 240, easing: "ease-in", fill: "forwards" },
  );
  if (a)
    a.onfinish = () => {
      swap();
      a.cancel();
    };
  else swap();
}

$("prompt").addEventListener("click", () => {
  if ($("prompt").classList.contains("ok")) {
    flash("go");
    submit();
  }
});
function submit() {
  if (!ready || state.done) return;
  const r = BUNKER ? checkBunkerMove(current(), lockIdx(), word(), DICT) : checkMove(current(), word(), DICT);
  if (!r.ok) return rejectDraft(r.reason, r.lockAt);
  const li = $("draft"),
    goal = $("chain").querySelector(".goal"),
    top0 = li.getBoundingClientRect().top,
    goal0 = goal?.getBoundingClientRect().top,
    prev = current();
  state.path.push(r.word);
  if (BUNKER) state.locks.push(r.locks);
  persist();
  const row = rowEl(prev, r.word, BUNKER ? r.locks : [], true);
  li.before(row);
  morphInto(row, li);
  updateHud(true);
  cue(STROKE_CUE[editKind(prev, r.word)]);
  if (r.word === puzzle.goal) {
    cue(CUE.HOLED_OUT, { delay: 0.09 }); // the ball drops in the cup, just after the stroke lands
    state.done = true;
    if (!state.replay) finalStats = recordStats(); // a replay is a throwaway round: it never touches stats, history or the saved game
    persist();
    li.remove();
    prompt("");
    if (goal) {
      // the flag row has done its job: it rises into the draft's slot while fading out, then goes
      const g = anim(
        goal,
        [
          { transform: "none", opacity: 1 },
          { transform: "translateY(-10px)", opacity: 0 },
        ],
        { duration: 260, easing: EASE.out, fill: "forwards" },
      );
      g
        ? g.finished.then(
            () => goal.remove(),
            () => goal.remove(),
          )
        : goal.remove();
    }
    fillResult();
    enter(row);
    celebrate(row, path().length - 1);
    retireKeyboard();
    return;
  }
  if (path().length - 1 === puzzle.par + 1) cue(CUE.OVER_PAR, { delay: 0.12 }); // the stroke that goes past par
  // the (now empty) draft row drops one line; start it where it was and let it slide
  anim(li, [{ transform: `translateY(${top0 - li.getBoundingClientRect().top}px)` }, { transform: "none" }], {
    duration: 300,
    easing: EASE.out,
  });
  if (goal)
    anim(goal, [{ transform: `translateY(${goal0 - goal.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      delay: 40,
      easing: EASE.out,
    }); // the flag row follows the draft down, a beat behind
  renderSlot();
  enter(row);
  keepVisible(li);
}

function press(k, repeat) {
  // repeat: a held backspace
  if (!ready || state.done) return;
  if (k === "go") return submit();
  const first = snap(dEls),
    n0 = draft.length,
    s0 = stop;
  if (k === "clear") {
    wipe(false);
    if (n0) cue(CUE.ROW_CLEAR);
  } else if (k === "back" || k === "del") {
    removeAtStop(k === "del");
    if (draft.length < n0) cue(repeat ? CUE.TILE_REPEAT : CUE.TILE_REMOVE, repeat ? { v: 0.5 } : {});
  } else if (k === "left") stop = Math.max(0, stop - 1);
  else if (k === "right") stop = Math.min(draft.length * 2, stop + 1);
  else if (k === "home") stop = 0;
  else if (k === "end") stop = draft.length * 2;
  else if (stop & 1) {
    setTile(stop >> 1, k);
    stop++;
    cue(CUE.TILE_REPLACE, { letter: k });
  } // replace the selected tile
  else if (draft.length < MAXLEN) {
    insertTile(stop >> 1, k);
    stop += 2;
    cue(CUE.TILE_PLACE, { letter: k });
  } else {
    wobble($("draft"));
    cue(CUE.ROW_FULL);
    return renderSlot(`Up to ${MAXLEN} letters`);
  }
  if (stop !== s0 && draft.length === n0 && !/^[a-z]$/.test(k)) cue(CUE.CARET_MOVE); // arrows / Home / End
  renderSlot();
  glide(dEls, first); // neighbours slide into their new columns
}

// tap a typed letter to select it (typing replaces it); tap its left edge to insert before it; tap a selected letter again to insert after it
$("chain").addEventListener("click", (e) => {
  const t = e.target.closest("#draft .t:not(.gone)");
  if (!t || state.done) return;
  const i = +t.dataset.i,
    r = t.getBoundingClientRect();
  stop = e.clientX < r.left + r.width * 0.35 ? i * 2 : stop === i * 2 + 1 ? i * 2 + 2 : i * 2 + 1;
  cue(CUE.CARET_MOVE);
  renderSlot();
});

// ---- on-screen keyboard (Wordle layout; CSS shows it only on small/touch screens) ----
const LABEL = { back: "⌫", go: "ENTER" };
const ARIA = { back: "backspace", go: "submit" };
const kbBtn = {};
for (const row of [[..."qwertyuiop"], [..."asdfghjkl"], ["go", ..."zxcvbnm", "back"]]) {
  const r = el("div", "r");
  for (const k of row) {
    const b = el("button", k === "go" ? "go" : k === "back" ? "wide" : "", LABEL[k] ?? k);
    b.type = "button";
    b.dataset.k = k;
    b.setAttribute("aria-label", ARIA[k] ?? k);
    kbBtn[k] = b;
    r.append(b);
  }
  $("kb").append(r);
}
// Act on pointer-down (no 300ms click delay, and the cap visibly sinks in the same frame). Holding ⌫ repeats.
// `.down` is set from JS rather than relying on :active, which iOS delays. Pointers are tracked by id so two thumbs work.
const kpv = el("div", "", "");
kpv.id = "kpv";
kpv.setAttribute("aria-hidden", "true");
$("kb").append(kpv);
let kpvFor = null;
function preview(b) {
  // touch only: your thumb hides the key, so show the letter above it
  const kr = $("kb").getBoundingClientRect(),
    r = b.getBoundingClientRect();
  kpv.textContent = b.dataset.k;
  kpv.style.left = Math.max(2, Math.min(kr.width - 58, r.left - kr.left + r.width / 2 - 28)) + "px";
  kpv.style.top = r.top - kr.top - 70 + "px";
  kpv.style.opacity = 1;
  kpvFor = b;
  anim(kpv, [{ transform: "translateY(8px) scale(.75)" }, { transform: "none" }], {
    duration: 110,
    easing: EASE.spring,
  });
}
let repeat;
const downs = new Map();
const stopRepeat = () => {
  clearTimeout(repeat);
  clearInterval(repeat);
};
const release = (e) => {
  const b = downs.get(e.pointerId);
  b?.classList.remove("down");
  downs.delete(e.pointerId);
  if (b && b === kpvFor) {
    kpv.style.opacity = 0;
    kpvFor = null;
  }
  if (!downs.size) stopRepeat();
};
$("kb").addEventListener("pointerdown", (e) => {
  const b = e.target.closest("button[data-k]");
  if (!b) return;
  b.classList.add("down");
  downs.set(e.pointerId, b);
  press(b.dataset.k);
  if (e.pointerType !== "mouse" && b.dataset.k.length === 1) preview(b);
  if (b.dataset.k === "back") {
    stopRepeat();
    repeat = setTimeout(() => {
      repeat = setInterval(() => press("back", true), 60);
    }, 380);
  }
});
for (const ev of ["pointerup", "pointercancel", "pointerleave"]) $("kb").addEventListener(ev, release);
$("kb").addEventListener("mousedown", (e) => e.preventDefault()); // keep focus off the buttons so the hardware keyboard keeps working
$("kb").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-k]");
  if (b && e.detail === 0) press(b.dataset.k);
}); // keyboard-activated only
$("kb").addEventListener("contextmenu", (e) => e.preventDefault());

// physical keyboard — also presses the matching on-screen key so both feel like one instrument
function flash(k) {
  const b = kbBtn[k];
  if (!b) return;
  b.classList.add("down");
  setTimeout(() => b.classList.remove("down"), 90);
}
document.addEventListener("keydown", (e) => {
  if (modalOpen()) return; // Esc/Enter/Tab belong to the dialog
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter") {
    if (e.target.closest?.("button, summary")) return;
    e.preventDefault();
    flash("go");
    return submit();
  }
  if (e.key === "Backspace") {
    e.preventDefault();
    flash("back");
    return press("back");
  }
  if (e.key === "Escape") return press("clear");
  const nav = { ArrowLeft: "left", ArrowRight: "right", Delete: "del", Home: "home", End: "end" }[e.key];
  if (nav) {
    e.preventDefault();
    return press(nav);
  }
  if (e.key.length === 1 && !/[a-zA-Z]/.test(e.key) && e.key !== " " && ready && !state.done) {
    wobble($("draft"));
    cue(CUE.KEY_REJECTED);
    return renderSlot("Letters only, please");
  }
  if (/^[a-zA-Z]$/.test(e.key)) {
    e.target.closest?.("button, summary")?.blur();
    const k = e.key.toLowerCase();
    flash(k);
    press(k);
  } // typing always plays, even if a button still has focus
});

const flashLabel = (b, msg, was, bad) => {
  b.textContent = msg;
  bad ? wobble(b) : bump(b, 1.08);
  setTimeout(() => (b.textContent = was), 1600);
};
// The scorecard image: share sheet where files are supported (phones), else copy the PNG, else download it.
let cardCache = null,
  cardUrl = null;
function showCard(file, copied) {
  $("card-note").textContent = copied
    ? "✓ Copied to your clipboard. Paste it anywhere."
    : matchMedia("(hover:hover) and (pointer:fine)").matches
      ? "Right-click the card to save or copy it."
      : "Press and hold the card (or right-click it) to save or copy it.";
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = URL.createObjectURL(file);
  $("card-img").src = cardUrl;
  openModal($("cardview"));
}
async function cardFile() {
  const id = `${modeName()}:${key}:${path().join(",")}`;
  if (cardCache?.id !== id) {
    const cv = await renderCard(puzzle, path(), {
      date: $("date").textContent,
      mulligan: state.tb > 0,
      streak: state.replay || !LIVE_DAY ? 0 : (finalStats?.streak ?? 0),
      tag: state.replay ? "replay" : LIVE_DAY ? "" : "archive",
      scoreName,
      url: shareUrl().replace(/^https?:\/\/(www\.)?/, ""),
    });
    cardCache = {
      id,
      file: new File([await cardBlob(cv)], `word-golf-${modeName()}-${puzzle.number}.png`, { type: "image/png" }),
    };
  }
  return cardCache.file;
}
$("share").addEventListener("click", async () => {
  const b = $("share"),
    was = "Share";
  b.disabled = true;
  b.textContent = "Drawing…";
  cue(CUE.SHARE_TAP);
  try {
    const file = await cardFile();
    // files only: pairing a file with text makes the share sheet's Copy put the image on the clipboard twice (the card already carries the score and URL)
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      b.textContent = was;
      cue(CUE.SHARE_OK);
    } else if (navigator.clipboard?.write && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
      b.textContent = was;
      cue(CUE.SHARE_OK);
      showCard(file, true);
    } else showCard(file);
  } catch (e) {
    if (e?.name === "AbortError")
      b.textContent = was; // the user closed the share sheet
    else if (e?.name === "NotAllowedError" || e?.name === "SecurityError") {
      b.textContent = was;
      showCard(await cardFile());
    } // embedded/sandboxed: no share or clipboard, so show the image to save by hand
    else {
      flashLabel(b, "Couldn't share", was, true);
      cue(CUE.SHARE_FAIL, { v: 0.6 });
    }
  }
  b.disabled = false;
});

// ---- restart: one button back to the tee word. The score is never touched; a hole with no restarts earns a "clean card", otherwise the card says Mulligan Used. ----
function remount() {
  const d0 = $("draft")?.getBoundingClientRect().top,
    g0 = $("chain").querySelector(".goal")?.getBoundingClientRect().top; // where the rows below the strokes were
  const m = mount(puzzle, state, { finalStats });
  persist();
  // the draft and flag rows glide to their new spots (as they do when a stroke lands), instead of jumping; the strokes above don't move
  if (d0 != null)
    anim(m.draft, [{ transform: `translateY(${d0 - m.draft.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      easing: EASE.out,
    });
  const goal = $("chain").querySelector(".goal");
  if (goal && g0 != null)
    anim(goal, [{ transform: `translateY(${g0 - goal.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      delay: 40,
      easing: EASE.out,
    });
  keepVisible(m.draft);
}
// Both buttons are two-tap: the first tap arms the button ("Confirm", red, 3 s), the second does it. A stroke, a mode flip or arming the other button cancels it.
let armT,
  armed = null;
const BTN_LABEL = { "t-restart": "Restart", "t-undo": "Undo" };
const disarm = () => {
  clearTimeout(armT);
  if (armed) {
    armed.classList.remove("arm");
    armed.lastElementChild.textContent = BTN_LABEL[armed.id];
  }
  armed = null;
};
function confirmed(id) {
  // true on the second tap
  const b = $(id);
  if (armed === b) {
    disarm();
    return true;
  }
  disarm();
  armed = b;
  b.classList.add("arm");
  b.lastElementChild.textContent = "Confirm";
  armT = setTimeout(disarm, 3000);
  cue(CUE.RESTART_ARM);
  return false;
}
const canMulligan = () => ready && !switching && !state.done && path().length >= 2 && !modalOpen();
function restart() {
  // back to the tee word
  if (!canMulligan() || !confirmed("t-restart")) return;
  state.tb++;
  state.path = [puzzle.start];
  state.locks = [[puzzle.lock]];
  remount();
  cue(CUE.RESTART_GO);
}
// Undo: take back the last stroke. Same solve behaviour as Restart: the score stands and the hole counts as a mulligan.
function undo() {
  if (!canMulligan() || !confirmed("t-undo")) return;
  state.tb++;
  state.path.pop();
  state.locks.pop();
  remount();
  cue(CUE.RESTART_GO);
}
function syncTray() {
  const can = ready && !state.done && path().length > 1,
    tb = state.tb;
  disarm(); // any board change (a stroke, a mode flip) cancels an armed button
  $("t-restart").disabled = !can;
  $("t-undo").disabled = !can;
  const c = $("t-chip"),
    html = tb
      ? `<b class="pencil">Mulligan</b><small>used</small>`
      : `<b class="seal">✓ Clean</b><small>no mulligans</small>`;
  if (c.innerHTML !== html) c.innerHTML = html;
}
$("t-restart").addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus off the button so the hardware keyboard keeps typing
$("t-restart").addEventListener("click", restart);
$("t-undo").addEventListener("pointerdown", (e) => e.preventDefault());
$("t-undo").addEventListener("click", undo);

// ---- boot + mode switching: nothing here reloads the page ----
const modeName = () => (BUNKER ? "bunker" : "classic");
const sessions = {}; // each mode keeps its own game while you play the other
const fresh = (p) => ({ path: [p.start], locks: [[p.lock]], done: false, tb: 0 });
const puzzleFor = (mode) => {
  const hit = (mode === "bunker" ? BUNKERS : PUZZLES)[key];
  return hit
    ? {
        key,
        number: puzzleNumber(key),
        start: hit[0],
        goal: hit[1],
        par: hit[2],
        lock: mode === "bunker" ? hit[3] : -1,
        bunker: mode === "bunker",
      }
    : null;
};
function computePuzzle(mode) {
  // date outside the pre-built tables: ~1s graph search
  const f = new WordGraph(FRIENDLY),
    full = new WordGraph(DICTIONARY),
    known = new WordGraph(KNOWN);
  return mode === "bunker"
    ? dailyBunker(key, { friendly: f, common: COMMON, full, known })
    : { ...dailyPuzzle(key, { friendly: f, common: COMMON, full, known }), lock: -1, bunker: false };
}

/** The pin: the goal word, planted at the bottom of the chain so the player always sees where the hole is. */
function goalRow(p) {
  const li = el("li", "goal"),
    lab = el("span", "lab flag"),
    tiles = el("div", "tiles");
  lab.innerHTML =
    '<svg viewBox="2 0 11.5 18" width="9.4" height="15" aria-hidden="true"><path d="M3 1v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M3.5 1.5l10 3.5-10 3.5z" fill="#c0392b"/></svg><span class="w"> pin</span>';
  [...p.goal].forEach((c, i) => {
    const t = tile(c, BUNKER && c === p.start[p.lock] ? "lock" : "pin");
    t.style.gridColumn = i + 1;
    tiles.append(t);
  });
  li.append(lab, tiles);
  return li;
}

/** The gold strip that says this round is not saved: an archive day, or a replay of today's hole. */
function syncBanner() {
  const r = state.replay,
    on = !!r || !LIVE_DAY,
    b = $("arch-banner");
  b.hidden = !on;
  if (!on) return;
  $("ab-t").textContent = r ? "Replay round" : "Archive round";
  $("ab-s").textContent = r ? `Not saved · your score: ${r.orig.path.length - 1}` : "Not saved · leaving restarts it";
  const a = $("arch-home");
  a.textContent = r ? "Done ›" : "Today ›";
  a.href = "#" + modeName();
  a.setAttribute("aria-label", r ? "Done: back to my saved scorecard" : "Back to today's puzzle");
}

/** Put a puzzle + game state on screen (HUD, every played row, the draft, and the keyboard or "show scorecard" bar). */
function mount(p, st, ses) {
  puzzle = p;
  state = st;
  finalStats = ses?.finalStats ?? null;
  counted = false;
  $("hud").classList.remove("loading");
  $("h-tee").replaceChildren(
    ...[...p.start].map((c, i) => (BUNKER && i === p.lock ? el("span", "lk", c) : document.createTextNode(c))),
  );
  const lockCh = BUNKER ? p.start[p.lock] : null;
  $("h-pin").replaceChildren(
    ...[...p.goal].map((c) => (c === lockCh ? el("span", "lk", c) : document.createTextNode(c))),
  ); // the stuck letter, wherever it can land in the goal
  $("h-par").textContent = p.par;
  const rows = st.path.map((w, i) => rowEl(i ? st.path[i - 1] : null, w, BUNKER ? st.locks[i] : []));
  dEls = [];
  draft = [];
  stop = 0;
  wasOk = false;
  lastPrompt = "";
  prompt("");
  const d = el("li", "draft");
  d.id = "draft";
  d.append(el("span", "lab"), el("div", "tiles"));
  $("chain").replaceChildren(...rows, ...(st.done ? [] : [d, goalRow(p)]));
  $("pips").replaceChildren();
  $("h-strokes").textContent = "";
  updateHud(false);
  const dock = $("dock");
  dock.classList.toggle("done", st.done);
  $("resbar").hidden = !st.done;
  if (st.done) {
    rows.at(-1).classList.add("won");
    fillResult();
  } else renderSlot();
  buildSlides();
  fillGoal(p);
  syncBanner();
  ready = true;
  syncTray();
  return { rows, draft: d };
}

/** First load: HUD words drop in, the tee tiles pop one by one, then the draft row fades up. */
function intro({ rows, draft: d }) {
  for (const id of ["h-tee", "h-pin"])
    anim(
      $(id),
      [
        { transform: "translateY(-8px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, delay: id === "h-pin" ? 90 : 0 },
    );
  const first = rows[0];
  pop(first.firstElementChild, { duration: 260 });
  [...first.querySelectorAll(".t")].forEach((t, i) => pop(t, { duration: 300, delay: 90 + i * 45 }));
  anim(
    d,
    [
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 360, delay: 300 },
  );
  const g = $("chain").querySelector(".goal"); // the pin is planted last: its letters drop in
  if (g) {
    [...g.querySelectorAll(".t")].forEach((t, i) =>
      anim(
        t,
        [
          { transform: "translateY(-14px) scale(.8)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 380, delay: 420 + i * 55, easing: EASE.spring },
      ),
    );
  }
}

function showSkeleton() {
  ready = false;
  $("hud").classList.add("loading");
  $("h-tee").textContent = "·····";
  $("h-pin").textContent = "····";
  const sk = el("li", ""),
    tl = el("div", "tiles");
  sk.append(el("span", "lab wait", "•••"), tl);
  for (let i = 0; i < 5; i++) {
    const t = tile("", "sk");
    t.style.gridColumn = i + 1;
    tl.append(t);
  }
  $("chain").replaceChildren(sk);
}

/** Load today's puzzle for `mode`: pre-built (instant) or computed after a paint, behind a skeleton. */
function loadMode(mode, then) {
  const ses = sessions[mode];
  if (ses) return then(ses.puzzle, ses.state, ses);
  const start = (q) => {
    const r = restore(mode, q);
    return r ? then(q, r.st, r.st.done ? { finalStats: r.stats } : null) : then(q, fresh(q), null);
  };
  const p = puzzleFor(mode);
  if (p) return start(p);
  showSkeleton();
  requestAnimationFrame(() => setTimeout(() => start(computePuzzle(mode)), 0));
}

// the pill's gold highlight slides (FLIP: jump to the new spot, animate from the old one)
function placeThumb(animate) {
  const th = $("m-thumb"),
    a = $(BUNKER ? "m-bunker" : "m-classic");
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
  ]) {
    const on = (mode === "bunker") === BUNKER;
    $(id).classList.toggle("on", on);
    on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current");
  }
}

let switching = false,
  pendingMode = null; // a tap during a switch is queued, so the last tap wins
function switchMode(mode) {
  if (switching) {
    pendingMode = mode;
    return;
  }
  if (mode === modeName()) return;
  switching = true;
  ready = false;
  sessions[modeName()] = { puzzle, state, finalStats };
  closeModal($("result"));
  closeModal($("help"));
  const dir = mode === "bunker" ? 1 : -1,
    parts = [$("hud"), $("chain")];
  BUNKER = mode === "bunker";
  cue(BUNKER ? CUE.MODE_BUNKER : CUE.MODE_CLASSIC);
  document.body.classList.toggle("bunker", BUNKER); // header edge colour eases over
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
        pop(m.rows[0].firstElementChild, { duration: 260 });
        [...m.rows[0].querySelectorAll(".t")].forEach((t, i) => pop(t, { duration: 260, delay: 140 + i * 40 }));
      }
      switching = false;
      if (BUNKER) introBunker();
      if (pendingMode && pendingMode !== modeName()) {
        const q = pendingMode;
        pendingMode = null;
        switchMode(q);
      } else pendingMode = null;
    });
  };
  outs[0] ? outs[0].finished.then(swap, swap) : swap();
}

$("hole").textContent = puzzleNumber(key);
$("date").textContent = new Date(key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
for (const [id, mode] of [
  ["m-classic", "classic"],
  ["m-bunker", "bunker"],
]) {
  const a = $(id);
  a.href = "#" + mode;
  a.addEventListener("click", (e) => {
    e.preventDefault();
    switchMode(mode);
  });
}
addEventListener("hashchange", () => {
  const want = hashDate() ?? queryDate,
    h = hashMode();
  if ((want ?? null) !== (LIVE_DAY ? null : key)) {
    location.reload();
    return;
  } // a different archive day (or back to today) needs a fresh page
  if (h === "bunker" || h === "classic") switchMode(h);
}); // back button / edited URL
addEventListener("resize", () => placeThumb(false));
document.fonts?.ready.then(() => placeThumb(false));
placeThumb(false);
loadMode(modeName(), (p, st, ses) => {
  const m = mount(p, st, ses);
  intro(m);
  if (BUNKER) introBunker();
  introHelp();
});
