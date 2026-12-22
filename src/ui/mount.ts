import { $, el, tile, nth } from "./dom";
import { EASE, anim, pop } from "../feedback/fx";

import { bunkerHazard, doglegHazard, hasHazard, stepAt, type Puzzle } from "../domain";
import { live } from "../state/game-store";
import { S, rules, stepState } from "../state/store";
import { D, prompt, renderSlot } from "./draft-row";
import { hotRowInfo } from "./hazards";
import { buildSlides, fillGoal } from "./help";
import { fillResult } from "./result";
import { renderPanels } from "./panels";
import { rowEl } from "./row";

/** The pin: the goal word, planted at the bottom of the chain so the player always sees where the hole is. */
export function goalRow(p: Puzzle): HTMLElement {
  const li = el("li", "goal"),
    lab = el("span", "lab flag"),
    tiles = el("div", "tiles");
  const dogleg = doglegHazard(p);
  if (dogleg && !stepState().doglegMet) li.classList.add("dogleg-locked");
  lab.innerHTML =
    '<svg viewBox="2 0 11.5 18" width="9.4" height="15" aria-hidden="true"><path d="M3 1v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M3.5 1.5l10 3.5-10 3.5z" fill="#c0392b"/></svg><span class="w"> pin</span>';
  const b = bunkerHazard(p);
  [...p.goal].forEach((c, i) => {
    const isBunker = b?.goalIndex !== undefined ? i === b.goalIndex : c === rules().stuckLetter(p);
    const t = tile(c, isBunker ? "lock" : "pin");
    t.style.gridColumn = String(i + 1);
    tiles.append(t);
  });
  li.append(lab, tiles);
  if (hasHazard(p, "no_putts")) li.append(el("span", "no-putt", "~̸ no putt · +/−"));
  return li;
}

/** Put a puzzle + game state on screen (HUD, every played row, the draft, and the keyboard or "show scorecard" bar). */
export function mount(): Mounted {
  const g = live(),
    p = g.puzzle,
    st = g.round,
    stuck = rules().stuckIndex(p),
    isDone = g.phase === "finished";
  S.counted = false;
  $("hud").classList.remove("loading");
  $("h-tee").replaceChildren(
    ...[...p.start].map((c, i) => (i === stuck ? el("span", "lk", c) : document.createTextNode(c))),
  );
  const lockCh = rules().stuckLetter(p);
  $("h-pin").replaceChildren(
    ...[...p.goal].map((c) => (c === lockCh ? el("span", "lk", c) : document.createTextNode(c))),
  ); // the stuck letter, wherever it can land in the goal
  $("h-par").textContent = String(p.par);
  const rows = st.path.map((w, i) =>
    rowEl(i ? nth(st.path, i - 1) : null, w, st.locks[i] ?? [], isDone ? false : hotRowInfo(p, i, stepAt(g, i))),
  );
  D.dEls = [];
  D.draft = [];
  D.stop = 0;
  D.wasOk = false;
  D.lastPrompt = "";
  prompt("");
  const d = el("li", "draft");
  d.id = "draft";
  d.append(el("span", "lab"), el("div", "tiles"));
  $("chain").replaceChildren(...rows, ...(isDone ? [] : [d, goalRow(p)]));
  $("pips").replaceChildren();
  $("h-strokes").textContent = "";
  const dock = $("dock");
  dock.classList.toggle("done", isDone);
  $("resbar").hidden = !isDone;
  $("resbar").classList.toggle("practice", !!g.practice);
  if (isDone) {
    rows.at(-1)?.classList.add("won");
    if (!g.practice) fillResult();
  } else renderSlot();
  buildSlides();
  fillGoal(g.practice?.puzzle ?? p); // the tutorial keeps showing today's words
  renderPanels();
  return { rows, draft: d };
}

/** First load: HUD words drop in, the tee tiles pop one by one, then the draft row fades up. */
export interface Mounted {
  rows: HTMLElement[];
  draft: HTMLElement;
}

export function intro({ rows, draft: d }: Mounted): void {
  for (const id of ["h-tee", "h-pin"] as const)
    anim(
      $(id),
      [
        { transform: "translateY(-8px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, delay: id === "h-pin" ? 90 : 0 },
    );
  const first = nth(rows, 0);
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

export function showSkeleton() {
  $("hud").classList.add("loading");
  $("h-tee").textContent = "·····";
  $("h-pin").textContent = "····";
  const sk = el("li", ""),
    tl = el("div", "tiles");
  sk.append(el("span", "lab wait", "•••"), tl);
  for (let i = 0; i < 5; i++) {
    const t = tile("", "sk");
    t.style.gridColumn = String(i + 1);
    tl.append(t);
  }
  $("chain").replaceChildren(sk);
}
