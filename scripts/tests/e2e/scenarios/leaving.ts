// =====================================================================
// Leaving, and coming back.
//
// Leave sits beside Guide, News and Settings, a finger's width from any of
// them. It used to walk a captain off at one press, and that deletes a solo
// voyage and shuts the door of a crew that has set sail. A voyage under way
// now asks first; a harbor still waiting, or a voyage that is over, costs
// nothing to leave and lets the captain go at once.
//
// A reload is the other way off a voyage, and one that has to lose nothing:
// the save is the server's, but the ledger lives in the browser alone.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage, sailToFirstPort } from "../browser";

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: leaving a voyage asks first, and a reload loses nothing");

  const loner = new TestClient(baseUrl);
  await loner.register(uniqueUsername("leaveA"), "testpass123", "Captain Lone");
  const { room } = await loner.createRoom({
    name: "Point of No Return",
    difficulty: "fair_winds",
    solo: true,
  });
  const { context, page } = await openAuthedPage(baseUrl, loner);
  const leave = page.getByRole("button", { name: "Leave", exact: true });
  const question = page.getByRole("dialog", { name: "Leave this voyage?" });
  try {
    await test("a voyage under way asks, and staying changes nothing", async () => {
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      for (const back of ["Stay aboard", "Close"]) {
        await leave.click();
        await question.waitFor({ timeout: 5000 });
        await question.getByRole("button", { name: back, exact: true }).click();
        await question.waitFor({ state: "hidden" });
      }
      await leave.click();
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
      await page.getByRole("tab", { name: "Ledger", exact: true }).click();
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
      await page.getByRole("tab", { name: "Ledger", exact: true }).click();
      await ledger.waitFor({ timeout: 5000 });
      assertEqual(await ledger.innerText(), before, "the ledger");
    });

    await test("saying yes returns to the lobby and ends the voyage", async () => {
      await leave.click();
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
        .getByRole("button", { name: /Need at least 2 captains/ })
        .waitFor({ timeout: 15_000 });
      await leave.click();
      await page
        .getByRole("button", { name: /^Quick Start/ })
        .waitFor({ timeout: 10_000 });
    });
  } finally {
    await context.close();
  }
}
