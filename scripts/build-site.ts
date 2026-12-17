// Assembles pages-dist/: the built game plus the static files Cloudflare Pages serves beside it (site/*).
// The game itself stays one self-contained file; the preview image and headers are separate by necessity.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

if (!existsSync("dist/index.html")) throw new Error("run `npm run build` first (build:site does)");
rmSync("pages-dist", { recursive: true, force: true });
mkdirSync("pages-dist");
cpSync("dist/index.html", "pages-dist/index.html");
cpSync("site", "pages-dist", { recursive: true });
cpSync("fonts/fredoka.woff2", "pages-dist/fredoka.woff2"); // for the share landing page
console.log("wrote pages-dist/");
