// The practice hole: started from the tutorial's last slide, scripted on the real board, and recorded nowhere.
import { practicePuzzle, practiceStep } from "../domain";
import { dispatch, live } from "../state/game-store";
import { key } from "../state/launch";
import { modeName, path, practising, ready } from "../state/store";
import { $ } from "./dom";
import { closeModal, modalOpen, openModal } from "./modal";

/** Long enough for the stroke (or, at the end, the celebration) to be seen before a popup covers it. */
const POPUP_MS = 600,
  WON_MS = 1400;
let popupTimer: ReturnType<typeof setTimeout> | undefined;

function popup(title: string, html: string, button: string, delay: number): void {
  popupTimer = setTimeout(() => {
    if (!practising() || modalOpen()) return;
    $("pop-t").textContent = title;
    $("pop-text").innerHTML = html;
    $("pop-ok").textContent = button;
    openModal($("coachpop"));
  }, delay);
}

/** Tell the player what to do next, in a popup and in the strip above the board (both gone off the practice hole). */
export function renderCoach(): void {
  clearTimeout(popupTimer);
  const on = practising() && live().phase === "playing";
  $("coach").hidden = !on;
  if (!practising()) return;
  const step = practiceStep(modeName(), path().length - 1);
  if (!on || !step) {
    popup("Holed out!", "That's the whole game. Now try the real one.", "Play today's hole", WON_MS);
    return;
  }
  const type = `Type <b>${step.word.toUpperCase()}</b> and press Enter.`;
  $("coach-tip").innerHTML = type;
  popup(step.title, `${step.text}<br><br>${type}`, "Got it", POPUP_MS);
}

function start(): void {
  const p = ready() ? practicePuzzle(key, modeName()) : null;
  if (!p) return;
  closeModal($("help"));
  dispatch({ type: "practice", puzzle: p });
}

function finish(): void {
  if (ready()) dispatch({ type: "endPractice" });
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initPractice(): void {
  $("h-practice").addEventListener("click", start);
  $("practice-done").addEventListener("click", finish);
  $("pop-ok").addEventListener("click", () => {
    closeModal($("coachpop"));
    if (practising() && live().phase === "finished") finish();
  });
  $("coachpop").addEventListener("keydown", (e) => {
    // Enter dismisses a step's popup, so the whole round can be played from the keyboard
    if (e.key !== "Enter" || (e.target as Element).closest("button")) return;
    e.preventDefault();
    closeModal($("coachpop"));
  });
  // "Skip ›" is the banner's link; its address is the mode on screen, so no `hashchange` would follow
  $("arch-home").addEventListener("click", (e) => {
    if (!practising()) return;
    e.preventDefault();
    finish();
  });
}
