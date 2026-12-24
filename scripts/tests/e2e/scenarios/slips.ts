// =====================================================================
// What happens when a hand slips or the harbor goes quiet: a button pressed
// twice, a shortcut struck behind an open window, a phone turned in the
// middle of a conversation, a word still being composed, a line that drops.
// Each of these once did something the captain never asked for, and none of
// them shows in a scenario that does everything in order.
// =====================================================================
import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 320, height: 568 };
const SIDEWAYS = { width: 844, height: 390 };

function atTheMarket(): GameState {
  const g = createInitialGameState();
  g.phase = 1;
  return g;
}

// How far the chat log lies above its newest line.
function belowTheFold(page: Page): Promise<number> {
  return page
    .getByRole("log")
    .first()
    .evaluate((log) =>
      Math.round(log.scrollHeight - log.clientHeight - log.scrollTop),
    );
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: a slip of the hand does nothing the captain did not ask for");

  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("slip"), "testpass123", "Captain Slip");
  const { room } = await captain.createRoom({
    name: "Slippery Deck",
    difficulty: "fair_winds",
  });
  await captain.putGameState(room.id, atTheMarket());

  const { context, page } = await openAuthedPage(baseUrl, captain, {
    viewport: DESK,
    hasTouch: true,
  });
  const market = page.getByRole("heading", { name: /Port Purchase/ });
  const field = page.getByPlaceholder(/Message the harbor/);
  const log = page.getByRole("log").first();
  try {
    await market.waitFor({ timeout: 15_000 });
    await page
      .locator("header")
      .getByText("Live", { exact: true })
      .waitFor({ timeout: 15_000 });

    await test("a shortcut struck behind the guide leaves the voyage where it is", async () => {
      await page.keyboard.press("F1");
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Control+Enter");
      await page.waitForTimeout(400);
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
      assert(await market.isVisible(), "expected to still be at the market");
    });

    await test("Enter while a word is being composed sends nothing", async () => {
      await field.fill("ni hao");
      await field.evaluate((el) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true,
            cancelable: true,
            isComposing: true,
          }),
        ),
      );
      await page.waitForTimeout(400);
      assertEqual(await field.inputValue(), "ni hao", "the field");
      await field.fill("");
    });

    await test("a message written while the line is down is kept", async () => {
      await context.setOffline(true);
      await page
        .locator("header")
        .getByText("Linking…", { exact: true })
        .waitFor({ timeout: 8000 });
      await field.fill("Is anyone there?");
      await field.press("Enter");
      await page.waitForTimeout(300);
      assertEqual(await field.inputValue(), "Is anyone there?", "the field");
      await context.setOffline(false);
      await page
        .locator("header")
        .getByText("Live", { exact: true })
        .waitFor({ timeout: 20_000 });
      await field.fill("");
    });

    await test("a phone turned in the middle of a talk stays at the newest line", async () => {
      for (let i = 0; i < 12; i++) {
        await field.fill(`${i} ${"wind and tide ".repeat(6)}`);
        await field.press("Enter");
        await log.getByText(`${i} wind`).waitFor({ timeout: 5000 });
      }
      await page.setViewportSize(PHONE);
      await page.getByRole("button", { name: "Chat", exact: true }).click();
      for (const size of [SMALL_PHONE, SIDEWAYS, PHONE]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(400);
        assertEqual(
          (await belowTheFold(page)) <= 2,
          true,
          `at the newest line at ${size.width}x${size.height}`,
        );
      }
    });

    await test("someone reading back is left where they are", async () => {
      await log.hover();
      await page.mouse.wheel(0, -400);
      await page.getByRole("button", { name: /Back to the latest/ }).waitFor();
      const before = await belowTheFold(page);
      assert(before > 100, `expected to be reading back, at ${before}`);
      await page.waitForTimeout(400);
      assertEqual(await belowTheFold(page), before, "the place in the log");
    });

    await test("the settings give the focus back when they are closed", async () => {
      const settings = page.getByRole("button", {
        name: "Settings",
        exact: true,
      });
      await settings.click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      assert(
        await settings.evaluate((el) => el === document.activeElement),
        "expected the focus on the button that opened them",
      );
    });

    await test("a figure explains itself to a tap on a sideways phone", async () => {
      await page.setViewportSize(SIDEWAYS);
      await page.waitForTimeout(300);
      const cards = page.locator('[data-slot="tooltip-content"]');
      for (const n of [1, 2]) {
        await page.locator(".pm-vital").nth(n).tap();
        await cards.first().waitFor({ timeout: 3000 });
        await page.touchscreen.tap(SIDEWAYS.width / 2, 3);
        await cards.first().waitFor({ state: "detached", timeout: 3000 });
      }
    });
  } finally {
    await context.close();
  }

  // Alone, so that the market gives way at once instead of waiting for a crew.
  const loner = new TestClient(baseUrl);
  await loner.register(uniqueUsername("slipB"), "testpass123", "Captain Twice");
  const { room: alone } = await loner.createRoom({
    name: "Slippery Deck Alone",
    difficulty: "fair_winds",
    mode: "horizon",
    solo: true,
  });
  await loner.putGameState(alone.id, atTheMarket());
  const solo = await openAuthedPage(baseUrl, loner);
  try {
    await test("a double click ends one phase, not two", async () => {
      await solo.page
        .getByRole("button", { name: /Continue without buying/ })
        .dblclick();
      await solo.page.waitForTimeout(1200);
      await solo.page
        .getByRole("heading", { name: /Artisan Management/ })
        .waitFor({ timeout: 5000 });
    });
  } finally {
    await solo.context.close();
  }
}
