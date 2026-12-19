// Views follow the game. Handlers dispatch actions; this turns each action into the screen change it means.
// Mode switches are the exception: they are an animated sequence of their own (see mode-switch.ts) and mount the board themselves.
import { isLive } from "../domain";
import { subscribe } from "../state/game-store";
import { S, replaying } from "../state/store";
import { $ } from "./dom";
import { keepVisible } from "./scroll";
import { mount } from "./mount";
import { renderPanels } from "./panels";
import { fillResult } from "./result";
import { landStroke } from "./stroke";
import { EASE, anim } from "../feedback/fx";
import { takeGhosts } from "./motion";
import { goneRows, leave } from "./undo-motion";
import { path } from "../state/store";

/** Rebuild the board after Restart or Undo; the draft and flag rows glide to their new spots instead of jumping. */
function rebuildBoard(): void {
  const d0 = $("draft").getBoundingClientRect().top,
    g0 = $("chain").querySelector(".goal")?.getBoundingClientRect().top;
  const ghosts = takeGhosts(goneRows(path().length));
  const m = mount();
  leave(ghosts);
  anim(m.draft, [{ transform: `translateY(${d0 - m.draft.getBoundingClientRect().top}px)` }, { transform: "none" }], {
    duration: 300,
    easing: EASE.out,
  });
  const goal = $("chain").querySelector(".goal");
  if (goal && g0 != null)
    anim(goal, [{ transform: `translateY(${g0 - goal.getBoundingClientRect().top}px)` }, { transform: "none" }], {
      duration: 300,
      delay: 40,
      easing: EASE.out,
    });
  keepVisible(m.draft);
}

/** Start following the game. Call once, after the effects (so saving happens before the screen reacts). */
export function startViews(): void {
  subscribe((app, action, prev) => {
    if (S.switching || !isLive(app.game)) return;
    switch (action.type) {
      case "step":
        if (isLive(prev.game)) landStroke(prev.game, app.game);
        if (app.game.phase === "finished" && replaying()) fillResult(); // a replay records nothing, so no `stats` follows
        renderPanels(true);
        break;
      case "stats":
        fillResult();
        break;
      case "restart":
      case "undo":
        rebuildBoard();
        break;
      case "replay":
      case "endReplay":
        mount();
        break;
      default:
    }
  });
}
