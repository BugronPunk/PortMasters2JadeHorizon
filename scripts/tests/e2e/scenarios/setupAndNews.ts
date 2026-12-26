import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage } from "../browser";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import { beginVoyage, chartOptions } from "../../../../src/lib/game/engine";

async function captainOf(baseUrl: string, name: string) {
  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("windows"), "testpass123", name);
  return captain;
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the setup windows and the News window");

  await test("Sail Alone opens named and ready, and a locked origin is only read", async () => {
    const captain = await captainOf(baseUrl, "Reader");
    const { context, page } = await openAuthedPage(baseUrl, captain);
    try {
      await page.getByRole("button", { name: /Sail Alone/i }).click();
      const window = page.getByRole("dialog");
      await window.waitFor({ timeout: 10_000 });
      assertEqual(
        await window.getByRole("textbox").inputValue(),
        "Reader's Voyage",
        "expected a name to be there already",
      );
      const card = window.locator('.pm-origin [data-shown="true"]');
      await window
        .locator('[data-origin-id="wind_keeper"]')
        .click({ force: true });
      const read = (await card.textContent()) ?? "";
      assert(
        read.includes("The Wind Keeper") &&
          read.includes("Unlocks at Renown 14") &&
          read.includes("You still sail as The Free Trader"),
        `expected the locked origin to be read, got: ${read}`,
      );
      assertEqual(
        await window
          .locator("[data-origin-selected]")
          .getAttribute("data-origin-selected"),
        "free_trader",
        "expected the choice to stand",
      );
      await window.locator('[data-origin-id="silk_heiress"]').click();
      assert(
        ((await card.textContent()) ?? "").includes("The Silk Heiress"),
        "expected an open origin to be taken",
      );
      await window.getByRole("button", { name: "Begin Voyage" }).click();
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      const { room } = await captain.getActiveRoom();
      assertEqual(room?.origin, "silk_heiress", "expected the origin to sail");
      assertEqual(room?.name, "Reader's Voyage", "expected the name to hold");
    } finally {
      await context.close();
    }
  });

  await test("Chart a New Harbor explains the voyage that is chosen, and charts it", async () => {
    const captain = await captainOf(baseUrl, "Founder");
    const { context, page } = await openAuthedPage(baseUrl, captain);
    try {
      await page
        .getByRole("button", { name: /Chart a (New )?Harbor/i })
        .first()
        .click();
      const window = page.getByRole("dialog");
      await window.waitFor({ timeout: 10_000 });
      assertEqual(
        await window.getByRole("textbox").inputValue(),
        "Founder's Harbor",
        "expected a name to be there already",
      );
      const sea = window.getByRole("group", { name: "Sea Chart" });
      assertEqual(await sea.count(), 0, "a classic voyage has no Sea Chart");
      await window.getByRole("button", { name: "Horizon Voyage" }).click();
      await window
        .locator(".pm-facts")
        .getByText(/pass.*before the final.*Jade Curio/i)
        .waitFor({ timeout: 5_000 });
      await sea.getByRole("button", { name: "Shared" }).click();
      await window.getByRole("button", { name: /Open Waters/ }).click();
      await window.getByRole("button", { name: "Private" }).click();
      await window.getByRole("button", { name: "Chart a Harbor" }).click();
      await window.waitFor({ state: "detached", timeout: 30_000 });
      const { room } = await captain.getActiveRoom();
      assertEqual(
        [room?.name, room?.mode, room?.difficulty, room?.isPublic].join(),
        "Founder's Harbor,horizon,open_waters,false",
        "expected the harbor that was asked for",
      );
    } finally {
      await context.close();
    }
  });

  await test("News keeps the ledger and the messages apart, and marks what is new once", async () => {
    const captain = await captainOf(baseUrl, "Listener");
    const { room } = await captain.createRoom({
      name: "Lantern Quay",
      difficulty: "fair_winds",
    });
    const friend = await captainOf(baseUrl, "Writer");
    await friend.joinRoomByCode(room.code);
    const g = createInitialGameState();
    g.phase = "worker_mgmt";
    g.money = 300;
    await captain.putGameState(room.id, g);
    await friend.putGameState(room.id, structuredClone(g));
    const here = await openAuthedPage(baseUrl, captain);
    const there = await openAuthedPage(baseUrl, friend, {
      viewport: { width: 1440, height: 900 },
    });
    try {
      const { page } = here;
      await atStep(page, "The workshops").waitFor({ timeout: 30_000 });
      await page.getByRole("button", { name: /Hire Weaver/i }).click();
      const box = there.page.getByPlaceholder(/Message the harbor/);
      await box.fill("Spare Silk, anyone?");
      await box.press("Enter");
      const bell = page.getByRole("button", { name: /^News/ });
      // The message lands in a chat that is already on screen, so only the
      // ledger line counts as unread.
      await page
        .getByText("Spare Silk, anyone?")
        .first()
        .waitFor({ timeout: 10_000 });
      await page
        .getByRole("button", { name: /^News.*1 unread/ })
        .waitFor({ timeout: 10_000 });
      await bell.click();
      const window = page.getByRole("dialog");
      await window.waitFor({ timeout: 5000 });
      const entries = window.locator(".pm-news-round li");
      assertEqual(
        (await window.locator(".pm-news-round h3").allTextContents()).join(),
        "Round 1",
        "expected the news under its round",
      );
      assertEqual(await entries.count(), 2, "expected both");
      assertEqual(
        await window.locator("li[data-unread]").count(),
        1,
        "expected the ledger line to be new",
      );
      await window.getByRole("radio", { name: "Messages" }).check();
      const messages = await entries.allTextContents();
      assert(
        messages.length === 1 &&
          messages[0].includes("Writer") &&
          messages[0].includes("Spare Silk, anyone?"),
        `expected the message alone, got: ${messages.join(" / ")}`,
      );
      await window.getByRole("radio", { name: "Ledger" }).check();
      const ledger = await entries.allTextContents();
      assert(
        ledger.length === 1 && ledger[0].includes("Hired a Weaver"),
        `expected the ledger alone, got: ${ledger.join(" / ")}`,
      );
      await page.keyboard.press("Escape");
      await window.waitFor({ state: "detached", timeout: 5000 });
      await bell.click();
      await window.waitFor({ timeout: 5000 });
      assertEqual(
        await window.locator("li[data-unread]").count(),
        0,
        "expected nothing to be new the second time",
      );
      await window.getByRole("radio", { name: "Messages" }).check();
      await entries.getByRole("button").click();
      await window.waitFor({ state: "detached", timeout: 5000 });
      await page.getByPlaceholder(/Message the harbor/).waitFor({
        timeout: 5000,
      });
    } finally {
      await here.context.close();
      await there.context.close();
    }
  });

  await test("a saved Sea Chart with missing columns redraws its selectable ports", async () => {
    const captain = await captainOf(baseUrl, "Navigator");
    const { room } = await captain.createRoom({
      name: "Uncharted",
      mode: "horizon",
      difficulty: "fair_winds",
      solo: true,
    });
    const g = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    beginVoyage(g, { seedBase: "lost-chart" }, []);
    g.chart!.columns = [];
    await captain.putGameState(room.id, g);
    const { context, page } = await openAuthedPage(baseUrl, captain);
    try {
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      assert(
        (await page.locator(".pm-port").count()) >= 2,
        "the restored chart offers a course",
      );
      await page.locator(".pm-port").first().click();
      await page
        .getByRole("button", { name: /^Set sail for/ })
        .waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  await test("a Tiding shows an origin's own answer to that captain alone", async () => {
    const voyage = (origin: "exiled_minister" | "free_trader"): GameState => {
      const g = createInitialGameState(0, 20, 0, "monsoon", {
        mode: "horizon",
        solo: true,
        origin,
        seedBase: "e2e:answers",
      });
      beginVoyage(g, { seedBase: "e2e:answers" }, []);
      const card = chartOptions(g)[0];
      card.tiding = "petition_box";
      g.chart!.traits[card.port] = "pirate_waters";
      return g;
    };
    for (const origin of ["exiled_minister", "free_trader"] as const) {
      const captain = await captainOf(baseUrl, "Answerer");
      const { room } = await captain.createRoom({
        name: "Answers",
        difficulty: "monsoon",
        mode: "horizon",
        solo: true,
      });
      await captain.putGameState(room.id, voyage(origin));
      const { context, page } = await openAuthedPage(baseUrl, captain);
      try {
        await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
        await page.locator(".pm-port").first().click();
        const own = page.locator('[data-tiding-choice="draft_it"]');
        await page
          .locator('[data-tiding-choice="leave_it"]')
          .waitFor({ timeout: 5000 });
        const mine = origin === "exiled_minister";
        assertEqual(await own.count(), mine ? 1 : 0, `${origin}: shown`);
        const sheet = page.locator(".pm-chart-sheet");
        const preview = await sheet.innerText();
        assert(
          preview.includes("Pirate Waters") &&
            preview.includes("10 percentage points before reductions") &&
            preview.includes("orders pay 20% more"),
          "the port's raid risk is visible before answering locks the course",
        );
        assertEqual(
          await sheet.locator(".pm-chart-lead").count(),
          2,
          "both onward routes are visible before committing",
        );
        assert(
          preview.includes("locks your course"),
          "the answer warns that it commits the captain to this port",
        );
        assert(
          await page
            .getByRole("button", { name: /^Set sail for/ })
            .isDisabled(),
          "the story holds Set Sail",
        );
        if (!mine) continue;
        assert(
          ((await own.textContent()) ?? "").includes("The Exiled Minister"),
          "expected the answer to say whose it is",
        );
        await own.click();
        await own.waitFor({ state: "detached", timeout: 5000 });
        assert(
          await page.locator(".pm-port").nth(1).isDisabled(),
          "the answered course is locked",
        );
        await page
          .getByRole("button", { name: /^Set sail for/ })
          .click({ timeout: 5000 });
      } finally {
        await context.close();
      }
    }
  });
}
