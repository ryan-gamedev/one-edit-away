import { $ } from "./ui/dom";
import { MODES, isMode, puzzleNumber } from "./domain";
import { LIVE_DAY, hashDate, hashMode, key, queryDate } from "./state/launch";

import { startFeedback } from "./ui/sound-effects";
import { startEffects } from "./state/effects";
import { startTelemetry } from "./state/telemetry";
import { startViews } from "./ui/render";
import { initSettings } from "./ui/settings";
import { initHistory } from "./ui/history";
import { initArchive } from "./ui/archive";
import { initReplay } from "./ui/replay";
import { initShare } from "./ui/share";
import { initScoring } from "./ui/scoring";
import { initTray } from "./ui/tray";
import { initKeyboard } from "./ui/keyboard";
import { initHelp } from "./ui/help";
import { initResult } from "./ui/result";
import { initStroke } from "./ui/stroke";
import { initModal } from "./ui/modal";
import { introHelp, introMode } from "./ui/intro";
import { ensureLoaded } from "./ui/load";
import { MODE_TAB, paintMode, placeThumb, switchMode } from "./ui/mode-switch";
import { intro, mount } from "./ui/mount";

paintMode();
$("hole").textContent = String(puzzleNumber(key));
$("date").textContent = new Date(key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
for (const mode of MODES) {
  const a = $(MODE_TAB[mode]);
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
  if (isMode(h)) switchMode(h);
}); // back button / edited URL
addEventListener("resize", () => placeThumb(false));
document.fonts?.ready.then(() => placeThumb(false));
placeThumb(false);
startEffects();
startTelemetry();
startFeedback();
startViews();
initSettings();
initHistory();
initArchive();
initReplay();
initShare();
initScoring();
initTray();
initKeyboard();
initHelp();
initResult();
initStroke();
initModal();
ensureLoaded(() => {
  intro(mount());
  introMode();
  introHelp();
});
