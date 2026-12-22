// The page a share link opens: link-preview tags for chat apps, and for people the round drawing itself and a way to play.
import { dayOfPuzzle, scoreName, type PuzzleRow, type SharedRound } from "../../../src/domain";
import { PREVIEW_H, PREVIEW_W } from "./preview-size";
import { tierColor } from "./scene";
import { roundSvg } from "./svg";

/** Seconds before the game opens: about ten for a typical round. The drawing finishes well before this and stays up. */
export const openAfter = (strokes: number): number => 1.75 + strokes * Math.min(2, 8.25 / strokes);

/** Where "Play this hole" goes. The game ignores a date that isn't in the past, so today's link opens today's round. */
export const playPath = (round: SharedRound): string =>
  round.mode === "back9" ? `/#back9&hole=${round.number}` : `/#${round.mode}&date=${dayOfPuzzle(round.number)}`;

export function sharePage(
  round: SharedRound,
  row: PuzzleRow,
  goalStuck: number,
  at: { origin: string; code: string },
): string {
  const { origin, code } = at;
  const strokes = round.kinds.length,
    noun = round.mode === "back9" ? "Back 9" : round.mode === "bunker" ? "Bunker" : "Hole",
    title = `Word Golf ${noun} #${round.number}: ${row.start.toUpperCase()} → ${row.goal.toUpperCase()}`,
    description = `${scoreName(strokes, row.par)} in ${strokes} (par ${row.par}). Can you beat it?`,
    url = `${origin}/s/${code}`,
    wait = Math.round(openAfter(strokes) * 1000);
  const tags: [string, string, string][] = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "Word Golf"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "og:image", url + ".png"],
    ["property", "og:image:width", String(PREVIEW_W)],
    ["property", "og:image:height", String(PREVIEW_H)],
    ["property", "og:image:alt", `${title}. ${description}`],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", url + ".png"],
    ["name", "description", description],
    ["name", "robots", "noindex"],
  ];
  // Every interpolated value comes from a validated code, the puzzle tables or our own origin.
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
${tags.map(([k, n, v]) => `<meta ${k}="${n}" content="${v}">`).join("\n")}
<style>
@font-face{font-family:Fredoka;src:url(/fredoka.woff2) format("woff2");font-weight:300 700}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding:20px;
 font-family:Fredoka,ui-rounded,system-ui,sans-serif;color:#f4efe0;background:#0a1f12;text-align:center}
svg{display:block;width:100%;max-width:760px;height:auto;border-radius:16px}
h1{margin:0;font-size:clamp(26px,6vw,38px);line-height:1.15}
p{margin:8px 0 0;font-size:18px;opacity:.75}
a{display:block;position:relative;overflow:hidden;width:100%;max-width:340px;padding:16px;border-radius:999px;background:#e6bf3c;color:#1f2a1f;font-size:22px;font-weight:700;
 text-decoration:none;box-shadow:0 5px 0 #a07d12}
a::after{content:"";position:absolute;inset:0;background:#0000001a;transform-origin:left;transform:scaleX(0)}
a.go::after{animation:fill ${wait}ms linear forwards}
@keyframes fill{to{transform:scaleX(1)}}
a:active{transform:translateY(3px);box-shadow:0 2px 0 #a07d12}
a:focus-visible{outline:3px solid #f4efe0;outline-offset:3px}
h1 b{color:${tierColor(strokes, row.par)}}
.draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw .42s ease-in-out forwards}
.pop{opacity:0;animation:pop .25s ease-out forwards}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes pop{to{opacity:1}}
@media (prefers-reduced-motion:reduce){.draw,.pop{animation:none;stroke-dashoffset:0;opacity:1}}
</style>
${roundSvg(round, row, goalStuck)}
<div><h1>Can you beat <b>${strokes} stroke${strokes > 1 ? "s" : ""}</b>?</h1>
<p>Get from ${row.start.toUpperCase()} to ${row.goal.toUpperCase()}, changing one letter at a time.</p></div>
<a href="${playPath(round)}">Play this ${noun.toLowerCase()}</a>
<script>
// Open the game once the round has played out, counting only while the page is on screen. A script rather than a meta
// refresh, so link-preview bots stay here and read the tags; replace(), so Back doesn't land here and bounce forward again.
let timer;
const link = document.querySelector("a");
const arm = () => {
  clearTimeout(timer);
  link.classList.remove("go");
  if (document.hidden) return;
  void link.offsetWidth;
  link.classList.add("go");
  timer = setTimeout(() => location.replace(link.href), ${wait});
};
link.addEventListener("click", (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  location.replace(link.href);
});
document.addEventListener("visibilitychange", arm);
arm();
</script>
</html>`;
}
