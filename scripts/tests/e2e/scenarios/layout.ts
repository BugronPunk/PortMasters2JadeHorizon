import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, fromMenu, openAuthedPage } from "../browser";

// What is left of each screen once the browser has taken its bars.
const LAPTOP = { width: 1366, height: 657 };
const LOW_LAPTOP = { width: 1280, height: 585 };
const MONITOR = { width: 1920, height: 955 };
const SIZES = [
  MONITOR,
  { width: 1536, height: 730 },
  { width: 1440, height: 789 },
  LAPTOP,
  LOW_LAPTOP,
  // Tablets, sideways and upright.
  { width: 1180, height: 820 },
  { width: 1024, height: 694 },
  { width: 768, height: 1024 },
  // Phones held sideways, the way most captains hold them.
  { width: 932, height: 430 },
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
  // And upright.
  { width: 430, height: 932 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
];

// Everything wrong with the screen as it stands, in words. Every control has
// to be on the screen and uncovered. One inside a panel that scrolls may lie
// past the panel's edge, since the captain can bring it back, but then the
// whole panel has to be on the screen: its end is out of reach otherwise.
function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const root = document.scrollingElement!;
    if (root.scrollWidth > innerWidth + 1) found.push("the page runs wide");
    if (root.scrollHeight > innerHeight + 1) found.push("the page scrolls");
    const controls = document.querySelectorAll(
      "button, a[href], input, select, textarea",
    );
    const checked = new Set<Element>();
    for (const el of controls) {
      if (el.clientWidth < 4) continue;
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      // Waits above the page for the first press of Tab.
      if (el.matches(".pm-skip")) continue;
      let held: Element = el;
      for (let up = el.parentElement; up; up = up.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(up);
        if (/auto|scroll/.test(overflowX + overflowY)) held = up;
      }
      if (checked.has(held)) continue;
      checked.add(held);
      const label = el.getAttribute("aria-label") || el.textContent?.trim();
      const name = held === el ? `"${label}"` : `the panel with "${label}"`;
      const box = held.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1)
        found.push(`${name} hangs off the side`);
      if (box.top < -1 || box.bottom > innerHeight + 1)
        found.push(`${name} hangs off the end`);
      // A disabled button lets a press fall through to whatever is behind
      // it, so asking what lies on top of one says nothing.
      if (held !== el || el.matches(":disabled")) continue;
      const top = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      if (top && !el.contains(top)) found.push(`${name} is covered`);
    }
    return found;
  });
}

// Holds one screen to the promise at every size. `forward` is the button
// that has to be in sight without scrolling for it.
async function expectFits(page: Page, forward: RegExp): Promise<void> {
  const button = page.getByRole("button", { name: forward }).first();
  const wrong: string[] = [];
  for (const { width, height } of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const found = await faults(page);
    const box = await button.boundingBox();
    const inSight =
      !!box &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= width &&
      box.y + box.height <= height;
    if (!inSight) found.push(`${forward} is out of sight`);
    wrong.push(...found.map((fault) => `${fault} at ${width}x${height}`));
  }
  assertEqual(wrong.join("; "), "", "faults");
}

