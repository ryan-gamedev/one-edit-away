// A button's label, and how it changes: the old text fades out under the new one, and a wait pulses.
import { EASE, anim, calm } from "../feedback/fx";
import { el } from "./dom";

export type LabelKind = "idle" | "busy" | "ok" | "bad";
const waits = new WeakMap<HTMLElement, Animation>();

function inner(b: HTMLElement): HTMLElement {
  let s = b.querySelector<HTMLElement>(":scope > .lt");
  if (!s) {
    s = el("span", "lt", b.textContent);
    b.replaceChildren(s);
  }
  return s;
}

/** Put `text` on the button. `busy` is a wait (the label pulses). */
export function setLabel(b: HTMLElement, text: string, kind: LabelKind = "idle"): void {
  waits.get(b)?.cancel();
  if (calm.matches) {
    b.textContent = text;
    return;
  }
  const s = inner(b);
  if (s.textContent === text) return;
  const ghost = s.cloneNode(true) as HTMLElement;
  ghost.className = "lt ghost";
  b.append(ghost);
  const gone = () => ghost.remove();
  const out = anim(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE.out, fill: "forwards" });
  out ? void out.finished.then(gone, gone) : gone();
  s.textContent = text;
  anim(s, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  if (kind === "busy")
    waits.set(
      b,
      s.animate([{ opacity: 1 }, { opacity: 0.4 }], {
        duration: 650,
        iterations: Infinity,
        direction: "alternate",
        easing: "ease-in-out",
      }),
    );
}
