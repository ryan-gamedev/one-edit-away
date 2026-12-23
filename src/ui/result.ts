import { nth } from "./dom";
import { $, el } from "./dom";
import {
  BACK9_HOLES,
  WordGraph,
  bestPath,
  dateKey,
  editKind,
  editKinds,
  shareCode,
  shareText,
  scoreName,
  tierOf,
  type BestRoute,
  type Puzzle,
  rulesFor,
} from "../domain";
import { calm, EASE, anim } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { DICTIONARY, KNOWN } from "../data/words";
import { LIVE_DAY, key, loadedOn } from "../state/launch";
import { back9CourseSummary, gameKey, load, type SavedGame } from "../state/storage";
import {
  S,
  path,
  mulligans,
  parkedDone,
  rules,
  done,
  replaying,
  puzzle,
  finalStats,
  replay,
  isBack9,
} from "../state/store";
import { cleanNow } from "../state/retention";
import { refreshCrowd } from "./crowd";
import { arrive, chipsIn, enterResult, waitChips } from "./result-motion";
import { gradeOf } from "./stroke";

// The scorecard's "best path": a true-minimum route that leans on the known (FRIENDLY) words. Needs the full word graph (~0.3s to build),
// so it is built on first win, after the celebration has started, and each puzzle's answer is cached.
type CountKey = "played" | "streak" | "best";
const isCount = (k: string | undefined): k is CountKey => k === "played" || k === "streak" || k === "best";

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
    arrive(
      () => {
        // found it: one line says so (the chain is already on the board); missed it: show the route to learn from
        ol.hidden = mine === n;
        $("best-lbl").textContent =
          mine === n ? "✓ You found the best route" : `Best path · ${n} stroke${n > 1 ? "s" : ""}`;
        ol.replaceChildren(
          ...b.path.map((w, i) => {
            const li = el("li", i ? { "~": "sub", "+": "add", "-": "del" }[editKind(nth(b.path, i - 1), w)] : "end");
            [...w].forEach((c, k) =>
              li.append(
                (rules().tracksLock || rules().stuckIndex(p) >= 0) && k === b.locks[i]
                  ? el("span", "lk", c)
                  : document.createTextNode(c),
              ),
            );
            return li;
          }),
        );
      },
      () => chipsIn(ol),
    );
  };
  const hit = bests.get(p);
  if (hit) return show(hit);
  $("best-lbl").textContent = "Checking the best route…";
  ol.hidden = true;
  ol.replaceChildren();
  if (path().length - 1 >= p.par) waitChips(ol, p.par, p.start.length); // a missed route is coming: hold its place
  setTimeout(() => {
    fullGraph ??= new WordGraph(DICTIONARY);
    const b = bestPath(fullGraph, p.start, p.goal, {
      rank: RANK,
      lock: rules().stuckIndex(p),
      hazards: p.hazards,
    });
    if (b) {
      bests.set(p, b);
      show(b);
    }
  }, 60);
}

