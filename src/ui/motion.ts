// Ghosts: a node that is about to leave the page is cloned at the same spot, so it can animate out after the page has changed.
import { calm } from "../feedback/fx";

export interface Ghost {
  node: HTMLElement;
  rect: DOMRect;
}
/** Clone the nodes and remember where they are. Returns nothing when motion is off. Call before the page changes. */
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
    for (const n of [node, ...node.querySelectorAll("[id]")]) n.removeAttribute("id"); // the real element keeps the id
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
