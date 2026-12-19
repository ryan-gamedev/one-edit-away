import { $ } from "./dom";
import { modeName, replaying } from "../state/store";
import { closeModal } from "./modal";
import { openHolesModal } from "./hazards";
import { endReplay } from "./replay";

// ---- back to today: the way out of an archive round (the calendar in the history dialog is where past days are picked) ----
const BASE = location.pathname;
export function goToday(e: Event): void {
  e.preventDefault();
  if (location.search) location.href = BASE + "#" + modeName();
  else {
    location.hash = modeName();
  }
}
/** Attach this module's listeners to the page. Call once, at boot. */
export function initArchive(): void {
  $("to-today").addEventListener("click", (e) => {
    if ($("to-today").dataset.holes) {
      closeModal($("result"));
      openHolesModal();
    } else goToday(e);
  });

  $("arch-home").addEventListener("click", (e) => {
    if (replaying()) {
      e.preventDefault();
      endReplay();
    } else goToday(e);
  });
}
