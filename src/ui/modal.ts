import { calm, EASE, anim } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { targetEl } from "./dom";
import { disarm } from "./tray";

// ---- modals: native <dialog> (focus trap, Esc, inert page) with animated open/close ----
/** Open a `<dialog>` (passed as the element `$` returns). */
export function openModal(d: HTMLDialogElement): void {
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
/** Dialogs that are animating shut (a second close must not start another animation). */
const closing = new WeakSet<HTMLDialogElement>();

export function closeModal(d: HTMLDialogElement): void {
  if (!d.open || closing.has(d)) return;
  cue(CUE.DIALOG_CLOSE);
  const done = () => {
    closing.delete(d);
    d.close();
  };
  if (calm.matches) return done();
  closing.add(d);
  const a = d.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(14px) scale(.97)" },
    ],
    { duration: 130, easing: "ease-in", fill: "forwards" },
  );
  let b: Animation | undefined;
  try {
    b = d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards", pseudoElement: "::backdrop" });
  } catch {}
  a.onfinish = () => {
    done();
    a.cancel();
    b?.cancel();
  }; // cancel the backdrop's fill too, or its opacity:0 sticks and dims nothing on the next open
}
export const modalOpen = () => !!document.querySelector("dialog[open]");
// Mouse/touch users: a clicked header button (theme, history, ?) or the button a closed dialog hands focus back to must not keep focus,
// or letters and Enter would be swallowed by it. Keyboard (Tab) users keep their focus ring and native Enter/Space on buttons.
export let pointerNav = false;
export const dropFocus = () => {
  if (pointerNav) document.activeElement?.closest<HTMLElement>("button, summary")?.blur();
};

/** The top bar of a dialog: the "Close ✕" pill (and, once initModal moves it in, the title). It sticks, so a long dialog keeps it in view. The visible word is its accessible name. */
function closeRow(): HTMLElement {
  const row = document.createElement("div");
  row.className = "xrow";
  row.innerHTML =
    '<button type="button" class="xbtn" data-close>Close <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>';
  return row;
}

/** Wire Close ✕ row, Esc/backdrop close, and focus-drop onto a `<dialog>`. */
export function wireDialog(d: HTMLDialogElement): void {
  const panel = d.querySelector<HTMLElement>(".panel");
  if (panel && !panel.querySelector(".xrow")) {
    const row = closeRow();
    const title = panel.firstElementChild;
    if (title?.classList.contains("lbl")) row.prepend(title); // the title shares the Close row
    panel.prepend(row);
    panel.tabIndex = -1; // a dialog opens focused on itself, not on the ✕ that comes first
    panel.autofocus = true;
  }
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeModal(d);
  }); // Esc
  d.addEventListener("click", (e) => {
    if (e.target === d || targetEl(e).closest("[data-close]")) closeModal(d);
  }); // backdrop / ✕ / buttons
  d.addEventListener("close", dropFocus);
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initModal(): void {
  for (const d of document.querySelectorAll("dialog")) wireDialog(d);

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

  document.querySelector(".top")?.addEventListener("click", () => setTimeout(dropFocus, 0));
}
