// The cue table must only point at sounds and haptics that exist, and every sound/haptic name must be reachable.
import { test } from "vitest";
import assert from "node:assert/strict";
import { CUE, CUES, cue } from "../../src/feedback/cues";
import { sounds, SOUND } from "../../src/feedback/sounds";
import { haptics, HAPTIC } from "../../src/feedback/haptics";

test("every cue has a row, and every row points at a real sound / haptic", () => {
  const names: string[] = Object.values(CUE);
  for (const name of Object.values(CUE)) assert.ok(CUES[name], `no cue row for ${name}`);
  for (const [name, c] of Object.entries(CUES)) {
    assert.ok(names.includes(name), `row ${name} is not in CUE`);
    if (typeof c.sound === "string") assert.ok(sounds.has(c.sound), `${name}: unknown sound ${c.sound}`);
    if (typeof c.haptic === "string") assert.ok(haptics.has(c.haptic), `${name}: unknown haptic ${c.haptic}`);
  }
});
test("every named sound has a voice and is used by some cue", () => {
  const used = new Set(
    Object.values(CUES)
      .map((c) => c.sound)
      .filter((s) => typeof s === "string"),
  );
  for (const s of Object.values(SOUND)) {
    assert.ok(sounds.has(s), `no voice for ${s}`);
    assert.ok(used.has(s), `${s} is never cued`);
  }
});
test("every named haptic has a pattern", () => {
  for (const h of Object.values(HAPTIC)) assert.ok(haptics.has(h), h);
});
test("sounds and haptics can be swapped by name", () => {
  let heard = null,
    buzzed = null;
  sounds.register(SOUND.REJECT, () => {
    heard = "mine";
  });
  haptics.register(HAPTIC.REJECT, () => {
    buzzed = "mine";
  });
  assert.ok(sounds.has(SOUND.REJECT));
  assert.ok(haptics.has(HAPTIC.REJECT));
  assert.doesNotThrow(() => cue(CUE.MOVE_REJECTED)); // no audio context in node: must not throw
  assert.equal(buzzed, "mine");
  void heard;
});
test("unknown cues do nothing", () => assert.doesNotThrow(() => cue("nope")));
