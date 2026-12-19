// "How did everyone do": one line on the scorecard saying how many of today's players the result beat.
// Shown only when the Worker has a real sample; otherwise the section stays hidden and nothing waits on it.
import { beatShare, type Crowd } from "../domain";
import { fetchCrowd } from "../state/crowd";
import { LIVE_DAY } from "../state/launch";
import { done, isBack9, modeName, path, puzzle, replaying } from "../state/store";
import { $, el } from "./dom";

let shown = "";

function draw(box: HTMLElement, crowd: Crowd, mine: number): void {
  const { beat, same } = beatShare(crowd, mine);
  box.replaceChildren(el("b", "", `Better than ${beat}% of players`), el("small", "", `${same}% got the same score`));
  box.hidden = false;
}

/** Fill the line for the finished live hole on screen. Quietly does nothing if the numbers are not there. */
export function refreshCrowd(): void {
  const box = $("crowd");
  if (!done() || !LIVE_DAY || replaying() || isBack9()) {
    box.hidden = true;
    return;
  }
  const mine = path().length - 1,
    id = `${modeName()}:${puzzle().number}:${mine}`;
  if (shown === id) return; // already drawn for this result
  box.hidden = true;
  void fetchCrowd(modeName(), puzzle().number).then((crowd) => {
    if (!crowd || !done() || `${modeName()}:${puzzle().number}:${path().length - 1}` !== id) return;
    shown = id;
    draw(box, crowd, mine);
  });
}
