// Records the animation proposals in the running game (vite dev server) as GIFs: npx tsx scripts/record-proposals.ts [clip…]
// Needs `npx vite --port 5199` running. Output: docs/animations/<fix>-<variant>.gif (slowed down so the motion can be judged).
import { chromium, type Page } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { route } from "../test/e2e/solve";

const URL = "http://localhost:5199/#classic";
const OUT = "docs/animations";
const TMP = join(process.env.TEMP ?? ".", "wg-rec");
const W = 400,
  H = 760;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Fix = "undo" | "tray" | "hard" | "error";
interface Clip {
  name: string;
  fix: Fix;
  v: "a" | "b" | "c";
  rate: number; // playback rate of animations (0.3 = slow-mo)
  run: (p: Page, mark: () => void) => Promise<void>;
}

// A visible tap, since the video has no cursor.
const TAP = `addEventListener('pointerdown',e=>{const d=document.createElement('div');d.style.cssText='position:fixed;left:'+(e.clientX-18)+'px;top:'+(e.clientY-18)+'px;width:36px;height:36px;border-radius:50%;background:#2563eb55;border:2px solid #2563eb;pointer-events:none;z-index:99;transition:transform .5s,opacity .5s';document.body.append(d);requestAnimationFrame(()=>{d.style.transform='scale(1.8)';d.style.opacity='0'});setTimeout(()=>d.remove(),600)},true)`;

async function slow(p: Page, rate: number) {
  const s = await p.context().newCDPSession(p);
  await s.send("Animation.enable");
  await s.send("Animation.setPlaybackRate", { playbackRate: rate });
}
async function words(p: Page) {
  const tee = (await p.locator("#h-tee").textContent())!,
    goal = (await p.locator("#h-pin").textContent())!;
  return route(tee.replace(/\s/g, ""), goal.replace(/\s/g, ""))!.slice(1);
}
const strokes = (p: Page) => p.locator("#h-strokes").textContent();
async function play(p: Page, w: string) {
  const n = Number((await strokes(p)) || 0);
  await p.keyboard.type(w);
  await p.keyboard.press("Enter");
  await p.waitForFunction((n) => document.querySelector("#h-strokes")?.textContent === String(n + 1), n);
  await wait(900); // let the stroke animation finish at real speed
}
const tap = async (p: Page, sel: string) => {
  await p.locator(sel).click();
};

const setup = async (p: Page, n = 2) => {
  const w = await words(p);
  for (let i = 0; i < n; i++) await play(p, w[i]!);
  await wait(600);
};
// Make the puzzle source fail (once) so the error view can be shown; the second try succeeds.
const breakSource = (p: Page) =>
  p.evaluate(async () => {
    const { localSource } = await import("/src/puzzles/local-source.ts");
    const real = localSource.getPuzzleRow;
    let fails = 1;
    localSource.peekRow = () => null;
    localSource.getPuzzleRow = (d, m, h) =>
      fails-- > 0
        ? new Promise((_, no) => setTimeout(() => no(new Error("Check your connection and try again.")), 1100))
        : new Promise((ok) => setTimeout(() => ok(real(d, m, h)), 900)).then((r) => r);
  });
const clips: Clip[] = [];
for (const v of ["a", "b", "c"] as const) {
  clips.push({
    name: `undo-${v}`,
    fix: "undo",
    v,
    rate: 0.35,
    run: async (p, mark) => {
      await setup(p, 3);
      mark();
      await tap(p, "#t-undo");
      await wait(500);
      await tap(p, "#t-undo");
      await wait(2200);
    },
  });
  clips.push({
    name: `restart-${v}`,
    fix: "undo",
    v,
    rate: 0.35,
    run: async (p, mark) => {
      await setup(p, 3);
      mark();
      await tap(p, "#t-restart");
      await wait(500);
      await tap(p, "#t-restart");
      await wait(2600);
    },
  });
  clips.push({
    name: `tray-${v}`,
    fix: "tray",
    v,
    rate: v === "c" ? 1 : 0.35,
    run: async (p, mark) => {
      await setup(p);
      mark();
      await tap(p, "#t-restart");
      await wait(v === "c" ? 4200 : 1800);
    },
  });
  clips.push({
    name: `hard-toggle-${v}`,
    fix: "hard",
    v,
    rate: 0.35,
    run: async (p, mark) => {
      await setup(p);
      await tap(p, "#settings-btn");
      await wait(700);
      mark();
      await tap(p, "#sw-hard");
      await wait(2600);
      await tap(p, "#sw-hard");
      await wait(2600);
    },
  });
  clips.push({
    name: `hard-reveal-${v}`,
    fix: "hard",
    v,
    rate: 0.35,
    run: async (p, mark) => {
      await tap(p, "#settings-btn");
      await wait(500);
      await tap(p, "#sw-hard");
      await wait(800);
      await p.keyboard.press("Escape");
      await wait(600);
      const w = await words(p);
      for (const x of w.slice(0, -1)) await play(p, x);
      mark();
      await p.keyboard.type(w.at(-1)!);
      await p.keyboard.press("Enter");
      await wait(3200);
    },
  });
  clips.push({
    name: `error-${v}`,
    fix: "error",
    v,
    rate: 0.35,
    run: async (p, mark) => {
      await breakSource(p);
      mark();
      await tap(p, "#m-bunker");
      await p.waitForSelector(".load-error");
      await wait(2400);
      await tap(p, ".retry");
      await wait(3600);
    },
  });
}

async function record(c: Clip) {
  const dir = join(TMP, c.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([v]) => {
      localStorage.setItem("oea:seen-help", "1");
      localStorage.setItem("oea:seen-bunker", "1");
      localStorage.setItem("oea:anim", JSON.stringify(v));
    },
    [{ [c.fix]: c.v }],
  );
  await ctx.addInitScript(TAP);
  await ctx.addInitScript(
    `addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='dialog#settings{position:fixed;top:135px;bottom:auto;margin:0 auto}dialog#settings::backdrop{background:transparent}';document.head.append(s)})`,
  );
  const page = await ctx.newPage();
  await page.goto(URL + "&reset");
  await page.waitForSelector("#hud:not(.loading)");
  await wait(1200);
  await slow(page, c.rate);
  // Screencast frames (jpeg + wall-clock stamp); the GIF is assembled from them by scripts/frames-to-gif.py
  const cdp = await ctx.newCDPSession(page);
  const frames: { t: number; data: string }[] = [];
  let on = false;
  cdp.on("Page.screencastFrame", (f) => {
    if (on) frames.push({ t: f.metadata.timestamp ?? 0, data: f.data });
    void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await c.run(page, () => (on = true));
  await wait(300);
  await cdp.send("Page.stopScreencast");
  await ctx.close();
  frames.forEach((f, i) =>
    writeFileSync(join(dir, `${String(i).padStart(4, "0")}_${f.t.toFixed(4)}.jpg`), Buffer.from(f.data, "base64")),
  );
  const out = join(OUT, `${c.name}.gif`);
  execFileSync("python", ["scripts/frames-to-gif.py", dir, out], { stdio: "inherit" });
  console.log("wrote", out, frames.length, "frames");
}

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const c of clips) if (!only.length || only.some((o) => c.name.startsWith(o))) await record(c);
await browser.close();
