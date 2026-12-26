import { suite, test, assert, assertEqual } from "../harness";
import { createInitialGameState } from "../../../../src/lib/game/types";
import { TestClient, uniqueUsername } from "../api";
import {
  atMarket,
  atStep,
  fromMenu,
  lockInBoon,
  openAuthedPage,
  sailToFirstPort,
} from "../browser";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: leaving a voyage asks first, and a reload loses nothing");

  const loner = new TestClient(baseUrl);
  await loner.register(uniqueUsername("leaveA"), "testpass123", "Captain Lone");
  const { room } = await loner.createRoom({
    name: "Point of No Return",
    difficulty: "fair_winds",
    solo: true,
  });
  // Hold automatic departure beyond the boarding tutorial's 600 ms delay.
  let depart!: () => void;
  const paused = new Promise<void>((resolve) => (depart = resolve));
  const { context, page } = await openAuthedPage(
    baseUrl,
    loner,
    undefined,
    async (p) => {
      await p.routeWebSocket(/\/socket\.io\//, (client) => {
        const server = client.connectToServer();
        client.onMessage(async (message) => {
          if (
            typeof message === "string" &&
            message.startsWith('42["room:start"')
          )
            await paused;
          server.send(message);
        });
      });
    },
  );
  const question = page.getByRole("dialog", { name: "Leave this voyage?" });
  try {
    await test("a slow solo departure leaves the boarding tutorial for the first shared harbor", async () => {
      try {
        await page
          .locator('[data-solo][data-phase="0"]')
          .waitFor({ timeout: 8000 });
        await page.waitForTimeout(750);
        assertEqual(
          await page.getByRole("button", { name: "Skip tutorial" }).count(),
          0,
          "no boarding prompt",
        );
      } finally {
        depart();
      }
    });

    await test("a voyage under way asks, and staying changes nothing", async () => {
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      for (const back of ["Stay aboard", "Close"]) {
        await fromMenu(page, "Leave");
        await question.waitFor({ timeout: 5000 });
        await question.getByRole("button", { name: back, exact: true }).click();
        await question.waitFor({ state: "hidden" });
      }
      await fromMenu(page, "Leave");
      await page.keyboard.press("Escape");
      await question.waitFor({ state: "hidden" });
      assertEqual(
        (await loner.getActiveRoom()).room?.id,
        room.id,
        "the captain's voyage",
      );
      assert(
        await atStep(page, "The Sea Chart").isVisible(),
        "expected to still be at the chart",
      );
    });

    await test("the ledger is still there after a reload", async () => {
      await sailToFirstPort(page);
      await atStep(page, "The Navigator's Compass").waitFor({
        timeout: 10_000,
      });
      await fromMenu(page, "Hold");
      const ledger = page.getByLabel("Captain's Ledger", { exact: true });
      await ledger.waitFor({ timeout: 5000 });
      const before = await ledger.innerText();
      assert(before.includes("Round 1"), `expected a ledger, got ${before}`);
      // The save is written a moment after the last step.
      await page.waitForTimeout(1200);
      await page.reload({ waitUntil: "networkidle" });
      await atStep(page, "The Navigator's Compass").waitFor({
        timeout: 20_000,
      });
      await fromMenu(page, "Hold");
      await ledger.waitFor({ timeout: 5000 });
      assertEqual(await ledger.innerText(), before, "the ledger");
    });

    await test("saying yes returns to the lobby and ends the voyage", async () => {
      await fromMenu(page, "Leave");
      await question.getByRole("button", { name: "Leave the voyage" }).click();
      await page
        .getByRole("button", { name: /^Quick Start/ })
        .waitFor({ timeout: 10_000 });
      assertEqual(
        (await loner.getActiveRoom()).room,
        null,
        "the captain's voyage",
      );
    });

    await test("a harbor still waiting for captains lets a captain go at once", async () => {
      await loner.createRoom({ name: "Quiet Pier", difficulty: "fair_winds" });
      await page.reload({ waitUntil: "networkidle" });
      // The first harbor a captain ever waits in opens the guide by itself.
      await page.getByRole("button", { name: "Skip tutorial" }).click();
      await page
        .getByRole("button", { name: /One more captain to go/ })
        .waitFor({ timeout: 15_000 });
      await fromMenu(page, "Leave");
      await page
        .getByRole("button", { name: /^Quick Start/ })
        .waitFor({ timeout: 10_000 });
    });
  } finally {
    await context.close();
  }

  await test("a failed departure keeps the captain aboard and a failed load can release the ready gate", async () => {
    const host = new TestClient(baseUrl);
    const guest = new TestClient(baseUrl);
    await host.register(uniqueUsername("pier"), "testpass123", "Captain Ash");
    await guest.register(
      uniqueUsername("deck"),
      "testpass123",
      "Captain Birch",
    );
    const { room } = await host.createRoom({
      name: "Quiet Inlet",
      difficulty: "fair_winds",
    });
    await guest.joinRoomByCode(room.code);
    const a = await openAuthedPage(baseUrl, host);
    const b = await openAuthedPage(baseUrl, guest);
    try {
      await b.page.route(
        `**/api/rooms/${room.id}/leave`,
        (route) =>
          route.fulfill({ status: 503, json: { error: "Unavailable" } }),
        { times: 1 },
      );
      await fromMenu(b.page, "Leave");
      await b.page
        .getByText(/Could not confirm your departure/)
        .waitFor({ timeout: 6000 });
      assertEqual(
        (await guest.getActiveRoom()).room?.id,
        room.id,
        "seat retained",
      );
      await a.page.getByRole("button", { name: /^Set sail with 2/ }).click();
      await atStep(b.page, "The Navigator's Compass").waitFor({
        timeout: 6000,
      });
      await lockInBoon(a.page);
      await a.page.getByText("1/2 ready", { exact: true }).waitFor();

      await b.page.route("**/api/game/state**", (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ status: 503, json: { error: "Unavailable" } })
          : route.continue(),
      );
      await b.page.reload({ waitUntil: "networkidle" });
      await b.page.getByRole("button", { name: "Leave harbor" }).click();
      await b.page.getByRole("button", { name: "Stay aboard" }).click();
      assertEqual(
        (await guest.getActiveRoom()).room?.id,
        room.id,
        "canceled departure kept seat",
      );
      await b.page.getByRole("button", { name: "Leave harbor" }).click();
      await b.page.getByRole("button", { name: "Give up my seat" }).click();
      await atMarket(a.page).waitFor({ timeout: 8000 });
      assertEqual(
        (await guest.getActiveRoom()).room,
        null,
        "retry released seat",
      );
    } finally {
      await a.context.close();
      await b.context.close();
    }
  });

  await test("opening a Daily after a failed solo load preserves the original voyage", async () => {
    const solo = new TestClient(baseUrl);
    await solo.register(uniqueUsername("solo"), "testpass123", "Captain Rain");
    const { room } = await solo.createRoom({
      name: "Rainfall",
      difficulty: "fair_winds",
      solo: true,
    });
    const game = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    game.money = 73;
    await solo.putGameState(room.id, game);
    let prematureSaves = 0;
    const { page, context } = await openAuthedPage(
      baseUrl,
      solo,
      {},
      async (p) => {
        p.on("request", (request) => {
          if (
            request.method() === "PUT" &&
            request.url().endsWith("/api/game/state") &&
            request.postDataJSON().roomId === room.id
          )
            prematureSaves++;
        });
        await p.route(`**/api/game/state?roomId=${room.id}`, (route) =>
          route.fulfill({ status: 503, json: { error: "Unavailable" } }),
        );
      },
    );
    try {
      await page.getByRole("button", { name: "Try again" }).waitFor();
      await page.keyboard.press("Control+s");
      await page
        .getByRole("button", { name: "Back to the Lobby" })
        .click({ timeout: 5000 });
      await page.getByRole("button", { name: /Sail Today's Voyage/i }).click();
      await page
        .locator('[data-step="chart:1"], [data-step="curio_draft:1"]')
        .waitFor({ timeout: 10000 });
      assertEqual(
        prematureSaves,
        0,
        "a failed load cannot save a blank voyage",
      );
      assertEqual(
        JSON.parse((await solo.getGameState(room.id)).state!).money,
        73,
        "solo save retained",
      );
    } finally {
      await context.close();
    }
  });
}
