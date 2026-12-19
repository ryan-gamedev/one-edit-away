import { DICT, done } from "../state/store";
import { $, $opt, el, tile, lastChild, nth, firstChild, cloneEl } from "./dom";
import { detectDeadEnd, draftMarks, isOneEdit, editKind, tryMove } from "../domain";
import { calm, anim, pop, bump, wobble } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { activeHazards, current, path, puzzle, stepState } from "../state/store";
import { KIND, KIND_NAME, firstDiff, kindHtml } from "./row";
import { live } from "../state/game-store";

// The last row of the chain is the one being typed. `draft` holds letters, `dEls` the tile elements (kept in step, so tiles keep their
// identity and can glide when neighbours are inserted/removed). `stop` walks caret positions:
// even 2c = caret in the gap before tile c (typing inserts), odd 2i+1 = tile i selected (typing replaces).
export const D = {
  draft: new Array<string>(),
  dEls: new Array<HTMLElement>(),
  stop: 0,
  wasOk: false,
  lastPrompt: "",
};

/** Forget the draft row (a new board is being mounted, or the word has become a committed row). */
export function resetDraft(): void {
  D.dEls = [];
  D.draft = [];
  D.stop = 0;
  D.wasOk = false;
}

export const MAXLEN = 6; // dictionary words are 3–6 letters, so every row fits the 6-column grid (--cols)
export const word = () => D.draft.join("");

export const box = (): HTMLElement => lastChild($("draft"));

/** Live read-out of what the draft would do: {ok, kind, at, msg}. */
/** What the draft would do right now. `ok` = a legal move; `kind`/`at` locate the edit; `msg` is the hint or the reason it is refused. */
export interface DraftStatus {
  ok?: boolean;
  kind?: "~" | "+" | "-" | null;
  at?: number;
  msg: string;
  bad?: boolean;
}

export function status(): DraftStatus {
  const cur = current(),
    w = word(),
    hz = activeHazards();
  if (!w) {
    const dead = hz.length
      ? detectDeadEnd({ cur, goal: puzzle().goal, nextStroke: path().length, state: stepState(), hazards: hz }, DICT)
      : null;
    return dead ? { msg: dead, bad: true } : { msg: `One edit from <b>${cur}</b>: swap, add or remove a letter` };
  }
  if (w === cur)
    return { msg: "Tap a letter to <b>swap</b> it, or the gap between letters to <b>add</b> one. ⌫ <b>removes</b>." };
  const r = tryMove(live(), w, DICT);
  if (r.ok) return { ok: true, kind: editKind(cur, w), msg: "", at: firstDiff(cur, w) };
  const one = isOneEdit(cur, w);
  return {
    kind: one ? editKind(cur, w) : null,
    at: r.culpritAt !== undefined ? r.culpritAt : r.lock ? -1 : one ? firstDiff(cur, w) : -1,
    msg: r.reason,
    bad: true,
  };
}

// the "waiting" label is three static dots (no animation, so it doesn't read as loading)
export const DOTS = ["•", "••", "•••"],
  dotN = 2;

