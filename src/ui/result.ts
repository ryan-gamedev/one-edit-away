import { nth } from "./dom";
import { $, el } from "./dom";
import {
  WordGraph,
  bestPath,
  dateKey,
  editKind,
  editKinds,
  shareCode,
  shareText,
  scoreName,
  type BestRoute,
  type Puzzle,
  rulesFor,
} from "../domain";
import { calm, EASE, anim, pop, countUp } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { DICTIONARY, KNOWN } from "../data/words";
import { LIVE_DAY, key, loadedOn } from "../state/launch";
import { gameKey, load, type SavedGame } from "../state/storage";
import { S, path, mulligans, parkedDone, rules, done, replaying, puzzle, finalStats, replay } from "../state/store";
import { gradeOf } from "./stroke";

// The scorecard's "best path": a true-minimum route that leans on the known (FRIENDLY) words. Needs the full word graph (~0.3s to build),
// so it is built on first win, after the celebration has started, and each puzzle's answer is cached.
type CountKey = "played" | "streak" | "best" | "birdies" | "perfect";
const isCount = (k: string | undefined): k is CountKey =>
  k === "played" || k === "streak" || k === "best" || k === "birdies" || k === "perfect";

export const RANK = new Map(KNOWN.map((w, i): [string, number] => [w, i]));
export let fullGraph: WordGraph | null = null;
export const bests = new WeakMap<Puzzle, BestRoute>();
export function fillBest() {
  const p = puzzle(),
    ol = $("best-path");
  const show = (b: BestRoute) => {
    if (puzzle() !== p) return; // the player flipped modes meanwhile
    const n = b.path.length - 1,
      mine = path().length - 1;
    $("best-lbl").textContent = `Best path · ${n} stroke${n > 1 ? "s" : ""}${mine === n ? " · you found it" : ""}`;
    ol.replaceChildren(
      ...b.path.map((w, i) => {
        const li = el("li", i ? { "~": "sub", "+": "add", "-": "del" }[editKind(nth(b.path, i - 1), w)] : "end");
        [...w].forEach((c, k) =>
          li.append(rules().tracksLock && k === b.locks[i] ? el("span", "lk", c) : document.createTextNode(c)),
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
    const b = bestPath(fullGraph, p.start, p.goal, { rank: RANK, lock: rules().stuckIndex(p) });
    if (b) {
      bests.set(p, b);
      show(b);
    }
  }, 60);
}

/** The link that goes out with a share: this page (plus #bunker in Bunker mode), no query, so a practice ?date= link never leaks. */
export const shareUrl = () => location.origin + location.pathname.replace(/index\.html$/, "") + rules().shareHash;
/** The link to this finished round, whose preview shows its path. Null where nothing serves such links. */
export function roundUrl(): string | null {
  if (!import.meta.env.VITE_SHARE_LINKS) return null;
  const code = shareCode({
    mode: rules().id,
    number: puzzle().number,
    kinds: editKinds(path()),
    mulligan: mulligans() > 0,
    practice: replaying() || !LIVE_DAY,
  });
  return code && `${location.origin}/s/${code}`;
}
export function fillResult() {
  const moves = path().length - 1;
  $("r-lbl").textContent =
    `${rules().noun} #${puzzle().number} · ${$("date").textContent}${replaying() ? " · Replay" : LIVE_DAY ? "" : " · Archive"}`;
  $("r-num").textContent = String(moves);
  $("r-par").textContent = `strokes · par ${puzzle().par}`;
  $("r-pips").replaceChildren(
    ...Array.from({ length: Math.max(puzzle().par, moves) }, (_, i) =>
      el(
        "i",
        i < moves
          ? { "~": "s", "+": "p", "-": "m" }[editKind(nth(path(), i), nth(path(), i + 1))] +
              (i >= puzzle().par ? " over" : "")
          : "left",
      ),
    ),
  ); // one pip per stroke in that edit's colour (gold swap, green add, red remove: the share card's pips and emoji match); a ring marks strokes past par; hollow = under par
  $("result-title").textContent = scoreName(moves, puzzle().par).toUpperCase(); // same names as the share card
  const tb = mulligans(),
    note = $("tk-note");
  note.className = tb ? "pencil" : "seal";
  note.innerHTML = tb
    ? `Mulligan Used <small>· the score stands</small>`
    : "✓ Clean card <small>· no mulligans</small>";
  const tag = replaying() ? "replay" : LIVE_DAY ? "" : "archive",
    practice = !!tag;
  const saved = replay();
  if (saved) {
    // the saved score, so a worse replay never reads as a failure of the real one
    const o = saved.round.path.length - 1;
    note.className = "pencil";
    note.innerHTML = `Your saved score: ${o} (${scoreName(o, puzzle().par).toLowerCase()}) <small>· replays aren't saved</small>`;
  }
  $("share-text").textContent = shareText(puzzle(), path(), {
    url: roundUrl() ?? shareUrl(),
    streak: practice ? 0 : (finalStats()?.streak ?? 0),
    tb,
    tag,
  });
  for (const id of ["stats", "badge", "countdown"] as const) $(id).hidden = practice; // archive plays and replays leave no trace: no stats, streak or countdown
  $("to-today").hidden = LIVE_DAY;
  $("to-card").hidden = !saved;
  const s = finalStats(),
    b = $("badge");
  document.querySelectorAll<HTMLElement>("#stats [data-s]").forEach((n) => {
    const f = n.dataset.s;
    if (isCount(f)) n.textContent = String(s ? (s.was?.[f] ?? s[f]) : 0);
  }); // show the old totals first, never a 0 that then jumps
  b.hidden = practice || !(s && s.streak >= 2);
  if (!b.hidden && s) b.textContent = `🔥 ${s.streak}-day streak${s.streak === s.best ? " · personal best!" : ""}`;
  fillBest();
  tickCountdown();
  const other = rulesFor(rules().other),
    g = load<SavedGame | null>(gameKey(other.id), null);
  const otherDone = parkedDone(other.id) || (LIVE_DAY && g && g.d === key && g.path?.at?.(-1) === g.goal);
  $("othermode").textContent = otherDone ? `See today's ${other.name} result` : other.invite;
  $("othermode").dataset.mode = other.id;
}
export function playStats() {
  // numbers roll up the first time the scorecard opens; afterwards they just sit there
  const s = finalStats();
  if (!s || S.counted) return;
  S.counted = true;
  countUp($("r-num"), path().length - 1, { ms: 450, delay: 60 });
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
  document.querySelectorAll<HTMLElement>("#stats [data-s]").forEach((n, i) => {
    const f = n.dataset.s;
    if (isCount(f)) countUp(n, s[f], { ms: 500, delay: 300 + i * 60, from: s.was?.[f] ?? s[f] });
  }); // old total -> new total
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
export function tickCountdown() {
  const n = new Date(),
    next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.max(0, Math.floor((next.getTime() - n.getTime()) / 1000)),
    p = (x: number) => String(x).padStart(2, "0");
  $("countdown").textContent = `Next puzzle in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
export function checkNewDay() {
  if (LIVE_DAY && dateKey() !== loadedOn) location.reload();
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initResult(): void {
  // the game is saved, so a reload at midnight loses nothing
  setInterval(() => {
    if (done()) tickCountdown();
    checkNewDay();
  }, 1000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkNewDay();
  });

  new MutationObserver(() => {
    if ($("result").open) playStats();
  }).observe($("result"), { attributes: true, attributeFilter: ["open"] });
}
