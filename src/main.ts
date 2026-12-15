import { $ } from "./ui/dom";
import { puzzleNumber } from "./domain";
import { LIVE_DAY, hashDate, hashMode, key, queryDate } from "./state/launch";

import { startEffects } from "./state/effects";
import { startViews } from "./ui/render";
import { introHelp, introMode } from "./ui/intro";
import { ensureLoaded } from "./ui/load";
import { paintMode, placeThumb, switchMode } from "./ui/mode-switch";
import { intro, mount } from "./ui/mount";
// Modules that wire themselves to the page when loaded (listeners, observers, switches).
import "./ui/settings";
import "./ui/history";
import "./ui/archive";
import "./ui/replay";
import "./ui/share";
import "./ui/tray";
import "./ui/keyboard";
import "./ui/help";
import "./ui/result";
import "./ui/stroke";
import "./ui/modal";

paintMode();
$("hole").textContent = String(puzzleNumber(key));
$("date").textContent = new Date(key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
for (const [id, mode] of [
  ["m-classic", "classic"],
  ["m-bunker", "bunker"],
] as const) {
  const a = $(id);
  a.href = "#" + mode;
  a.addEventListener("click", (e) => {
    e.preventDefault();
    switchMode(mode);
  });
}
addEventListener("hashchange", () => {
  const want = hashDate() ?? queryDate,
    h = hashMode();
  if ((want ?? null) !== (LIVE_DAY ? null : key)) {
    location.reload();
    return;
  } // a different archive day (or back to today) needs a fresh page
  if (h === "bunker" || h === "classic") switchMode(h);
}); // back button / edited URL
addEventListener("resize", () => placeThumb(false));
document.fonts?.ready.then(() => placeThumb(false));
placeThumb(false);
startEffects();
startViews();
ensureLoaded(() => {
  intro(mount());
  introMode();
  introHelp();
});
