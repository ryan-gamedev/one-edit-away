import { test, expect } from "vitest";
import { generate } from "./generate.js";
import golden from "./golden.json";

test("puzzle generation matches the frozen snapshot", () => {
  expect(generate()).toEqual(golden);
}, 240_000);
