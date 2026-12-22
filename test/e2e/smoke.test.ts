// Browser smoke test: drives the real page the way a player does. E2E_ROOT selects the page (default: the built page in dist/).
import { test, expect, beforeAll, afterAll, afterEach } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { fileURLToPath } from "node:url";
import { serve, type Served } from "./serve";
import { route, back9Hole } from "./solve";
import { must } from "../helpers";
import {
  DAY,
  savedClassicMid,
  savedClassicMulligan,
  savedStaleDay,
  savedCorrupt,
  statsOld,
  history,
} from "../fixtures/storage";

const ROOT = process.env.E2E_ROOT ?? fileURLToPath(new URL("../../dist/", import.meta.url));
let server: Served, browser: Browser, context: BrowserContext, page: PageWithErrors;

/** A page that collects its own console errors. */
type PageWithErrors = Page & { errors: string[] };

beforeAll(async () => {
  server = await serve(ROOT);
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

/** A fresh browser context on a fixed day (2026-12-16 noon, UTC), with the first-visit tutorials already seen. */
interface OpenOptions {
  /** The clock's day (default: the fixed test day). */
  day?: string;
  /** Wait for the board (default) or let the caller wait for something else. */
  board?: boolean;
  /** A script run in the page before anything else. */
  init?: string;
}
async function open(path = "", storage: Record<string, unknown> = {}, opts: OpenOptions = {}) {
  context = await browser.newContext({
    timezoneId: "UTC",
    locale: "en-US",
    viewport: { width: 420, height: 900 },
    reducedMotion: "reduce",
  });
  await context.addInitScript(
    ([store]: Record<string, unknown>[]) => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("oea:seen-help", "1");
        localStorage.setItem("oea:seen-bunker", "1");
        for (const [k, v] of Object.entries(store))
          localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      }
    },
    [storage],
  );
  const errors: string[] = [];
  if (opts.init) await context.addInitScript(opts.init);
  page = Object.assign(await context.newPage(), { errors });
  page.on("pageerror", (e: Error) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.clock.setFixedTime(new Date(`${opts.day ?? DAY}T12:00:00Z`));
  await page.goto(server.url + path);
  if (opts.board !== false) await page.waitForSelector("#hud:not(.loading)");
  return page;
}
afterEach(async () => {
  await context?.close();
});

const strokes = () => page.locator("#h-strokes").textContent();
const rows = () => page.locator("#chain li:not(.draft):not(.goal)").count();
async function play(word: string) {
  await page.keyboard.type(word);
  await page.keyboard.press("Enter");
}
async function playRoute(words: string[]) {
  for (const [i, w] of words.entries()) {
    await play(w);
    await expect.poll(strokes).toBe(String(i + 1));
  }
}

test("loads today's Classic puzzle and plays a move, undo and restart", async () => {
  await open("#reset");
  expect(await page.locator("#h-tee").textContent()).toBe("block");
  expect(await page.locator("#h-pin").textContent()).toBe("yarn");
  expect(await page.locator("#h-par").textContent()).toBe("6");
  expect(await page.locator("#hole").textContent()).toBe("5");

  await play("lock");
  await expect.poll(strokes).toBe("1");
  expect(await rows()).toBe(2);
  await play("clock");
  await expect.poll(strokes).toBe("2");

  await page.locator("#t-undo").click(); // first tap arms, second does it
  expect(await page.locator("#t-undo").textContent()).toContain("ends clean card"); // the armed button says what it costs
  expect(await page.locator("#t-chip").getAttribute("class")).toContain("dim");
  await page.locator("#t-undo").click();
  await expect.poll(strokes).toBe("1");
  expect(await page.locator("#t-chip").textContent()).toContain("Mulligan");

  await page.locator("#t-restart").click();
  await page.locator("#t-restart").click();
  await expect.poll(strokes).toBe("0");
  expect(await rows()).toBe(1);
  expect(page.errors).toEqual([]);
});

test("rejects a move that is not one edit away, with a message", async () => {
  await open("#reset");
  await play("bone");
  await expect.poll(() => page.locator("#prompt").textContent()).toContain("one edit");
  expect(await strokes()).toBe("0");
});

test("every dialog has a corner ✕ that closes it", async () => {
  await open("#reset");
  expect(await page.locator("dialog .xbtn").count()).toBe(6);
  for (const [btn, dialog] of [
    ["#help-btn", "#help"],
    ["#settings-btn", "#settings"],
    ["#hist-btn", "#history"],
  ] as const) {
    await page.locator(btn).click();
    await expect.poll(() => page.locator(dialog).evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
    await page.locator(`${dialog} .xbtn`).click();
    await expect.poll(() => page.locator(dialog).evaluate((d) => (d as HTMLDialogElement).open)).toBe(false);
  }
  expect(page.errors).toEqual([]);
});

test("switches to Bunker without reloading, and back", async () => {
  await open("#reset");
  await page.locator("#m-bunker").click();
  await expect.poll(() => page.evaluate(() => document.body.classList.contains("bunker"))).toBe(true);
  expect(await page.evaluate(() => location.hash)).toBe("#bunker");
  expect(await page.locator("#h-tee").textContent()).not.toBe("block");
  await page.locator("#m-classic").click();
  await expect.poll(() => page.locator("#h-tee").textContent()).toBe("block");
  expect(page.errors).toEqual([]);
});

test("an archive link opens that past day as an unsaved round", async () => {
  await open("#classic&date=2026-12-13");
  expect(await page.locator("#h-tee").textContent()).toBe("forum");
  expect(await page.locator("#arch-banner").isVisible()).toBe(true);
  expect(await page.locator("#ab-t").textContent()).toBe("Archive round");
  expect(await page.locator("#hole").textContent()).toBe("2");
});

test("a date that is today or later is ignored: the link just opens today", async () => {
  await open("#classic&date=2026-12-20");
  expect(await page.locator("#h-tee").textContent()).toBe("block");
  expect(await page.locator("#arch-banner").isVisible()).toBe(false);
});

test("finishing the hole opens the scorecard and the share card renders", async () => {
  await open("#reset");
  await playRoute(must(route("block", "yarn")).slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.locator("#result-title").textContent()).toMatch(/BIRDIE|PAR|BOGEY|ROUGH|EAGLE/i);
  expect(await page.locator("#share-text").textContent()).toContain("BLOCK");
  await page.locator("#score-help").click(); // the ? explains par, birdie and bogey, and returns to the scorecard
  await expect.poll(() => page.locator("#scoring").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  await page.locator("#scoring .xbtn").click();
  await expect.poll(() => page.locator("#scoring").evaluate((d) => (d as HTMLDialogElement).open)).toBe(false);
  expect(await page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  await page.locator("#share").click();
  await expect
    .poll(() => page.locator("#cardview").evaluate((d) => (d as HTMLDialogElement).open), { timeout: 20_000 })
    .toBe(true);
  expect(await page.locator("#card-img").evaluate((i) => (i as HTMLImageElement).src.startsWith("blob:"))).toBe(true);
  expect(page.errors).toEqual([]);
});

test("a finished game is saved: stats, history and the scorecard survive a reload", async () => {
  await open("");
  await playRoute(must(route("block", "yarn")).slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem("oea:stats") ?? "null"));
  expect(stats).toMatchObject({ played: 1, streak: 1, lastDay: DAY });
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem("oea:history") ?? "null"));
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ d: DAY, m: "c", n: 5, p: 6 });
  await page.reload();
  await page.waitForSelector("#hud:not(.loading)");
  expect(await page.locator("#resbar").isVisible()).toBe(true); // "Show scorecard" bar instead of the keyboard
  expect(await page.locator("#rstrip").isVisible()).toBe(true); // the stats and countdown sit on the board above it
  expect(await page.locator("#rstrip [data-s=played]").textContent()).toBe("1");
  expect(await page.locator("#draft").count()).toBe(0);
});

