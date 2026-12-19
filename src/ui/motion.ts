// SCAFFOLD for the animation proposals (docs/ANIMATION-PROPOSALS.md): every high-impact fix has variants "a" | "b" | "c",
// picked by localStorage `oea:anim` (e.g. {"undo":"b"}). Once a winner is chosen the losers and this switch are deleted.
import { load } from "../state/storage";
import { calm } from "../feedback/fx";

export type Fix = "undo" | "tray" | "hard" | "error";
export type Variant = "a" | "b" | "c";

const FIXES: Fix[] = ["undo", "tray", "hard", "error"];
const pick = (fix: Fix): Variant => {
  const v = load<Partial<Record<Fix, Variant>>>("oea:anim", {})[fix];
  return v === "b" || v === "c" ? v : "a";
};
export const variant = pick;

/** Mirror the choices onto <html> so CSS variants can key off them. Call once, at boot. */
export function initMotion(): void {
  for (const f of FIXES) document.documentElement.dataset[`anim${f[0]!.toUpperCase()}${f.slice(1)}`] = pick(f);
}

/** A node that is about to leave the page, kept as a clone at the same spot so it can animate out. */
export interface Ghost {
  node: HTMLElement;
  rect: DOMRect;
}
export const takeGhosts = (nodes: Element[]): Ghost[] =>
  calm.matches
    ? []
    : nodes
        .map((n) => ({ node: n.cloneNode(true) as HTMLElement, rect: n.getBoundingClientRect() }))
        .filter((g) => g.rect.width > 0);

/** Put the clones back (fixed, pointer-transparent) inside `host`, so the page's own selectors still style them. */
export function placeGhosts(host: Element, ghosts: Ghost[]): HTMLElement[] {
  return ghosts.map(({ node, rect }) => {
    node.classList.add("ghost");
    node.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;margin:0;pointer-events:none;z-index:3`;
    node.removeAttribute("id");
    host.append(node);
    return node;
  });
}

/** Remove a ghost once its animation is over (or at once if there was none). */
export const retire = (g: HTMLElement, a: Animation | null) => {
  if (a)
    a.finished.then(
      () => g.remove(),
      () => g.remove(),
    );
  else g.remove();
};
