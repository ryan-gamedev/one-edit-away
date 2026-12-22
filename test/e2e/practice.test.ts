// The tutorial's practice hole, driven in the built page: coached, saved nowhere, and today's game comes back.
import { test, expect, beforeAll, afterAll } from "vitest";
import { chromium, type Browser, type Page } from "playwright";
import { fileURLToPath } from "node:url";
import { serve, type Served } from "./serve";
import { route } from "./solve";

const ROOT = process.env.E2E_ROOT ?? fileURLToPath(new URL("../../dist/", import.meta.url));
let server: Served, browser: Browser;

beforeAll(async () => {
  server = await serve(ROOT);
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

const play = async (page: Page, word: string) => {
  await page.keyboard.type(word);
  await page.keyboard.press("Enter");
};
const rows = (page: Page) => page.locator("#chain li:not(.draft):not(.goal)").count();
const saved = (page: Page) =>
  page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([k]) => /^oea:(game|stats|history)/.test(k))
      .sort(),
  );

for (const [mode, moves] of [
  ["classic", ["cat", "car", "care"]],
  ["bunker", ["hat", "hot", "shot"]],
] as const) {
  test(`${mode}: the practice hole is coached, saves nothing, and returns to today's game`, async () => {
    const context = await browser.newContext({ viewport: { width: 420, height: 900 }, reducedMotion: "reduce" });
    await context.addInitScript(() => {
      localStorage.setItem("oea:seen-help", "1");
      localStorage.setItem("oea:seen-bunker", "1");
    });
    const page = await context.newPage(),
      errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${server.url}#${mode}`);
    await page.waitForSelector("#hud:not(.loading)");

    // one stroke of today's hole first (Classic only: a legal first Bunker stroke depends on the day's stuck tile)
    if (mode === "classic") {
      const [from, to] = [await page.locator("#h-tee").textContent(), await page.locator("#h-pin").textContent()];
      await play(page, route(from!, to!)![1]!);
    }
    const before = await saved(page),
      played = await rows(page),
      tee = await page.locator("#h-tee").textContent();

    await page.click("#help-btn");
    const practice = page.locator("#h-practice");
    for (let i = 0; i < 8 && !(await practice.isVisible()); i++) await page.click("#h-next");
    await practice.click();
    await page.waitForSelector("#coach:not([hidden])");
    expect(await page.locator("#ab-t").textContent()).toBe("Practice hole");
    for (const word of moves) {
      await page.waitForSelector("#coachpop[open]");
      expect(await page.locator("#pop-text").textContent()).toContain(`Type ${word.toUpperCase()}`);
      await page.click("#pop-ok");
      await page.waitForSelector("#coachpop", { state: "hidden" });
      const n = await rows(page);
      await play(page, "cot"); // a real word, but not the script's
      expect(await rows(page)).toBe(n);
      await page.keyboard.press("Escape");
      await play(page, word);
    }
    await page.waitForSelector("#practice-done");
    expect(await page.locator("#result[open]").count()).toBe(0);
    expect(await saved(page)).toEqual(before);

    await page.waitForSelector("#coachpop[open]");
    await page.click("#pop-ok");
    expect(await page.locator("#h-tee").textContent()).toBe(tee);
    expect(await page.locator("#coach").isHidden()).toBe(true);
    expect(await rows(page)).toBe(played);
    expect(errors).toEqual([]);
    await context.close();
  });
}
