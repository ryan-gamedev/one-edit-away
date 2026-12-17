// Draws site/og.png, the 1200×630 link-preview image, with the game's own font and colours. Run: npm run build:og
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const font = readFileSync("fonts/fredoka.woff2").toString("base64");
const tile = (c: string, kind = ""): string => `<i class="t ${kind}">${c}</i>`;
const word = (w: string, kind = ""): string => `<span class="w">${[...w].map((c) => tile(c, kind)).join("")}</span>`;

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:F;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 700}
*{box-sizing:border-box}
body{margin:0;width:1200px;height:630px;font-family:F,system-ui,sans-serif;color:#1f4a2c;background:
 linear-gradient(#1f4a2c14 1px,transparent 1px) 0 0/30px 30px,linear-gradient(90deg,#1f4a2c14 1px,transparent 1px) 0 0/30px 30px,#fbf7e8;
 display:flex;flex-direction:column;justify-content:center;align-items:center;gap:34px;border:14px solid #1f4a2c}
h1{margin:0;font-size:150px;line-height:1;letter-spacing:-2px}
p{margin:0;font-size:44px;font-weight:500;color:#5f5f4c}
.row{display:flex;align-items:center;gap:36px;margin-top:6px}
.w{display:flex;gap:10px}
.t{width:84px;height:92px;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:54px;background:#fffdf3;
 border:4px solid #1f4a2c;border-radius:16px;box-shadow:6px 6px 0 #d9c27a}
.t.pin{background:#1f4a2c;color:#f4efe0;box-shadow:6px 6px 0 #c9a227}
.arrow{font-size:64px;color:#c9a227;font-weight:700}
</style><h1>Word Golf</h1><p>One edit per stroke. Beat par.</p>
<div class="row">${word("FARMS")}<span class="arrow">→</span>${word("LORD", "pin")}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "site/og.png" });
await browser.close();
console.log("wrote site/og.png");