// ---- draft tiles: surgical updates, never a rebuild ----
export function ghostOut(t: HTMLElement): void {
  // a removed tile shrinks away from where it stood
  if (calm.matches) return void t.remove();
  const r = t.getBoundingClientRect(),
    b = box().getBoundingClientRect(),
    g = cloneEl(t);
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
export function insertTile(i: number, ch: string): void {
  const t = tile(ch);
  D.dEls.splice(i, 0, t);
  D.draft.splice(i, 0, ch);
  box().insertBefore(t, D.dEls[i + 1] ?? null);
  pop(t);
}
export function setTile(i: number, ch: string): void {
  D.draft[i] = ch;
  const t = nth(D.dEls, i);
  t.textContent = ch;
  pop(t, { duration: 130 });
}
export function dropTile(i: number): void {
  const [t] = D.dEls.splice(i, 1);
  D.draft.splice(i, 1);
  if (t) ghostOut(t);
}
export function wipe(silent: boolean): void {
  while (D.dEls.length) {
    const t = nth(D.dEls, -1);
    D.dEls.pop();
    D.draft.pop();
    silent ? t.remove() : ghostOut(t);
  }
  D.stop = 0;
  D.wasOk = false;
}
export function removeAtStop(forward: boolean): void {
  const c = D.stop >> 1;
  if (D.stop & 1) {
    dropTile(c);
    D.stop = c * 2;
  } // selected tile
  else if (forward) {
    if (c < D.draft.length) dropTile(c);
  } // Delete key
  else if (c > 0) {
    dropTile(c - 1);
    D.stop = (c - 1) * 2;
  } // Backspace
}

export function prompt(html: string, cls = ""): void {
  // one persistent pill; it fades/slides via CSS, text only rewritten when it changes
  const sig = html + "|" + cls;
  if (sig === D.lastPrompt) return;
  D.lastPrompt = sig;
  const p = $("prompt"),
    was = p.classList.contains("show");
  if (html) {
    p.innerHTML = `<span>${html}</span>`;
    if (was)
      anim(
        p.firstElementChild,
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
export const wide = matchMedia("(min-width:701px) and (pointer:fine)");
export function placePrompt(): void {
  const p = $("prompt"),
    d = $opt("draft");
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

export function renderSlot(errMsg?: string): void {
  const li = $opt("draft");
  if (!li || done()) return;
  if (errMsg == null) D.dEls.forEach((t) => t.classList.remove("bad"));
  const st = status(),
    cur = current(),
    lab = firstChild(li);
  const k = st.kind ? KIND[st.kind] : null,
    want = k ? k[0] : "wait";
  if (lab.dataset.k !== want) {
    lab.dataset.k = want;
    lab.className = "lab " + want;
    if (k) pop(lab, { duration: 150 });
  }
  const text = k ? kindHtml(k) : nth(DOTS, dotN);
  if (lab.innerHTML !== text) lab.innerHTML = text;
  if (k) lab.setAttribute("aria-label", k[2]);
  else lab.removeAttribute("aria-label");
  const marks = draftMarks({
    cur,
    draft: word(),
    state: stepState(),
    nextStroke: path().length,
    hazards: activeHazards(),
  });
  const tilesEl = box();
  let pad = tilesEl.querySelector<HTMLElement>(".cart-pad");
  if (marks.cartBlocked >= 0) {
    if (!pad) {
      pad = el("span", "cart-pad");
      pad.setAttribute("aria-hidden", "true");
      tilesEl.prepend(pad);
    }
    pad.style.gridColumn = String(marks.cartBlocked + 1);
    pad.style.gridRow = "1";
  } else pad?.remove();
  D.dEls.forEach((t, i) => {
    t.classList.toggle("lock", marks.locks.has(i));
    const hb = marks.hots.get(i) ?? "";
    t.classList.toggle("hot", !!hb && hb !== "✓");
    t.classList.toggle("hot-now", hb === "!");
    t.classList.toggle("hot-ok", hb === "✓");
    if (hb) t.dataset.hot = hb;
    else delete t.dataset.hot;
    t.classList.toggle("cart-cool", marks.cartBlocked === i && D.draft[i] === cur[i]);
    if (errMsg == null) t.classList.toggle("bad", marks.water.has(i));
    const sub = st.kind === "~" && i === st.at,
      add = st.kind === "+" && i === st.at;
    t.style.gridColumn = String(i + 1);
    t.style.gridRow = marks.cartBlocked >= 0 ? "1" : "";
    t.dataset.i = String(i);
    t.classList.toggle("chg", sub || add);
    t.classList.toggle("sub", sub);
    t.classList.toggle("add", add);
    t.classList.toggle("sel", D.stop === i * 2 + 1);
  });
  li.setAttribute("aria-label", `Your next word: ${word() || "empty"}`);
  const nudge = !word() && st.bad;
  prompt(
    errMsg ?? (st.ok ? `<b>${KIND_NAME[st.kind ?? "~"]}</b> ${cur} → ${word()}` : nudge ? st.msg : ""),
    errMsg || nudge ? "err" : st.ok ? "ok" : "",
  );
  const go = document.querySelector<HTMLElement>("#kb .go");
  go?.classList.toggle("ready", !!st.ok);
  if (st.ok && !D.wasOk) {
    bump(go, 1.12);
    D.dEls.forEach((t, i) => bump(t, 1.07, { delay: i * 24 }));
    cue(CUE.MOVE_READY, { delay: 0.06 });
  } // "this move is good" cue
  D.wasOk = !!st.ok;
}

export function jolt(t: Element): void {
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
export function rejectDraft(msg: string, lockAt?: number[]): void {
  const st = status(),
    culprit = st.at !== undefined && st.at >= 0 && st.at < D.dEls.length ? nth(D.dEls, st.at) : null;
  renderSlot(msg);
  D.dEls.forEach((t) => t.classList.remove("bad"));
  culprit?.classList.add("bad"); // stays marked until the next keystroke
  D.dEls.forEach((t) =>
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
  if (lockAt) {
    // the stuck tile is in the row above: point at it
    const rows = [...$("chain").querySelectorAll<HTMLElement>("li:not(.draft):not(.goal)")],
      at = rows.at(-1)?.querySelectorAll<HTMLElement>(".t");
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
  cue(lockAt ? CUE.MOVE_REJECTED_LOCK : CUE.MOVE_REJECTED);
}
