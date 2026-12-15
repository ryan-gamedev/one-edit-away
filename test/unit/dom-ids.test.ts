import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderDomIds } from "../../scripts/build-dom-ids";

test("src/ui/dom-ids.ts lists every id in index.html (run `npm run build:ids` after changing one)", () => {
  assert.equal(readFileSync("src/ui/dom-ids.ts", "utf8"), renderDomIds(readFileSync("index.html", "utf8")));
});