test("restores an in-progress game from saved data", async () => {
  await open("", { "oea:game:classic": savedClassicMid });
  expect(await strokes()).toBe("2");
  expect(await rows()).toBe(3);
  expect(await page.locator("#t-chip").textContent()).toContain("Clean");
});

test("restores the mulligan count, and tolerates a missing locks array", async () => {
  await open("", { "oea:game:classic": savedClassicMulligan });
  expect(await strokes()).toBe("1");
  expect(await page.locator("#t-chip").textContent()).toContain("Mulligan");
});

test("ignores a save from another day, and a corrupt save", async () => {
  await open("", { "oea:game:classic": savedStaleDay });
  expect(await strokes()).toBe("0");
  await context.close();
  await open("", { "oea:game:classic": savedCorrupt });
  expect(await strokes()).toBe("0");
  expect(page.errors).toEqual([]);
});

test("#reset never restores a save and clears what was stored", async () => {
  await open("#reset", { "oea:game:classic": savedClassicMid });
  expect(await strokes()).toBe("0");
  expect(await page.evaluate(() => localStorage.getItem("oea:game:classic"))).toBeNull();
});

test("calendar dialog reads old stats (no birdies/perfect keys) and the log", async () => {
  await open("", { "oea:stats": statsOld, "oea:history": history });
  await page.locator("#hist-btn").click();
  await expect.poll(() => page.locator("#history").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  const text = await page.locator("#hist-body").textContent();
  expect(text).toContain("Classic");
  expect(text).toContain("played");
  await page.locator('.calday[aria-label^="Dec 15"]').click(); // the log's one day with a mulligan is on the calendar
  expect(await page.locator(".daystrip").textContent()).toContain("Birdie 4");
  expect(page.errors).toEqual([]);
});

test("theme switch persists, and the saved theme is applied before first paint", async () => {
  await open("", { "oea:theme": "dark" });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  await page.locator("#settings-btn").click();
  await page.locator("#sw-dark").click();
  expect(await page.evaluate(() => localStorage.getItem("oea:theme"))).toBe("light");
});

test("a puzzle that cannot be loaded shows an error with a retry, not a skeleton forever", async () => {
  // 2035 is beyond the prebuilt tables, so the puzzle is computed after a paint; the seeded RNG is broken here so the search throws
  await open(
    "#reset",
    {},
    { day: "2035-01-10", board: false, init: "Math.imul = () => { throw new Error('search blew up') };" },
  );
  await page.waitForSelector(".load-error");
  expect(await page.locator(".load-error").textContent()).toContain("Couldn't load this puzzle");
  expect(await page.locator(".load-error .retry").count()).toBe(1);
  expect(await page.locator("#h-tee").textContent()).not.toBe("");
});

test("Back 9 stays hidden from the main screen and works end-to-end via #back9", async () => {
  await open("#reset");
  expect(await page.locator(".modes a").count()).toBe(2);
  expect(await page.locator("#hazards").isVisible()).toBe(false);
  await context.close();

  const h1 = back9Hole(1);
  await open("#back9", { "oea:seen-back9": "1" });
  expect(await page.evaluate(() => document.body.classList.contains("back9"))).toBe(true);
  expect(await page.locator("#hole").textContent()).toBe("1/18");
  expect(await page.locator("#date").textContent()).toBe("Back 9");
  expect(await page.locator("#hazards").isVisible()).toBe(true);

  // Tap first hazard pill to show briefing
  await page.locator("#hz-pills .hz").first().click();
  expect(await page.locator("#hz-brief").isVisible()).toBe(true);

  // Water hazard key rejects without typing into draft
  const water = h1.hazards.find((h) => h.kind === "water");
  if (water && water.kind === "water") {
    await page.keyboard.press(water.letters[0]!);
    await expect.poll(() => page.locator("#prompt").textContent()).toContain("water");
    expect(await page.locator("#draft .t").count()).toBe(0);
  }

  // Solve Hole #1 and verify scorecard + persistence across reload
  await playRoute(h1.path.slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.locator("#r-meta").textContent()).toContain("Back 9 · Hole #1 of 18");
  expect(await page.locator("#othermode").textContent()).toBe("Next hole (#2)");

  // Advance to Hole #2
  await page.locator("#othermode").click();
  await expect.poll(() => page.locator("#hole").textContent()).toBe("2/18");

  // Open 18-hole picker and jump to Hole #5
  await page.locator("#hz-holes").click();
  await expect.poll(() => page.locator(".holes-dlg").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.locator(".holes-dlg .hole-card").count()).toBe(18);
  await page.locator(".holes-dlg .hole-card").nth(4).click();
  await expect.poll(() => page.locator("#hole").textContent()).toBe("5/18");

  // Reloading keeps Back 9 Hole #5 and returns cleanly to Classic when clicking tab
  await page.reload();
  await page.waitForSelector("#hud:not(.loading)");
  expect(await page.locator("#hole").textContent()).toBe("5/18");
  await page.locator("#m-classic").click();
  await expect.poll(() => page.evaluate(() => document.body.classList.contains("classic"))).toBe(true);
  expect(await page.locator("#hazards").isVisible()).toBe(false);
  expect(page.errors).toEqual([]);
});

test("the calendar shows the streak and days coloured like the scorecard; a day opens a strip with Play buttons", async () => {
  const log = [
    { d: "2026-12-12", m: "c", n: 1, s: 5, p: 6 },
    { d: "2026-12-13", m: "c", n: 2, s: 6, p: 6 },
    { d: "2026-12-15", m: "c", n: 4, s: 8, p: 6 },
  ];
  await open("", { "oea:history": log });
  await page.locator("#hist-btn").click();
  await expect.poll(() => page.locator("#history").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.locator("#hist-t").textContent()).toBe("Calendar");
  expect(await page.locator(".calmonth").textContent()).toBe("December 2026");
  for (const tier of ["birdie", "par", "double"])
    expect(await page.locator(`.calday .mk[data-tier=${tier}]`).count()).toBe(1);
  expect(await page.locator(".calday .miss").count()).toBe(1); // only Dec 14 sits between the first play and today with nothing played
  expect(await page.locator('.calday[aria-label="Dec 14: not played"]').count()).toBe(1);
  await page.locator('.calday[aria-label^="Dec 12"]').click();
  expect(await page.locator(".daystrip").textContent()).toContain("Birdie 5");
  expect(await page.locator(".daystrip .dbtn").first().getAttribute("href")).toBe("#classic&date=2026-12-12");
  await page.locator('.calday[aria-label^="Dec 14"]').click();
  expect(await page.locator(".daystrip").textContent()).toContain("Play");
  expect(await page.locator(".daystrip .dbtn").nth(1).getAttribute("href")).toBe("#bunker&date=2026-12-14");
  expect(await page.locator(".calday.future").first().isDisabled()).toBe(true); // future days cannot be opened
  expect(await page.locator(".calnav").count()).toBe(0); // one month so far: nothing to page through
  expect(await page.locator(".calday.clean").count()).toBeGreaterThan(0);
  expect(await page.locator(".cleanrow").textContent()).toContain("clean streak");
  expect(page.errors).toEqual([]);
});

test("the calendar title's streak counts days played in any mode", async () => {
  const log = [
    { d: "2026-12-14", m: "c", n: 3, s: 6, p: 6 },
    { d: "2026-12-14", m: "b", n: 3, s: 6, p: 6 },
    { d: "2026-12-15", m: "b", n: 4, s: 6, p: 6 },
    { d: "2026-12-16", m: "c", n: 5, s: 6, p: 6 },
  ];
  await open("", { "oea:history": log });
  await page.locator("#hist-btn").click();
  expect(await page.locator("#hist-t").textContent()).toBe("Calendar");
  expect(await page.locator(".cleanrow").textContent()).toContain("3day streak");
});

test("calendar days are keyboard reachable: today is focused and marked, arrows move and pick", async () => {
  await open("", { "oea:history": history });
  await page.locator("#hist-btn").focus();
  await page.keyboard.press("Enter"); // keyboard users land on the picked day (a mouse click leaves focus alone)
  const today = page.locator(".calday.today");
  expect(await today.getAttribute("aria-current")).toBe("date");
  expect(await today.getAttribute("aria-label")).toContain("today");
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("aria-current"))).toBe("date");
  expect(await page.locator('.calday[tabindex="0"]').count()).toBe(1); // one tab stop in the grid
  await page.keyboard.press("ArrowLeft");
  expect(await page.locator('.calday[aria-pressed="true"]').getAttribute("aria-label")).toContain("Dec 15");
  await page.keyboard.press("ArrowUp"); // a week back is Dec 8, before launch: wraps within the enabled days
  expect(await page.locator('.calday[aria-pressed="true"]').count()).toBe(1);
  await page.keyboard.press("Home");
  expect(await page.locator('.calday[aria-pressed="true"]').getAttribute("aria-label")).toContain("Dec 13"); // Sunday of that week
  await page.keyboard.press("End");
  expect(await page.locator('.calday[aria-pressed="true"]').getAttribute("aria-label")).toContain("Dec 16");
});

