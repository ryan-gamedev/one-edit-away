import { $, el, tile, must, nth, kids } from "./dom";
import { lockStep, editKind, type Puzzle, type Mode } from "../domain";
import type { CueOptions } from "../feedback/sounds";
import { calm, EASE, anim, pop, bump } from "../feedback/fx";
import { cue, CUE, strokeCue } from "../feedback/cues";
import { modeName } from "../state/store";
import { back9SlideItems } from "./hazards";
import { closeModal, openModal } from "./modal";
import { KIND, firstDiff, kindHtml, rowEl } from "./row";

// ---- help: one rule per slide (swipe, or Back/Next) ----
/** [css class, title, from word, to word, text, kind] */
type Slide = readonly [string, string, string, string, string, string];
export const BASE_SLIDES: Slide[] = [
  ["k-goal", "1 · The goal", "", "", "", "goal"], // filled with today's real tee/pin words once the puzzle is known
  ["k-demo", "2 · Demo game", "", "", "", "demo"],
];
// One complete example game, played a stroke at a time (Enter / Next move): swap, swap, remove, add. The shortest route is 4, so par is 5 and this beats it by one.
export const CLASSIC_DEMO = ["life", "wife", "wine", "win", "twin"];
// The Bunker demo: the sand tile (the A) is stuck, so it can't be swapped or removed, but it slides right when a letter is added before it. Swap, add, swap, remove; locked shortest route 4, par 5.
export const BUNKER_DEMO = ["race", "pace", "place", "plane", "plan"],
  BUNKER_DEMO_LOCK = 1;
export const DEMO_PAR = 5;
export let DEMO: string[] = CLASSIC_DEMO,
  DEMO_LOCKS: number[][] = DEMO.map(() => []);
