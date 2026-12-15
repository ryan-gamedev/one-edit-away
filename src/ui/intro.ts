import { done, rules } from "../state/store";
import { openHelp } from "./help";
import { modalOpen } from "./modal";

/** First ever visit: the ? tutorial opens by itself, once; nothing else is added to the board. */
export function introHelp() {
  let seen = false;
  try {
    seen = !!localStorage.getItem("oea:seen-help");
    localStorage.setItem("oea:seen-help", "1");
  } catch {}
  // a mode with its own first-visit slide gets that instead
  if (!seen && rules().introSlide === null)
    setTimeout(() => {
      if (!modalOpen() && !done()) openHelp();
    }, 400);
}

/** First time in a mode that has its own intro (Bunker): show how its twist works. */
export function introMode() {
  const slide = rules().introSlide;
  if (slide === null) return;
  const id = rules().id,
    seenKey = "oea:seen-" + id;
  let seen = false;
  try {
    seen = !!localStorage.getItem(seenKey);
    localStorage.setItem(seenKey, "1");
  } catch {}
  if (!seen)
    setTimeout(() => {
      if (rules().id === id) openHelp(slide);
    }, 500);
}