test("month arrows appear once there is more than one month, and the next one stops at this month", async () => {
  await open("", { "oea:history": history }, { day: "2027-01-10" });
  await page.locator("#hist-btn").click();
  expect(await page.locator(".calnav").count()).toBe(2);
  expect(await page.locator(".calnav").nth(1).isDisabled()).toBe(true);
  await page.locator(".calnav").nth(0).click();
  expect(await page.locator(".calmonth").textContent()).toBe("December 2026");
});

test("old saves (no extra keys) still open the calendar", async () => {
  await open("", {
    "oea:stats": statsOld,
    "oea:history": history,
    "oea:freeze": { d: ["2026-12-14"] },
    "oea:backfill": { m: "2026-12", n: 2 },
  });
  await page.locator("#hist-btn").click();
  expect(await page.locator(".calday .mk[data-tier]").count()).toBe(2);
  expect(page.errors).toEqual([]);
});

test("a past day from the calendar is a throwaway round: nothing is saved", async () => {
  await open("#classic&date=2026-12-14");
  expect(await page.locator("#ab-t").textContent()).toBe("Archive round");
  const tee = (await page.locator("#h-tee").textContent()) ?? "";
  const pin = (await page.locator("#h-pin").textContent()) ?? "";
  await playRoute(must(route(tee, pin)).slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("oea:history"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("oea:stats"))).toBeNull();
});

