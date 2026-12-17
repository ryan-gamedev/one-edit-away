import { readdirSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { socialTags } from "./scripts/social-tags";

const SEARCH_BLURB =
  "A daily word game themed as a golf scorecard. You turn a start word into a goal word one edit at a time: swap, add or remove one letter, " +
  "with every step a real word. Cream graph-paper play area with chunky letter tiles, colour-coded edit labels and an on-screen keyboard on phones. " +
  "A second Bunker mode locks one sand-coloured tile in place that you must build around. Also known as a word ladder or doublets puzzle, in the style of Wordle.";

/** The jobs the old scripts/bundle.mjs did beyond bundling: the search meta tag, and a guarantee the page stays self-contained. */
function wordGolf(): Plugin {
  return {
    name: "word-golf",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const meta = `<meta name="claude:search" content="${SEARCH_BLURB}">`;
        const social = socialTags(process.env.SITE_URL); // link previews, only when the build knows its domain
        const tagged = html.includes("claude:search") ? html : html.replace("</title>", `</title>\n${meta}`);
        return social ? tagged.replace("</head>", `${social}\n</head>`) : tagged;
      },
    },
    apply: "build",
    closeBundle() {
      // The hosted viewer serves one file: a second file, or any external request in the output, would silently break there.
      const external =
        /(?:src|href)=["']https?:|url\(\s*["']?https?:|@import|<link[^>]+rel=["']?(?:modulepreload|preload)/i;
      const files = readdirSync("dist");
      if (files.join() !== "index.html")
        throw new Error(`word-golf: expected only dist/index.html, found ${files.join(", ")}`);
      if (external.test(readFileSync("dist/index.html", "utf8")))
        throw new Error("word-golf: dist/index.html references an external or separate file");
    },
  };
}

export default defineConfig({
  plugins: [viteSingleFile(), wordGolf()],
  build: { target: "es2022", outDir: "dist", emptyOutDir: true, cssCodeSplit: false },
});
