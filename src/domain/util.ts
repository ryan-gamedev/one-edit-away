// Small total helpers for the pure layer.

/** The value, which must exist (a Map entry the code just put there, a field a mode guarantees). */
export function need<T>(value: T | null | undefined, what = "value"): T {
  if (value === null || value === undefined) throw new Error(`missing ${what}`);
  return value;
}

/** The item at `i` (negative counts from the end). Throws if there is none; use it where the markup or the game guarantees one. */
export function nth<T>(items: ArrayLike<T>, i: number): T {
  const item = items[i < 0 ? items.length + i : i];
  if (item === undefined) throw new Error(`no item at ${i} of ${items.length}`);
  return item;
}
