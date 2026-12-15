import { S } from "../state/store";
import { openHelp } from "./help";
import { modalOpen } from "./modal";

export function introHelp() {
  // first ever visit: the ? tutorial opens by itself, once; nothing else is added to the board
  let seen = false;
  try {
    seen = !!localStorage.getItem("oea:seen-help");
    localStorage.setItem("oea:seen-help", "1");
  } catch {}
  if (!seen && !S.bunker)
    setTimeout(() => {
      if (!modalOpen() && !S.state.done) openHelp();
    }, 400); // a first visit straight into Bunker gets the Bunker intro instead
}
export function introBunker() {
  // first time in Bunker: show how the bunker tile works
  let seen = false;
  try {
    seen = !!localStorage.getItem("oea:seen-bunker");
    localStorage.setItem("oea:seen-bunker", "1");
  } catch {}
  if (!seen)
    setTimeout(() => {
      if (S.bunker) openHelp(1);
    }, 500);
}