test("the 'how everyone did' panel stays out of the way when no stats server is configured", async () => {
  await open("");
  await playRoute(must(route("block", "yarn")).slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(await page.locator("#crowd").isHidden()).toBe(true);
  expect(page.errors).toEqual([]);
});

// Both modes done today: the scorecard's second button offers the latest unplayed past hole, else the calendar.
const bunkerDone = { d: DAY, start: "yards", goal: "vary", path: ["yards", "vary"], done: true, tb: 0, stats: null };
const both = (d: string) => [
  { d, m: "c", n: 1, s: 5, p: 5 },
  { d, m: "b", n: 1, s: 5, p: 5 },
];
async function finishClassic(storage: Record<string, unknown>) {
  await open("", { "oea:game:bunker": bunkerDone, ...storage });
  await playRoute(must(route("block", "yarn")).slice(1));
  await expect.poll(() => page.locator("#result").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
}

test("both modes done: the second button catches up on the latest unplayed past hole", async () => {
  await finishClassic({ "oea:history": both("2026-12-13") });
  expect(await page.locator("#othermode").textContent()).toBe("Catch up · Dec 15");
  await page.locator("#othermode").click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#classic&date=2026-12-15");
  expect(page.errors).toEqual([]);
});

test("both modes done and nothing to catch up on: the second button opens the calendar", async () => {
  await finishClassic({ "oea:history": [...both("2026-12-13"), ...both("2026-12-14"), ...both("2026-12-15")] });
  expect(await page.locator("#othermode").textContent()).toBe("History");
  await page.locator("#othermode").click();
  await expect.poll(() => page.locator("#history").evaluate((d) => (d as HTMLDialogElement).open)).toBe(true);
  expect(page.errors).toEqual([]);
});