/** The link that goes out with a share: this page (plus #bunker or #back9&hole=N), no query, so a practice ?date= link never leaks. */
export const shareUrl = () =>
  location.origin +
  location.pathname.replace(/index\.html$/, "") +
  rules().shareHash +
  (isBack9() ? `&hole=${puzzle().number}` : "");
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
  const moves = path().length - 1,
    b9 = isBack9();
  $("r-meta").textContent = b9
    ? `Back 9 · Hole #${puzzle().number} of ${BACK9_HOLES}${replaying() ? " · Replay" : ""}`
    : `${rules().noun} #${puzzle().number} · ${$("date").textContent}${replaying() ? " · Replay" : LIVE_DAY ? "" : " · Archive"}`;
  const pips = Array.from({ length: Math.max(puzzle().par, moves) }, (_, i) =>
    el(
      "i",
      i < moves
        ? { "~": "s", "+": "p", "-": "m" }[editKind(nth(path(), i), nth(path(), i + 1))] +
            (i >= puzzle().par ? " over" : "")
        : "left",
    ),
  ); // one pip per stroke in that edit's colour (gold swap, green add, red remove: the share card's pips and emoji match); hollow = under par
  $("r-pips").replaceChildren(...pips); // strokes past par keep their red ring, in the same row
  const name = scoreName(moves, puzzle().par).toUpperCase(); // same names as the share card
  $("result-title").textContent = name;
  $("result-title").dataset.tier = tierOf(moves, puzzle().par); // each score has its own badge colour
  $("result-title").classList.toggle("long", name.length > 7); // DOUBLE BOGEY, IN THE ROUGH: a smaller stamp so it fits the stub
  const tb = mulligans(),
    note = $("tk-note");
  note.hidden = !tb; // a clean card is the normal case, so it says nothing
  note.className = "pencil";
  note.innerHTML = `Mulligan used <small>· the score stands</small>`;
  const tag = replaying() ? "replay" : LIVE_DAY ? "" : "archive",
    practice = !!tag;
  const saved = replay();
  if (saved) {
    // the saved score, so a worse replay never reads as a failure of the real one
    const o = saved.round.path.length - 1;
    note.hidden = false;
    note.innerHTML = `Your saved score: ${o} (${scoreName(o, puzzle().par).toLowerCase()}) <small>· replays aren't saved</small>`;
  }
  $("share-text").textContent = shareText(puzzle(), path(), {
    url: roundUrl() ?? shareUrl(),
    streak: practice ? 0 : (finalStats()?.streak ?? 0),
    tb,
    tag,
    clean: practice || tb || b9 ? 0 : cleanNow().current,
  });
  $("rstrip").hidden = practice; // archive plays and replays leave no trace: no stats, streak or countdown (the strip sits on the board)
  const toToday = $("to-today");
  if (b9 && !saved) {
    toToday.hidden = false;
    toToday.textContent = "All 18 holes";
    toToday.dataset.holes = "1";
  } else {
    toToday.hidden = LIVE_DAY;
    toToday.textContent = "Back to today's puzzle";
    delete toToday.dataset.holes;
  }
  $("to-card").hidden = !saved;
  const s = finalStats();
  const statLabels: Record<string, string> = b9
    ? { played: "played", streak: "birdies", best: "pars" }
    : { played: "played", streak: "🔥 day streak", best: "best streak" };
  document.querySelectorAll<HTMLElement>("#stats > div").forEach((cell) => {
    const b = cell.querySelector<HTMLElement>("[data-s]"),
      sm = cell.querySelector<HTMLElement>("small"),
      f = b?.dataset.s;
    if (b && isCount(f)) {
      const val = !s ? 0 : b9 && f === "streak" ? s.birdies : b9 && f === "best" ? s.perfect : s[f];
      b.textContent = String(val);
    }
    if (sm && f && statLabels[f]) sm.textContent = statLabels[f];
  }); // the strip sits on the board, so it always shows the current totals
  fillBest();
  refreshCrowd();
  tickCountdown();
  const otherBtn = $("othermode");
  delete otherBtn.dataset.history;
  if (b9) {
    const sum = back9CourseSummary();
    const cur = puzzle().number;
    const nextUnplayed = sum.holes.find((h) => h.hole > cur && !h.done)?.hole ?? sum.holes.find((h) => !h.done)?.hole;
    const nextH = nextUnplayed ?? (cur < BACK9_HOLES ? cur + 1 : 0);
    if (nextH) {
      otherBtn.textContent = `Next hole (#${nextH})`;
      otherBtn.setAttribute("aria-label", `Play Back 9 hole ${nextH}`);
      otherBtn.dataset.hole = String(nextH);
    } else {
      otherBtn.textContent = "All 18 holes";
      otherBtn.setAttribute("aria-label", "View all 18 Back 9 holes");
      otherBtn.dataset.hole = "all";
    }
    delete otherBtn.dataset.mode;
  } else {
    delete otherBtn.dataset.hole;
    const other = rulesFor(rules().other),
      g = load<SavedGame | null>(gameKey(other.id), null);
    const otherDone = parkedDone(other.id) || (LIVE_DAY && g && g.d === key && g.path?.at?.(-1) === g.goal);
    if (otherDone && LIVE_DAY) {
      // both modes done: the way to more holes is the calendar, not the result just seen
      otherBtn.textContent = "Past games";
      otherBtn.setAttribute("aria-label", "Past games: open the calendar");
      otherBtn.dataset.history = "1";
      delete otherBtn.dataset.mode;
      return;
    }
    otherBtn.textContent = otherDone ? `${other.name} result` : `Try ${other.name}`; // short: it shares a row with Share
    otherBtn.setAttribute("aria-label", otherDone ? `See today's ${other.name} result` : other.invite);
    otherBtn.dataset.mode = other.id;
  }
}
export function playStats() {
  // the badge slams in and the pips drop in every time the scorecard opens; the streak fanfare plays only the first time
  const s = finalStats(),
    first = !S.counted;
  S.counted = true;
  const pips = [...$("r-pips").querySelectorAll("i")];
  pips.forEach((p, i) =>
    anim(
      p,
      [
        { transform: "translateY(-18px) scale(.5)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, delay: 160 + i * 80, easing: EASE.spring },
    ),
  ); // the pips drop onto the card one by one
  anim(
    $("result-title"),
    [
      { transform: "translateY(-26px) scale(1.9) rotate(8deg)", opacity: 0 },
      { transform: "scale(.92) rotate(-1deg)", opacity: 1, offset: 0.6 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 420, delay: 160, easing: EASE.out },
  ); // the badge is slammed down like a stamp
  const vd = $("result-title");
  vd.classList.remove("sheen");
  void vd.offsetWidth;
  if (!calm.matches) setTimeout(() => vd.classList.add("sheen"), 480); // foil glint after the stamp lands
  enterResult();
  cue(CUE.RESULT_STAMP, { delay: 0.16 }); // the verdict lands
  cue(CUE.RESULT_GLINT, { tier: gradeOf(path().length - 1), delay: 0.48 }); // the foil glint
  for (let i = 0; i < pips.length; i++) cue(CUE.RESULT_TICK, { i, delay: 0.16 + i * 0.08 }); // a tick as each pip lands
  if (first && s && s.streak >= 2) cue(CUE.RESULT_STREAK, { best: s.streak === s.best, delay: 0.56 });
}
export function tickCountdown() {
  if (isBack9()) {
    const sum = back9CourseSummary();
    $("countdown").textContent = `${sum.played} of ${BACK9_HOLES} holes completed`;
    return;
  }
  const n = new Date(),
    next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.max(0, Math.floor((next.getTime() - n.getTime()) / 1000)),
    p = (x: number) => String(x).padStart(2, "0");
  $("countdown").textContent = `Next puzzle in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
export function checkNewDay() {
  if (!isBack9() && LIVE_DAY && dateKey() !== loadedOn) location.reload();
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
