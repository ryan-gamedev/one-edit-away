// How the scorecard's late parts arrive: the crowd line and best route keep their place with a quiet placeholder, so
// nothing moves (the Share button stays where the thumb is), and the real text fades up into it.
import { anim, calm } from "../feedback/fx";
import { $, el } from "./dom";

const rise = (n: Element | null, delay = 0, ms = 240) =>
  anim(
    n,
    [
      { transform: "translateY(6px)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: ms, delay },
  );

/** Make a part arrive: if the scorecard is on screen it is animated now, else `enterResult` plays it on open. */
export function arrive(change: () => void, play: () => void): void {
  change();
  if ($("result").open && !calm.matches) play();
}

/** Grey dashed chips standing where the best route will be (same box as the real ones, so nothing shifts). */
export function waitChips(ol: HTMLElement, count: number, len: number): void {
  ol.hidden = false;
  ol.replaceChildren(...Array.from({ length: count }, () => el("li", "wait", "·".repeat(len))));
}

export function chipsIn(ol: HTMLElement, delay = 0): void {
  [...ol.children].forEach((c, i) => rise(c, delay + i * 45, 200));
  anim($("best-lbl"), [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay });
}

/** The crowd line's placeholder: the same two lines, empty, so the real ones land in the same box. */
export function crowdWait(box: HTMLElement): void {
  box.hidden = false;
  box.classList.add("pending");
  box.replaceChildren(el("b", "sk", " "), el("small", "sk", " "));
}

export function crowdIn(box: HTMLElement, delay = 0): void {
  box.classList.remove("pending");
  for (const n of box.children) rise(n, delay);
}

/** The scorecard just opened: play the entrance of every late part that is already in place. */
export function enterResult(): void {
  const note = $("tk-note"),
    ol = $("best-path"),
    crowd = $("crowd");
  if (!note.hidden) rise(note, 0.52e3, 220);
  if (!ol.hidden && !ol.querySelector(".wait")) chipsIn(ol, 560);
  if (!crowd.hidden && !crowd.classList.contains("pending")) crowdIn(crowd, 640);
}
