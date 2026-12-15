// Tiny DOM helpers shared by every ui module.
import type { DomId } from "./dom-ids";

/** The element with this id. Throws if the page does not have it (index.html is the contract). */
export function $<T extends HTMLElement = HTMLElement>(id: DomId): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} is missing from index.html`);
  return e as T;
}

/** The element with this id, or null when it may legitimately not exist (the draft row and the demo board come and go). */
export const $opt = <T extends HTMLElement = HTMLElement>(id: DomId): T | null =>
  document.getElementById(id) as T | null;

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
