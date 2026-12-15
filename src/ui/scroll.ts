import { $ } from "./dom";
import { calm } from "../feedback/fx";
// ---- scrolling: only move the page when the draft row would end up behind the keyboard dock ----
// Where a node really sits, ignoring any transform an animation is applying right now (so we can aim at where it is *going*).
export function settled(node: Element) {
  const r = node.getBoundingClientRect(),
    dy = new DOMMatrixReadOnly(getComputedStyle(node).transform).m42;
  return { top: r.top - dy, bottom: r.bottom - dy };
}
/** Auto-scroll after a stroke: the flag row (the goal) is the last thing in the chain, so keep *it* above the keyboard, so the player always sees where the hole is.
 *  The draft they type in comes first: it never gets pushed up under the sticky header to make room. */
export function keepVisible(draftEl: Element) {
  const goalEl = $("chain").querySelector(".goal") || draftEl;
  const dock = $("dock").getBoundingClientRect(),
    pin = $("pin").getBoundingClientRect().bottom;
  const g = settled(goalEl),
    d = settled(draftEl);
  let by = g.bottom + 24 - dock.top; // 24 = breathing room under the flag row (the status pill may briefly overlap it)
  if (by > 0)
    by = Math.min(by, d.top - pin - 8); // …but keep the draft row clear of the header
  else if (d.top < pin)
    by = d.top - pin - 12; // scrolled too far down: bring the draft back
  else return;
  if (Math.abs(by) < 1) return;
  window.scrollBy({ top: by, behavior: calm.matches ? "auto" : "smooth" });
}
