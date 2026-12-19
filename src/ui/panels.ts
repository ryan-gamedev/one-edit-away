// The parts of the page that are a plain function of the game: the stroke counter, the tray and the "not saved" strip.
import { renderBanner } from "./banner";
import { renderHazards } from "./hazards";
import { renderHud } from "./hud";
import { renderTray } from "./tray";

/** Bring the counter, tray, hazard strip and banner in line with the game on screen. `animate` rolls the numbers instead of jumping. */
export function renderPanels(animate = false): void {
  renderHud(animate);
  renderHazards();
  renderTray();
  renderBanner();
}