// Walks through every page at every size, last to first, so that it ends where
// it began. `enter` opens one of them where the screen shows no tabs.
async function expectPanelsFit(
  page: Page,
  enter: () => Promise<void>,
): Promise<void> {
  const tabs = page.locator(".pm-nav-item");
  const wrong: string[] = [];
  for (const { width, height } of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    if (!(await tabs.first().isVisible())) await enter();
    const names = await tabs.allInnerTexts();
    assert(names.length > 1, `expected tabs at ${width}x${height}`);
    for (const name of names.map((text) => text.trim()).reverse()) {
      if (!(await tabs.first().isVisible())) await enter();
      await tabs.filter({ hasText: name }).first().click();
      await page.waitForTimeout(60);
      wrong.push(
        ...(await faults(page)).map(
          (fault) => `${fault} under ${name} at ${width}x${height}`,
        ),
      );
    }
  }
  assertEqual(wrong.join("; "), "", "faults");
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: every screen fits a laptop, a tablet and a phone");

  const host = new TestClient(baseUrl);
  await host.register(uniqueUsername("fitA"), "testpass123", "Captain Fathom");
  const guest = new TestClient(baseUrl);
  await guest.register(uniqueUsername("fitB"), "testpass123", "Captain Keel");
  const loner = new TestClient(baseUrl);
  await loner.register(uniqueUsername("fitC"), "testpass123", "Captain Spar");
  const { room } = await host.createRoom({
    name: "Fitting Out",
    difficulty: "fair_winds",
  });
  await test("Invite stays in reach on a sideways phone before the first guest arrives", async () => {
    // Closing this tab starts its departure timer. Keep it independent of
    // the two-captain harbor exercised after the full solo layout matrix.
    const waiting = new TestClient(baseUrl);
    await waiting.register(
      uniqueUsername("fitD"),
      "testpass123",
      "Captain Fathom",
    );
    await waiting.createRoom({ name: "Waiting", difficulty: "fair_winds" });
    const { page, context } = await openAuthedPage(baseUrl, waiting, {
      viewport: { width: 568, height: 320 },
      hasTouch: true,
    });
    try {
      const invite = page.getByRole("button", { name: "Invite", exact: true });
      await invite.waitFor();
      assertEqual((await faults(page)).join("; "), "", "waiting harbor");
      await invite.tap({ trial: true });
    } finally {
      await context.close();
    }
  });
  await guest.joinRoomByCode(room.code);
  const { room: alone } = await loner.createRoom({
    name: "Fitting Out Alone",
    difficulty: "monsoon",
    mode: "horizon",
    solo: true,
  });

  const solo = await openAuthedPage(baseUrl, loner);
  try {
    await test("a voyage", async () => {
      await atStep(solo.page, "The Sea Chart").waitFor({ timeout: 15_000 });
      await expectFits(solo.page, /^Set sail/i);
    });

    await test("a voyage's hold, ship and chat", async () => {
      await expectPanelsFit(solo.page, () => fromMenu(solo.page, "Hold"));
    });

    // Set in the browser's own settings rather than by zooming. The whole app
    // is sized from it, so the breakpoints have to follow it too.
    await test("a voyage read with larger text", async () => {
      const settings = await solo.context.newCDPSession(solo.page);
      const readAt = (standard: number) =>
        settings.send("Page.setFontSizes", { fontSizes: { standard } });
      await readAt(24);
      await expectFits(solo.page, /^Set sail/i);
      await readAt(16);
    });

    await test("a voyage in Chinese, at night, with the game's largest text", async () => {
      const { page } = solo;
      await page.evaluate(() => {
        localStorage.setItem("pm2jh_locale", "zh");
        localStorage.setItem("theme", "dark");
        localStorage.setItem("portmasters_text_size", "largest");
      });
      await page.reload({ waitUntil: "networkidle" });
      await expectFits(page, /扬帆出海|启航前往/);
      await expectPanelsFit(page, () => fromMenu(page, "货舱"));
      // What a captain chose is still there after a reload, on the page as
      // well as in Settings.
      assertEqual(
        await page.evaluate(() => {
          const root = document.documentElement;
          return [
            root.lang,
            root.classList.contains("dark"),
            root.dataset.text,
          ].join(" ");
        }),
        "zh-CN true largest",
        "the choices after a reload",
      );
      await page.evaluate(() => {
        for (const key of ["pm2jh_locale", "theme", "portmasters_text_size"])
          localStorage.removeItem(key);
      });
      await page.reload({ waitUntil: "networkidle" });
    });

    await test("the lobby", async () => {
      await loner.post(`/api/rooms/${alone.id}/leave`);
      await solo.page.goto(baseUrl, { waitUntil: "networkidle" });
      await solo.page
        .getByRole("button", { name: /^Quick Start/ })
        .waitFor({ timeout: 15_000 });
      await expectFits(solo.page, /^Quick Start/);
      // A phone has a door to each page. Wider screens keep the harbors open,
      // and the way to the chat is at their foot.
      await expectPanelsFit(solo.page, () =>
        solo.page
          .locator(".pm-doors button, .pm-harbors-foot button")
          .filter({ visible: true })
          .first()
          .click(),
      );
    });

    await test("a toast stays off the bar, the name and the button just pressed", async () => {
      const { page } = solo;
      await page.setViewportSize(LAPTOP);
      // A harbor that will not open is one of the few things the lobby still
      // says in a toast.
      const enter = "**/api/quickstart";
      await page.route(enter, (route) =>
        route.fulfill({ status: 503, json: { error: "The tide is out" } }),
      );
      await page.getByRole("button", { name: /^Quick Start/ }).click();
      await page.locator("[data-sonner-toast]").first().waitFor({
        timeout: 8000,
      });
      const wrong: string[] = [];
      for (const { width, height } of SIZES) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        // It slides into place, so measure it where it comes to rest.
        await page.locator("[data-sonner-toast]").evaluate(async (el) => {
          await Promise.allSettled(el.getAnimations().map((a) => a.finished));
        });
        const found = await page.evaluate(() => {
          const toast = document
            .querySelector("[data-sonner-toast]")!
            .getBoundingClientRect();
          const faults: string[] = [];
          // Whatever the screen, never the bar or the button just pressed.
          const kept = [".pm-ways-first", "header.pm-home-bar"];
          // The narrowest phones have no sky to spare beside the name.
          if (innerWidth >= 640) kept.push(".pm-home-name h1", ".pm-home-line");
          for (const sel of kept) {
            const part = document.querySelector(sel)!.getBoundingClientRect();
            if (
              toast.left < part.right - 0.5 &&
              toast.right > part.left + 0.5 &&
              toast.top < part.bottom - 0.5 &&
              toast.bottom > part.top + 0.5
            )
              faults.push(`it covers ${sel}`);
          }
          if (
            toast.left < 0 ||
            toast.top < 0 ||
            toast.right > innerWidth ||
            toast.bottom > innerHeight
          )
            faults.push("it hangs off the screen");
          return faults;
        });
        wrong.push(...found.map((fault) => `${fault} at ${width}x${height}`));
      }
      await page.unroute(enter);
      assertEqual(wrong.join("; "), "", "toast faults");
    });

    await test("signing in", async () => {
      await solo.context.clearCookies();
      await solo.page.goto(baseUrl, { waitUntil: "networkidle" });
      await solo.page.getByLabel("Password").first().waitFor();
      await expectFits(solo.page, /Set Sail|Sign In/);
    });
  } finally {
    await solo.context.close();
  }

  const crewed = await openAuthedPage(baseUrl, host);
  try {
    const { page } = crewed;
    await test("a shared harbor", async () => {
      await page
        .getByRole("button", { name: /^Set sail with 2/ })
        .waitFor({ timeout: 15_000 });
      await expectFits(page, /^Set sail with 2/);
      await expectPanelsFit(page, () => fromMenu(page, "Hold"));
    });

    await test("the crew stands at the edge of every screen, and the chat is open or one press away", async () => {
      const crew = page.locator(".pm-crew");
      const chat = page.getByLabel("Harbor chat");
      const door = crew.getByRole("button", { name: /^Chat/ });
      const docked: string[] = [];
      for (const { width, height } of SIZES) {
        const at = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        assert(await crew.isVisible(), `expected the crew in view at ${at}`);
        const open = await chat.isVisible();
        assertEqual(await door.isVisible(), !open, `a door to it at ${at}`);
        if (open) docked.push(at);
      }
      for (const { width, height } of [LAPTOP, MONITOR])
        assert(
          docked.includes(`${width}x${height}`),
          `expected the chat docked at ${width}x${height}, only at ${docked}`,
        );
      await page.setViewportSize(LOW_LAPTOP);
      await door.click();
      await chat.waitFor({ timeout: 5000 });
    });
  } finally {
    await crewed.context.close();
  }
}
