import { $, el } from "./dom";
import { DICT } from "../state/store";
import { checkMove, checkBunkerMove, editKind } from "../domain";
import { calm, EASE, anim, bump, confetti } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { recordStats } from "../state/stats";
import { persist } from "../state/storage";
import { S, current, lockIdx, path } from "../state/store";
import { D, resetDraft, prompt, rejectDraft, renderSlot, word } from "./draft-row";
import { STROKE_CUE } from "./help";
import { updateHud } from "./hud";
import { flash } from "./keyboard";
import { openModal } from "./modal";
import { fillResult } from "./result";
import { rowEl } from "./row";
import { keepVisible } from "./scroll";

// ---- a stroke lands. The draft's own tiles + label are moved into the committed row (same elements, same spot), so they
//      visibly *become* the stroke: dashed → solid, a little hop, label stamps on. ----
export const GAP_MS = 450,
  GAP_OPEN = 130 / GAP_MS,
  GAP_HOLD = 260 / GAP_MS; // removed-letter choreography: open 0–130ms, hold, close 260–450ms (was 1600ms, then 700ms)
/** Extra time (ms) a committed row needs before its win celebration, set while a removed letter is animating. */
const lag = new WeakMap<HTMLElement, number>();

export function enter(row: HTMLElement): void {
  anim(
    row.firstElementChild,
    [
      { transform: "scale(1.45) rotate(-7deg)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 260, easing: EASE.spring },
  );
  const ghost = row.querySelector<HTMLElement>(".ghost"),
    slid = new Set<Element>();
  if (ghost) {
    // old word shows with the removed letter in red, then the tiles to its right slide left over it
    const at = parseInt(ghost.style.gridColumn, 10),
      tl = ghost.parentElement as HTMLElement;
    const step = ghost.offsetWidth + (parseFloat(getComputedStyle(tl).columnGap) || 0);
    const done = () => ghost.remove();
    lag.set(row, calm.matches ? 0 : GAP_MS + 60);
    if (calm.matches) done();
    else {
      let last: Animation | null = null;
      // the word opens a gap for the red tile (0–200ms), holds, then closes over it (400–700ms): same clock as the ghost's own animation
      const open = [
        { transform: "translateX(0)", easing: EASE.out },
        { transform: `translateX(${step}px)`, offset: GAP_OPEN, easing: "linear" },
        { transform: `translateX(${step}px)`, offset: GAP_HOLD, easing: EASE.soft },
        { transform: "translateX(0)" },
      ];
      ([...tl.children] as HTMLElement[]).forEach((t) => {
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
      (last || fade)?.finished.then(done, done);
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
export function morphInto(row: HTMLElement, li: HTMLElement): void {
  const tiles = row.lastElementChild as HTMLElement;
  ([...tiles.children] as HTMLElement[])
    .filter((t) => !t.classList.contains("ghost"))
    .forEach((nt, k) => {
      const t = D.dEls[k];
      if (!t) return;
      t.style.gridColumn = String(nt.style.gridColumn);
      t.style.gridRow = String(nt.style.gridRow);
      t.className = nt.className;
      t.removeAttribute("data-i");
      nt.replaceWith(t);
    });
  const dl = li.firstElementChild as HTMLElement,
    rl = row.firstElementChild as HTMLElement;
  dl.className = rl.className;
  dl.innerHTML = rl.innerHTML;
  delete dl.dataset.k;
  rl.replaceWith(dl);
  li.prepend(el("span", "lab"));
  resetDraft();
}

/** The score as a name the sound library understands. */
export const gradeOf = (moves: number) =>
  moves < S.puzzle.par ? "birdie" : moves === S.puzzle.par ? "par" : moves === S.puzzle.par + 1 ? "bogey" : "rough";

export function celebrate(row: HTMLElement, moves: number): void {
  const st = S.state; // the player may flip modes before the scorecard opens
  const over = moves - S.puzzle.par,
    tier = over <= 0 ? "par" : over === 1 ? "bogey" : "rest";
  const ts = [...row.querySelectorAll(".t:not(.ghost)")];
  const lagMs = lag.get(row) ?? 0,
    grade = gradeOf(moves);
  cue(CUE.CELEBRATE, { tier: grade });
  ts.forEach((_, i) => cue(CUE.WIN_NOTE, { tier: grade, i, n: ts.length, delay: (280 + lagMs + i * 70) / 1000 })); // one note per tile, on the same clock as the hop
  setTimeout(() => row.classList.add("won"), 200 + lagMs); // tiles fade to pine after they've locked in
  const hop = tier === "par" ? 14 : tier === "bogey" ? 10 : 6; // a lift, not a leap: the whole word stays readable
  ts.forEach((t, i) =>
    anim(
      t,
      [{ transform: "none" }, { transform: `translateY(-${hop}px) scale(1.1)`, offset: 0.4 }, { transform: "none" }],
      { duration: 560, delay: 280 + lagMs + i * 70, easing: EASE.soft },
    ),
  );
  const r = row.getBoundingClientRect(),
    cy = r.top + r.height / 2;
  if (tier !== "rest")
    [...$("pips").children].forEach((p, i) =>
      bump(p, 1.7, { delay: 250 + i * 60, duration: 320, easing: EASE.spring }),
    ); // pips ripple
  const peak = lagMs + 280 + Math.max(0, ts.length - 1) * 35 + 220; // when the middle of the wave is at the top of its hop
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
      if (S.state === st && st.done) openModal($("result"));
    },
    calm.matches ? 250 : lagMs + (tier === "par" ? 700 : 550),
  ); // let the player see the finished word land   // wait for the removed-letter gap, then the wave
}

// the keyboard slides away and is replaced by a "show scorecard" bar (no empty gap)
export function retireKeyboard() {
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
export function submit() {
  if (!S.ready || S.state.done) return;
  const r = S.bunker ? checkBunkerMove(current(), lockIdx(), word(), DICT) : checkMove(current(), word(), DICT);
  if (!r.ok) return rejectDraft(r.reason, r.lockAt);
  const li = $("draft"),
    goal = $("chain").querySelector(".goal"),
    top0 = li.getBoundingClientRect().top,
    goal0 = goal?.getBoundingClientRect().top,
    prev = current();
  S.state.path.push(r.word);
  if (S.bunker) S.state.locks.push(r.locks as number[]);
  persist();
  const row = rowEl(prev, r.word, S.bunker ? (r.locks as number[]) : [], true);
  li.before(row);
  morphInto(row, li);
  updateHud(true);
  cue(STROKE_CUE[editKind(prev, r.word)] as string);
  if (r.word === S.puzzle.goal) {
    cue(CUE.HOLED_OUT, { delay: 0.09 }); // the ball drops in the cup, just after the stroke lands
    S.state.done = true;
    if (!S.state.replay) S.finalStats = recordStats(); // a replay is a throwaway round: it never touches stats, history or the saved game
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
  if (path().length - 1 === S.puzzle.par + 1) cue(CUE.OVER_PAR, { delay: 0.12 }); // the stroke that goes past par
  // the (now empty) draft row drops one line; start it where it was and let it slide
  anim(li, [{ transform: `translateY(${top0 - li.getBoundingClientRect().top}px)` }, { transform: "none" }], {
    duration: 300,
    easing: EASE.out,
  });
  if (goal)
    anim(
      goal,
      [{ transform: `translateY(${(goal0 ?? 0) - goal.getBoundingClientRect().top}px)` }, { transform: "none" }],
      {
        duration: 300,
        delay: 40,
        easing: EASE.out,
      },
    ); // the flag row follows the draft down, a beat behind
  renderSlot();
  enter(row);
  keepVisible(li);
}
