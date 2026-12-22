// The "couldn't load" view arriving, and the retry that follows.
import { EASE, anim } from "../feedback/fx";
import { $ } from "./dom";
import { placeGhosts, retire, takeGhosts, type Ghost } from "./motion";

/** Before the error replaces the skeleton: keep the skeleton's tiles. */
export const holdSkeleton = (): Ghost[] => takeGhosts([...$("chain").querySelectorAll(".sk")]);

/** The skeleton tiles crumble away, then the message rises in. */
export function arrive(li: HTMLElement, tiles: Ghost[]): void {
  placeGhosts($("chain"), tiles).forEach((t, i) =>
    retire(
      t,
      anim(
        t,
        [
          { transform: "none", opacity: 1 },
          { transform: `translateY(18px) rotate(${i % 2 ? 10 : -10}deg) scale(.5)`, opacity: 0 },
        ],
        { duration: 300, delay: i * 40, easing: EASE.soft, fill: "both" },
      ),
    ),
  );
  anim(
    li,
    [
      { transform: "translateY(12px)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 260, delay: 260 },
  );
}

/** Try again was pressed: the message lifts away while the skeleton fades back in. */
export function retrying(li: HTMLElement, go: () => void): void {
  const ghost = takeGhosts([li]);
  go();
  const sk = $("chain").firstElementChild;
  if (!sk) return;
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
