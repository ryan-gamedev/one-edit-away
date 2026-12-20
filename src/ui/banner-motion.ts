// How the "not saved" strip arrives and leaves: it slides out from under the header while the HUD and board glide
// with it on the compositor (transform only, no overshoot, like the mode pill).
import { EASE, anim, calm } from "../feedback/fx";
import { $ } from "./dom";

let ticket = 0;

/** Everything the strip pushes: the HUD, the hazard strip and the chain. */
const below = () => [$("hud"), $("hazards"), $("chain")].filter((n) => !n.hidden);

/** Show or hide the strip (its text is already filled in). `animate` is false for the first paint of the page. */
export function setBanner(b: HTMLElement, on: boolean, animate: boolean): void {
  const mine = ++ticket;
  if (!animate || calm.matches) {
    b.hidden = !on;
    return;
  }
  b.hidden = false;
  $("pin").classList.add("moving"); // the pin's own dark background must not show where the HUD has slid away
  const h = b.offsetHeight,
    opts: KeyframeAnimationOptions = { duration: on ? 280 : 200, easing: on ? EASE.out : EASE.soft, fill: "forwards" },
    away = [{ transform: `translateY(-${h}px)` }, { transform: "none" }],
    self = [{ transform: "translateY(-100%)" }, { transform: "none" }];
  const all = [
    anim(b, on ? self : [...self].reverse(), opts),
    ...below().map((n) => anim(n, on ? away : [...away].reverse(), opts)),
  ].filter((a): a is Animation => !!a);
  const end = () => {
    if (mine !== ticket) return;
    b.hidden = !on;
    for (const a of all) a.cancel();
    $("pin").classList.remove("moving");
  };
  void Promise.all(all.map((a) => a.finished)).then(end, () => {});
}
