// Bundles the site into one self-contained dist/index.html (for hosting as a single file).
// Usage: node scripts/bundle.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const r = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = s => s.replace(/^import .*?;\s*$/gms, "").replace(/^export (const|function|class|async function) /gm, "$1 ");
const js = [r("data/words.js"), r("data/puzzles.js"), r("data/bunkers.js"), r("src/game.js"), r("src/fx.js"), r("src/sounds.js"), r("src/haptics.js"), r("src/cues.js"), r("src/card.js"), r("src/main.js")].map(strip).join("\n");
// The modules are concatenated into one scope: a top-level name declared twice is a SyntaxError that blanks the page.
const seen = new Map();
for (const m of js.matchAll(/^(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
const dupes = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
if (dupes.length) { console.error("bundle: top-level names declared more than once:", dupes.join(", ")); process.exit(1); }
const font = readFileSync(new URL("../fonts/fredoka.woff2", import.meta.url)).toString("base64");
const css = r("style.css").replace("url(fonts/fredoka.woff2)", () => `url(data:font/woff2;base64,${font})`);
let html = r("index.html")
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script type="module">\n${js}\n</script>`)
  .replace("</title>", `</title>\n<meta name="claude:search" content="A daily word game themed as a golf scorecard. You turn a start word into a goal word one edit at a time: swap, add or remove one letter, with every step a real word. Cream graph-paper play area with chunky letter tiles, colour-coded edit labels and an on-screen keyboard on phones. A second Bunker mode locks one sand-coloured tile in place that you must build around. Also known as a word ladder or doublets puzzle, in the style of Wordle.">`);
mkdirSync(new URL("../dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("../dist/index.html", import.meta.url), html);
console.log("dist/index.html", (html.length / 1024).toFixed(0) + " KB");
