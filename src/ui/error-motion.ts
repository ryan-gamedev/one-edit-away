// The "couldn't load" view arriving, and the retry that follows (proposals a / b / c).
import { EASE, anim, wobble } from "../feedback/fx";
import { $ } from "./dom";
import { retire, variant, type Ghost, placeGhosts, takeGhosts } from "./motion";

/** Before the error replaces the skeleton: keep the skeleton's tiles. */
export const holdSkeleton = (): Ghost[] => takeGhosts([...$("chain").querySelectorAll(".sk")]);

const rise = (n: Element, delay = 0) =>
  anim(
    n,
    [
      { transform: "translateY(12px)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 260, delay },
  );

/** a: the message rises in · b: it rises and shakes, a refusal · c: the skeleton tiles crumble away, then the message rises. */
export function arrive(li: HTMLElement, tiles: Ghost[]): void {
  const v = variant("error");
  if (v === "a") rise(li);
  else if (v === "b") {
    rise(li);
    setTimeout(() => wobble(li), 160);
  } else {
    placeGhosts($("chain"), tiles).forEach((t, i) =>
      retire(
        t,
        anim(
          t,
          [
            { transform: "none", opacity: 1 },
            { transform: `translateY(18px) rotate(${i % 2 ? 10 : -10}deg) scale(.5)`, opacity: 0 },
          ],
          {
            duration: 300,
            delay: i * 40,
            easing: EASE.soft,
            fill: "both",
          },
        ),
      ),
    );
    rise(li, 260);
  }
}

/** Try again was pressed: the message lifts away (b, c) before the skeleton fades back in. */
export function retrying(li: HTMLElement, go: () => void): void {
  const v = variant("error"),
    ghost = v === "a" ? [] : takeGhosts([li]);
  go();
  const sk = $("chain").firstElementChild;
  if (v === "a" || !sk) return;
  anim(sk, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE.soft });
  placeGhosts($("chain"), ghost).forEach((g) =>
    retire(
      g,
      anim(
        g,
        [
          { transform: "none", opacity: 1 },
          { transform: "translateY(-10px)", opacity: 0 },
        ],
        { duration: 180, fill: "both" },
      ),
    ),
  );
}
