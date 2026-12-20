// "How did everyone do": one line on the scorecard saying how many of today's players the result beat.
// Shown only when the Worker has a real sample; otherwise the section stays hidden and nothing waits on it.
import { beatShare, type Crowd } from "../domain";
import { crowdEnabled, fetchCrowd } from "../state/crowd";
import { LIVE_DAY } from "../state/launch";
import { done, isBack9, modeName, path, puzzle, replaying } from "../state/store";
import { $, el } from "./dom";
import { arrive, crowdIn, crowdWait } from "./result-motion";

let shown = "";

function draw(box: HTMLElement, crowd: Crowd, mine: number): void {
  const { beat, same } = beatShare(crowd, mine),
    line = el("b", "", "Better than ");
  line.append(el("span", "n", beat), "% of players");
  box.replaceChildren(line, el("small", "", `${same}% got the same score`));
  box.classList.remove("pending");
  box.hidden = false;
}

const hide = (box: HTMLElement) => {
  box.classList.remove("pending");
  box.hidden = true;
};

/** Fill the line for the finished live hole on screen. Quietly does nothing if the numbers are not there. */
export function refreshCrowd(): void {
  const box = $("crowd");
  if (!done() || !LIVE_DAY || replaying() || isBack9()) return hide(box);
  const mine = path().length - 1,
    id = `${modeName()}:${puzzle().number}:${mine}`;
  if (shown === id) return; // already drawn for this result
  hide(box);
  if (crowdEnabled(modeName(), puzzle().number)) crowdWait(box); // the answer is on its way: keep its place
  void fetchCrowd(modeName(), puzzle().number).then((crowd) => {
    if (!done() || `${modeName()}:${puzzle().number}:${path().length - 1}` !== id) return;
    if (!crowd) return hide(box);
    shown = id;
    arrive(
      () => draw(box, crowd, mine),
      () => crowdIn(box),
    );
  });
}
