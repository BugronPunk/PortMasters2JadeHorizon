// A failed voyage still earns Renown. The captain should see the same result
// after a language change or a reload as on the day the ship went under.
import { createInitialGameState } from "../../../../src/lib/game/types";
import { TestClient, uniqueUsername } from "../api";
import { fromMenu, openAuthedPage } from "../browser";
import { assert, assertEqual, suite, test } from "../harness";
import { sail } from "./wholeVoyage";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: voyage continuity across screens and languages");

  await test("a shortcut cannot settle a hidden bill from the hold", async () => {
    const captain = new TestClient(baseUrl);
    await captain.register(
      uniqueUsername("hidden"),
      "testpass123",
      "Captain Jin",
    );
    const { room } = await captain.createRoom({
      name: "Unseen Bills",
      difficulty: "fair_winds",
      mode: "horizon",
      solo: true,
    });
    const game = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    game.phase = 3;
    game.pirateAttackResolved = true;
    await captain.putGameState(room.id, game);
    const { page, context } = await openAuthedPage(baseUrl, captain);
    try {
      await page.locator(".pm-settle").waitFor();
      await fromMenu(page, "Hold");
      await page.locator(".pm-quay-back").waitFor();
      await page.keyboard.press("Control+Enter");
      await page.locator(".pm-quay-back").click();
      await page
        .getByRole("button", { name: /^Settle bills/ })
        .waitFor({ timeout: 3000 });
      assertEqual(
        await page.locator(".pm-vital-value").first().textContent(),
        "100",
        "bills still unpaid",
      );
    } finally {
      await context.close();
    }
  });

  await test("a double click on the crossing leaves the ledger open for review", async () => {
    const captain = new TestClient(baseUrl);
    await captain.register(
      uniqueUsername("bills"),
      "testpass123",
      "Captain Xiao",
    );
    const { room } = await captain.createRoom({
      name: "The Crossing",
      difficulty: "fair_winds",
      mode: "horizon",
      solo: true,
    });
    const game = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    game.phase = 3;
    game.money = 15;
    await captain.putGameState(room.id, game);
    const { page, context } = await openAuthedPage(baseUrl, captain);
    try {
      await page.locator('[data-raid="escort"]').click();
      await page.locator(".pm-forward").dblclick();
      await page
        .getByRole("button", { name: /^Force Pay/ })
        .waitFor({ timeout: 4000 });
      assertEqual(
        await page.locator(".pm-vital-value").first().textContent(),
        "14",
        "only the 1 Gold escort fee",
      );
    } finally {
      await context.close();
    }
  });

  await test("a bankrupt captain can see the paid standings in both languages", async () => {
    const captain = new TestClient(baseUrl);
    await captain.register(
      uniqueUsername("wreck"),
      "testpass123",
      "Captain Ling",
    );
    const { room } = await captain.createRoom({
      name: "Last Bill",
      difficulty: "fair_winds",
      mode: "horizon",
      solo: true,
    });
    const game = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    game.currentRound = 3;
    game.phase = 3;
    game.pirateAttackResolved = true;
    game.money = 0;
    game.score = 101;
    const { page, context } = await openAuthedPage(baseUrl, captain, {
      viewport: { width: 390, height: 844 },
    });
    try {
      // Let the normal solo opening start this room before restoring the
      // fixture. A room still waiting to sail cannot pay any standings.
      await page.locator('[data-step="chart:1"]').waitFor();
      game.saveRevision = 10;
      await captain.putGameState(room.id, game);
      await page.reload({ waitUntil: "networkidle" });
      // Hold the terminal save past the normal 120 ms status broadcast.
      // A paid ending cannot use the stale pre-settlement snapshot.
      let release!: () => void;
      const resume = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/api/game/state", async (route) => {
        if (
          route.request().method() === "PUT" &&
          route.request().postDataJSON().data.gameOver
        )
          await resume;
        await route.continue();
      });
      await page.getByRole("button", { name: /^Force Pay/ }).click();
      await page.locator('[data-step="bankruptcy:3"]').waitFor();
      try {
        // The ship is lost, but closing its room now would lose the payout.
        const dialog = page.getByRole("dialog");
        await fromMenu(page, "Leave");
        await dialog
          .getByText(/Wait for the final standings/)
          .waitFor({ timeout: 4000 });
        await dialog.getByRole("button", { name: "Stay aboard" }).click();
        await dialog.waitFor({ state: "hidden" });
        await page.getByRole("button", { name: /^Restart/ }).click();
        await dialog
          .getByText(/Wait for the final standings/)
          .waitFor({ timeout: 4000 });
        await dialog.getByRole("button", { name: "Cancel" }).click();
        await dialog.waitFor({ state: "hidden" });
        await page.waitForTimeout(500);
        const before = await captain.get<{ legacy: { renownXP: number } }>(
          "/api/legacy",
        );
        assertEqual(before.legacy.renownXP, 0, "no premature payout");
      } finally {
        release();
      }
      await page
        .locator(".pm-legacy")
        .getByText("+101 Renown XP", { exact: true })
        .waitFor({ timeout: 8000 });
      await page.evaluate(() => localStorage.setItem("pm2jh_locale", "zh"));
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.reload({ waitUntil: "networkidle" });
      await page
        .locator(".pm-legacy")
        .getByText("+101 名望经验", { exact: true })
        .waitFor({ timeout: 8000 });
      assertEqual(
        await page.locator(".pm-standings li").count(),
        1,
        "one captain",
      );
      // The paid result is safe to leave directly.
      const [departure] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().endsWith(`/api/rooms/${room.id}/leave`),
          { timeout: 5000 },
        ),
        fromMenu(page, "离开"),
      ]);
      assert(departure.ok(), "paid captain returned to the lobby");
      const { legacy } = await captain.get<{ legacy: { renownXP: number } }>(
        "/api/legacy",
      );
      assertEqual(legacy.renownXP, 101, "one payment across both screens");
    } finally {
      await context.close();
    }
  });

  await test("a solo captain can sail from the Sea Chart to a recorded ending on a Chinese phone", async () => {
    const captain = new TestClient(baseUrl);
    await captain.register(uniqueUsername("zhsolo"), "testpass123", "林船长");
    await captain.createRoom({
      name: "扬帆远航",
      difficulty: "fair_winds",
      mode: "horizon",
      solo: true,
    });
    const { page, context } = await openAuthedPage(baseUrl, captain, {
      viewport: { width: 390, height: 844 },
    });
    try {
      await page.locator('[data-step="chart:1"]').waitFor();
      await page.evaluate(() => localStorage.setItem("pm2jh_locale", "zh"));
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "海图", exact: true }).waitFor();
      await sail(page, "solo");
      await page
        .locator(".pm-legacy")
        .getByText(/^\+\d+ 名望经验$/)
        .waitFor();
      assert(
        await page.locator(".pm-standings li").getByText("林船长").isVisible(),
        "the captain's final standing",
      );
      await fromMenu(page, "船只");
      await page.locator(".pm-effects").waitFor();
      assertEqual(
        await page.locator(".pm-ahead").count(),
        0,
        "no route ahead after the voyage ends",
      );
    } finally {
      await context.close();
    }
  });
}
