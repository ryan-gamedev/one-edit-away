// How the calendar dialog moves: the stats rise in, months slide past each other like a carousel, the picked day springs.
// The dialog never changes height (the grid always holds six weeks and the day strip its row), so nothing here resizes it.
import { EASE, anim, calm } from "../feedback/fx";

/** The dialog just opened with fresh content. */
export function enterHistory(body: HTMLElement): void {
  anim(
    body,
    [
      { opacity: 0, transform: "translateY(8px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 200, delay: 80 },
  );
}

/** A new month was drawn into `root`; `dir` is 1 for later, -1 for earlier. `old` is the grid it replaced. */
export function pageIn(root: HTMLElement, dir: number, old: HTMLElement | null): void {
  const grid = root.querySelector<HTMLElement>(".calgrid");
  if (!grid) return;
  if (old && !calm.matches) {
    const ghost = old.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.cssText = `position:absolute;left:0;right:0;top:${old.offsetTop}px;pointer-events:none`;
    root.style.position = "relative";
    root.style.overflow = "hidden";
    root.append(ghost);
    const clean = () => {
      ghost.remove();
      root.style.position = root.style.overflow = "";
    };
    const out = anim(
      ghost,
      [
        { transform: "none", opacity: 1 },
        { transform: `translateX(${-dir * 100}%)`, opacity: 0.2 },
      ],
      { duration: 260, easing: EASE.out, fill: "forwards" },
    );
    out ? void out.finished.then(clean, clean) : clean();
  }
  anim(grid, [{ transform: `translateX(${dir * 100}%)` }, { transform: "none" }], { duration: 260, easing: EASE.out });
  anim(root.querySelector(".calmonth"), [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
}

/** The strip under the grid was filled for a newly picked day. */
export function stripIn(strip: HTMLElement, picked: HTMLElement | null): void {
  anim(strip, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  anim(picked, [{ transform: "scale(1.2)" }, { transform: "none" }], { duration: 300, easing: EASE.spring });
}
