import { $, el, targetEl } from "./dom";
import { EASE, anim, wobble, snap, glide } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { ready, done } from "../state/store";
import { D, MAXLEN, insertTile, removeAtStop, renderSlot, setTile, wipe } from "./draft-row";
import { modalOpen } from "./modal";
import { submit } from "./stroke";

export function press(k: string, repeat?: boolean): void {
  // repeat: a held backspace
  if (!ready() || done()) return;
  if (k === "go") return submit();
  if (k.length === 1 && waterSet.has(k)) {
    wobble(kbBtn[k] ?? $("draft"));
    cue(CUE.KEY_REJECTED);
    return renderSlot(`Letter ${k.toUpperCase()} is in the water`);
  }
  const first = snap(D.dEls),
    n0 = D.draft.length,
    s0 = D.stop;
  if (k === "clear") {
    wipe(false);
    if (n0) cue(CUE.ROW_CLEAR);
  } else if (k === "back" || k === "del") {
    removeAtStop(k === "del");
    if (D.draft.length < n0) cue(repeat ? CUE.TILE_REPEAT : CUE.TILE_REMOVE, repeat ? { v: 0.5 } : {});
  } else if (k === "left") D.stop = Math.max(0, D.stop - 1);
  else if (k === "right") D.stop = Math.min(D.draft.length * 2, D.stop + 1);
  else if (k === "home") D.stop = 0;
  else if (k === "end") D.stop = D.draft.length * 2;
  else if (D.stop & 1) {
    setTile(D.stop >> 1, k);
    D.stop++;
    cue(CUE.TILE_REPLACE, { letter: k });
  } // replace the selected tile
  else if (D.draft.length < MAXLEN) {
    insertTile(D.stop >> 1, k);
    D.stop += 2;
    cue(CUE.TILE_PLACE, { letter: k });
  } else {
    wobble($("draft"));
    cue(CUE.ROW_FULL);
    return renderSlot(`Up to ${MAXLEN} letters`);
  }
  if (D.stop !== s0 && D.draft.length === n0 && !/^[a-z]$/.test(k)) cue(CUE.CARET_MOVE); // arrows / Home / End
  renderSlot();
  glide(D.dEls, first); // neighbours slide into their new columns
}

// ---- on-screen keyboard (Wordle layout; CSS shows it only on small/touch screens) ----
export const LABEL: Record<string, string> = { back: "⌫", go: "ENTER" };
export const ARIA: Record<string, string> = { back: "backspace", go: "submit" };
export const kbBtn: Record<string, HTMLButtonElement> = {};
let waterSet = new Set<string>();

/** Paint Water Hazard (disabled wave keys) and Dogleg (gold highlight) on the on-screen keyboard. */
export function syncKeyboardHazards(waterLetters: string, doglegLetter: string | null): void {
  waterSet = new Set(waterLetters);
  for (const [k, b] of Object.entries(kbBtn)) {
    if (k.length !== 1) continue;
    const wet = waterSet.has(k);
    b.classList.toggle("water", wet);
    b.classList.toggle("dogleg", !wet && k === doglegLetter);
    if (wet) {
      b.setAttribute("aria-disabled", "true");
      b.setAttribute("aria-label", `${k}, water hazard`);
    } else {
      b.removeAttribute("aria-disabled");
      b.setAttribute("aria-label", k);
    }
  }
}
// Act on pointer-down (no 300ms click delay, and the cap visibly sinks in the same frame). Holding ⌫ repeats.
// `.down` is set from JS rather than relying on :active, which iOS delays. Pointers are tracked by id so two thumbs work.
export const kpv = el("div", "", "");
export let kpvFor: HTMLElement | null = null;
export function preview(b: HTMLElement): void {
  // touch only: your thumb hides the key, so show the letter above it
  const kr = $("kb").getBoundingClientRect(),
    r = b.getBoundingClientRect();
  kpv.textContent = b.dataset.k ?? "";
  kpv.style.left = Math.max(2, Math.min(kr.width - 58, r.left - kr.left + r.width / 2 - 28)) + "px";
  kpv.style.top = r.top - kr.top - 70 + "px";
  kpv.style.opacity = "1";
  kpvFor = b;
  anim(kpv, [{ transform: "translateY(8px) scale(.75)" }, { transform: "none" }], {
    duration: 110,
    easing: EASE.spring,
  });
}
export let repeat: ReturnType<typeof setTimeout> | undefined;
export const downs = new Map<number, HTMLElement>();
export const stopRepeat = () => {
  clearTimeout(repeat);
  clearInterval(repeat);
};
export const release = (e: PointerEvent) => {
  const b = downs.get(e.pointerId);
  b?.classList.remove("down");
  downs.delete(e.pointerId);
  if (b && b === kpvFor) {
    kpv.style.opacity = "0";
    kpvFor = null;
  }
  if (!downs.size) stopRepeat();
};

// physical keyboard — also presses the matching on-screen key so both feel like one instrument
export function flash(k: string): void {
  const b = kbBtn[k];
  if (!b) return;
  b.classList.add("down");
  setTimeout(() => b.classList.remove("down"), 90);
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initKeyboard(): void {
  // tap a typed letter to select it (typing replaces it); tap its left edge to insert before it; tap a selected letter again to insert after it
  $("chain").addEventListener("click", (e) => {
    const t = targetEl(e).closest<HTMLElement>("#draft .t:not(.gone)");
    if (!t || done()) return;
    const i = Number(t.dataset.i),
      r = t.getBoundingClientRect();
    D.stop = e.clientX < r.left + r.width * 0.35 ? i * 2 : D.stop === i * 2 + 1 ? i * 2 + 2 : i * 2 + 1;
    cue(CUE.CARET_MOVE);
    renderSlot();
  });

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

  kpv.id = "kpv";

  kpv.setAttribute("aria-hidden", "true");

  $("kb").append(kpv);

  $("kb").addEventListener("pointerdown", (e) => {
    const b = targetEl(e).closest<HTMLElement>("button[data-k]");
    if (!b) return;
    b.classList.add("down");
    downs.set(e.pointerId, b);
    press(b.dataset.k ?? "");
    if (e.pointerType !== "mouse" && b.dataset.k?.length === 1) preview(b);
    if (b.dataset.k === "back") {
      stopRepeat();
      repeat = setTimeout(() => {
        repeat = setInterval(() => press("back", true), 60);
      }, 380);
    }
  });

  for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) $("kb").addEventListener(ev, release);

  $("kb").addEventListener("mousedown", (e) => e.preventDefault());
  // keep focus off the buttons so the hardware keyboard keeps working
  $("kb").addEventListener("click", (e) => {
    const b = targetEl(e).closest<HTMLElement>("button[data-k]");
    if (b && e.detail === 0) press(b.dataset.k ?? "");
  });
  // keyboard-activated only
  $("kb").addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("keydown", (e) => {
    if (modalOpen()) return; // Esc/Enter/Tab belong to the dialog
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") {
      if (targetEl(e).closest?.("button, summary")) return;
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
    if (e.key.length === 1 && !/[a-zA-Z]/.test(e.key) && e.key !== " " && ready() && !done()) {
      wobble($("draft"));
      cue(CUE.KEY_REJECTED);
      return renderSlot("Letters only, please");
    }
    if (/^[a-zA-Z]$/.test(e.key)) {
      targetEl(e).closest?.<HTMLElement>("button, summary")?.blur();
      const k = e.key.toLowerCase();
      flash(k);
      press(k);
    } // typing always plays, even if a button still has focus
  });
}