export function demoSet(words: string[], lock = -1): void {
  // which game the demo slide plays; a Bunker demo carries the stuck tile's index through every word
  DEMO = words;
  DEMO_LOCKS = [];
  words.forEach((w, i) =>
    DEMO_LOCKS.push(lock < 0 ? [] : i ? lockStep(nth(words, i - 1), nth(nth(DEMO_LOCKS, i - 1), 0), w) : [lock]),
  );
}
export let demoN = 1; // words on the demo board (1 = just the start); DEMO.length = finished
export const onDemo = () => SLIDES[slideN]?.[5] === "demo";
export let demoTimers: ReturnType<typeof setTimeout>[] = [];
export let demoHeard = false; // the demo makes sound on its first run only; the 10 s replay loop stays quiet
export const demoCue = (name: string, o?: CueOptions) => {
  if (!demoHeard) cue(name, { v: 0.5, ...o });
};
export function demoCancel() {
  // stop a typing animation and drop its draft row
  demoTimers.forEach(clearTimeout);
  demoTimers = [];
  $("demo-rows")?.querySelector("li.draft")?.remove();
}
export function demoType() {
  // type the next word one letter at a time into a draft row, then commit it as a stroke
  const n = demoN,
    w = nth(DEMO, n),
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
          const t = tile(c, nth(DEMO_LOCKS, n).includes(i) ? "lock" : "");
          t.style.gridColumn = String(i + 1);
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
export function demoStart(delay: number): void {
  // the demo plays itself from the first word (reduced motion: shown finished)
  demoShow(1, true);
  if (calm.matches) return demoShow(DEMO.length, true);
  demoTimers.push(setTimeout(demoType, delay));
}
export function demoShow(n: number, instant?: boolean): void {
  // put the demo board at n words
  demoCancel();
  const ol = $("demo-rows");
  while (ol.children.length > n) ol.lastElementChild?.remove();
  for (let i = ol.children.length + 1; i <= n; i++) {
    const li = rowEl(i === 1 ? null : nth(DEMO, i - 2), nth(DEMO, i - 1), DEMO_LOCKS[i - 1]);
    ol.append(li);
    if (!instant && !calm.matches) pop(li, { duration: 480, easing: EASE.out });
    if (!instant && i === n && i > 1) demoCue(strokeCue(editKind(nth(DEMO, i - 2), nth(DEMO, i - 1)))); // only the last row added: "Skip" must not stack every stroke
  }
  for (const li of ol.children) li.classList.remove("won");
  const done = n === DEMO.length;
  if (done) {
    ol.lastElementChild?.classList.add("won");
    if (!instant && !calm.matches) bump(ol.lastElementChild, 1.06, { duration: 700 });
    if (!instant) {
      demoCue(CUE.HOLED_OUT, { delay: 0.09 });
      [...nth(DEMO, -1)].forEach((_, j, a) =>
        demoCue(CUE.WIN_NOTE, { tier: "birdie", i: j, n: a.length, v: 0.4, delay: (280 + j * 70) / 1000 }),
      );
      demoHeard = true;
    }
  }
  demoN = n;
  navLabels();
  if (done && !calm.matches) demoTimers.push(setTimeout(() => demoStart(800), 10000)); // finished: wait 10s, then play it again
}
export function navLabels() {
  const last = slideN === SLIDES.length - 1;
  $("h-next").textContent = last && demoN === DEMO.length ? "Let's play" : onDemo() ? "Skip" : "Next";
  $("h-prev").style.visibility = slideN ? "visible" : "hidden";
  $("h-practice").hidden = !last || modeName() === "back9"; // Back 9 has no practice hole
}
export function helpNext() {
  if (onDemo() && demoN < DEMO.length) return demoShow(DEMO.length); // Next/Enter while it plays: skip to the finished game
  slideN === SLIDES.length - 1 ? closeModal($("help")) : goSlide(1);
}
export function helpPrev() {
  goSlide(-1);
}
export const BUNKER_SLIDE: Slide = [
  "k-bunker",
  "",
  "pace",
  "place",
  "One <b>sand tile</b> is stuck in the bunker. It can't be swapped or removed, but you can add letters either side, so it slides along. It ends up in the goal too.",
  "bunker",
];
export const BUNKER_DEMO_SLIDE: Slide = ["k-demo", "Bunker demo", "", "", "", "demo"];
/** Each mode's slide sequence and demo board. Bunker: the goal, the sand tile, then a demo with a stuck tile. */
const SEQUENCE: Record<Mode, () => Slide[]> = {
  classic: () => {
    demoSet(CLASSIC_DEMO);
    return [...BASE_SLIDES];
  },
  bunker: () => {
    demoSet(BUNKER_DEMO, BUNKER_DEMO_LOCK);
    return [nth(BASE_SLIDES, 0), BUNKER_SLIDE, BUNKER_DEMO_SLIDE];
  },
  back9: () => {
    demoSet(BUNKER_DEMO, BUNKER_DEMO_LOCK);
    return [
      nth(BASE_SLIDES, 0),
      ["k-bunker", "This hole's rules", "", "", "", "back9-cur"],
      ["k-bunker", "Back 9 rulebook", "", "", "", "back9-all"],
      ["k-demo", "Course demo", "", "", "", "demo"],
    ];
  },
};
export let SLIDES: Slide[] = [],
  slideN = 0;
export function buildSlides() {
  // rebuilt whenever the mode changes: Bunker gets an extra slide
  SLIDES = SEQUENCE[modeName()]();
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
    if (kind === "back9-cur" || kind === "back9-all") {
      const items = back9SlideItems(kind === "back9-cur");
      const ul = el("ul", "moves");
      for (const [icon, desc] of items) {
        const li = document.createElement("li");
        li.innerHTML = `<span class="lab">${icon}</span><span>${desc}</span>`;
        ul.append(li);
      }
      const p = el("div", "gp");
      p.append(ul);
      sl.append(h, p);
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
    if (kind === "del") b.insertBefore(tile(nth(from, at), "ghost"), b.children[at] ?? null); // the removed letter fades where it stood
    const p = el("p", "");
    p.innerHTML = text;
    sl.append(h, a, el("div", "arrow", "↓"), b, p);
    $("slides").append(sl);
    $("dots").append(el("i", ""));
  }
}
export function fillGoal(p: Puzzle): void {
  $("goal-tee").replaceChildren(...[...p.start].map((c) => tile(c)));
  $("goal-pin").replaceChildren(...[...p.goal].map((c) => tile(c, "pin")));
  const mv = (k: "~" | "+" | "-", t: string) =>
    `<li><span class="lab ${KIND[k][0]}">${kindHtml(KIND[k])}</span><span>${t}</span></li>`;
  $("goal-text").innerHTML =
    `Turn <b>${p.start.toUpperCase()}</b> into <b>${p.goal.toUpperCase()}</b> one word at a time. Type a new word <b>one edit</b> away from the previous each play. An edit can be:<ul class="moves">${mv("~", "Change one letter")}${mv("+", "Insert a letter")}${mv("-", "Take a letter out")}</ul>Aim for as few edits as you can.`;
}
export function goSlide(d: number, instant?: boolean): void {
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
    nth(kids($("slides")), slideN)
      .querySelectorAll(".pin")
      .forEach((t, i) => pop(t, { duration: 300, delay: (instant ? 350 : 220) + i * 70 })); // goal slide: pin letters pop in
    const t = nth(kids($("slides")), slideN).querySelector(".chg, .ghost");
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
{
  // swipe
  let x0: number | null = null;
  const vp = must(document, "#help .vp");
  vp.addEventListener("pointerdown", (e: PointerEvent) => {
    x0 = e.clientX;
  });
  vp.addEventListener("pointerup", (e: PointerEvent) => {
    if (x0 != null && Math.abs(e.clientX - x0) > 40) goSlide(e.clientX < x0 ? 1 : -1);
    x0 = null;
  });
  vp.addEventListener("pointercancel", () => {
    x0 = null;
  });
}
export function openHelp(at = 0) {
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

/** Attach this module's listeners to the page. Call once, at boot. */
export function initHelp(): void {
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

  $("help-btn").addEventListener("click", () => openHelp());
}
