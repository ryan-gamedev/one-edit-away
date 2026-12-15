// Tiny DOM helpers shared by every ui module.
import { nth } from "../domain";
import type { DomId, ElementMap } from "./dom-ids";

/** The element with this id. Throws if the page does not have it (index.html is the contract). */
export function $<K extends DomId>(id: K): ElementMap[K] {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} is missing from index.html`);
  return e as ElementMap[K];
}

/** The element with this id, or null when it may legitimately not exist (the draft row and the demo board come and go). */
export const $opt = <K extends DomId>(id: K): ElementMap[K] | null =>
  document.getElementById(id) as ElementMap[K] | null;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string | number | null,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text != null) e.textContent = String(text);
  return e;
}

/** One letter tile. */
export const tile = (ch: string, cls = ""): HTMLSpanElement => el("span", "t " + cls, ch);

/** `querySelector` that must find something (the markup is ours). */
export function must<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const e = root.querySelector<T>(selector);
  if (!e) throw new Error(`${selector} not found`);
  return e;
}

/** The children of an element, as elements. */
export const kids = (e: Element): HTMLElement[] =>
  [...e.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
export const firstChild = (e: Element): HTMLElement => nth(kids(e), 0);
export const lastChild = (e: Element): HTMLElement => nth(kids(e), -1);
export function parentOf(e: Element): HTMLElement {
  if (!(e.parentElement instanceof HTMLElement)) throw new Error("element has no parent");
  return e.parentElement;
}

export { nth };

/** The element an event came from (a click on text still reports an element for our markup). */
export function targetEl(e: Event): Element {
  return e.target instanceof Element ? e.target : document.body;
}

/** A deep copy of an element. */
export function cloneEl(e: HTMLElement): HTMLElement {
  const c = e.cloneNode(true);
  if (!(c instanceof HTMLElement)) throw new Error("clone failed");
  return c;
}
