// A shared round as inline SVG for the landing page, with each stroke drawing itself in turn.
import { scoreName, type PuzzleRow, type SharedRound } from "../../../src/domain";
import { H, W, scene, type Shape } from "./scene";

const LEAD = 0.35;
/** Seconds each stroke takes to draw: a typical round plays out in about four seconds, and long ones speed up to fit. */
const pace = (strokes: number): number => Math.min(1, 4.125 / strokes);
/** How long the whole drawing takes, in seconds. */
export const drawTime = (strokes: number): number => LEAD + strokes * pace(strokes);

function element(s: Shape, sand: boolean, each: number): string {
  const sec = (n: number): number => Math.round(n * 100) / 100;
  const delay = (step: number): string =>
    `style="animation-delay:${sec(LEAD + step * each)}s;animation-duration:${sec(each)}s"`;
  // a stroke's badge pops as its arc reaches the top
  const popAt = (step: number): string => ` class="pop" style="animation-delay:${sec(LEAD + (step + 0.45) * each)}s"`;
  switch (s.kind) {
    case "rect":
    case "ellipse": {
      const paint =
        `fill="${s.fill}"` +
        (s.opacity ? ` opacity="${s.opacity}"` : "") +
        (s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.strokeWidth}"` : "");
      const pop = s.step === undefined ? "" : popAt(s.step);
      return s.kind === "rect"
        ? `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r}" ${paint}/>`
        : `<ellipse${pop} cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" ${paint}/>`;
    }
    case "polygon":
      return `<polygon points="${s.points.join(" ")}" fill="${s.fill}"/>`;
    case "ground":
      return (
        `<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#0a1f12"/><stop offset="1" stop-color="#1c4a2b"/></linearGradient>` +
        `<linearGradient id="hill" x2="0" y2="1"><stop offset=".3" stop-color="${sand ? "#dcc77f" : "#3f9157"}"/><stop offset="1" stop-color="${sand ? "#977f3b" : "#1a4a2c"}"/></linearGradient></defs>` +
        `<path d="M0 ${H} L${s.top.map((p) => p.join(" ")).join(" L")} L${W} ${H} Z" fill="url(#hill)" stroke="${s.line}" stroke-opacity=".55" stroke-width="5" stroke-linejoin="round"/>`
      );
    case "arc": {
      const d = `M${s.from.join(" ")} Q${s.control.join(" ")} ${s.to.join(" ")}`,
        id = `m${s.step}`;
      return (
        `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><path class="draw" ${delay(s.step ?? 0)} d="${d}" pathLength="1" fill="none" stroke="#fff" stroke-width="24"/></mask>` +
        `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="1 16" mask="url(#${id})"/>`
      );
    }
    case "text": {
      const pop = s.step === undefined ? "" : popAt(s.step);
      return (
        `<text${pop} x="${s.x}" y="${s.y}" font-size="${s.size}" text-anchor="${s.anchor}" fill="${s.fill}"` +
        (s.spacing ? ` letter-spacing="${s.spacing}"` : "") +
        (s.opacity ? ` opacity="${s.opacity}"` : "") +
        `>${s.text}</text>`
      );
    }
  }
}

export function roundSvg(round: SharedRound, row: PuzzleRow, goalStuck: number): string {
  const strokes = round.kinds.length,
    label = `${scoreName(strokes, row.par)}: ${row.start.toUpperCase()} to ${row.goal.toUpperCase()} in ${strokes}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Fredoka" font-weight="700" role="img" aria-label="${label}">` +
    `<rect width="${W}" height="${H}" fill="url(#bg)"/>` +
    scene(round, row, goalStuck)
      .map((s) => element(s, round.mode === "bunker", pace(strokes)))
      .join("") +
    `</svg>`
  );
}
