// Regression test for the bug this scenario suite exists because of: the
// "Captain's Ledger" toast used to infer "is there anything new?" by
// diffing state.logs.length against a remembered count, which silently
// broke forever once the ledger saturated its 500 entry cap (the length
// stops growing once one entry is trimmed off the front for every one
// pushed onto the back). See src/lib/useGameSession.ts and
// src/components/portmasters/GameRoom.tsx for the fix (state.newLines,
// handed out by the reducer before trimming, instead of a length diff).
//
// This scenario proves it end to end: push the ledger well past 500
// entries via real button clicks in a real browser, then do one more thing
// that writes a line, and confirm the toast still fires.
import type { LogLine } from "../../../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage } from "../browser";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import { hireWorker } from "../../../../src/lib/game/engine";

function buildShortageState(): GameState {
  const logs: LogLine[] = [];
  const g = createInitialGameState();
  g.phase = "worker_mgmt";
  g.money = 50000; // covers 250+ severance cycles without going bankrupt
  hireWorker(g, "weaver", logs);
  g.inventory.Hemp = 1; // one short of Linen Clothes, which needs 2
  return g;
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: notification survives the 500 entry ledger cap");

  const client = new TestClient(baseUrl);
  await client.register(
    uniqueUsername("notifcap"),
    "testpass123",
    "Notif Cap Captain",
  );
  const { room } = await client.createRoom({
    name: "Notif Cap Room",
    difficulty: "fair_winds",
  });
  await client.putGameState(room.id, buildShortageState());

  const { context, page } = await openAuthedPage(baseUrl, client);
  try {
    await test("lands on the workshops with the crafted state", async () => {
      await atStep(page, "The workshops").waitFor({ timeout: 10_000 });
    });

    const weavers = page.locator(".pm-artisan-weaver");
    const hireBtn = weavers.getByRole("button", { name: /^Hire/ });
    const dismissBtn = weavers.getByRole("button", { name: /^Dismiss/ });

    await test("push the ledger past its 500 entry cap via real clicks", async () => {
      // 2 log lines per cycle (hire + dismiss) x 255 = ~510, safely past 500.
      const CYCLES = 255;
      for (let i = 0; i < CYCLES; i++) {
        await hireBtn.click();
        await dismissBtn.click();
      }
    });

    await test("the toast still fires for a new line past the cap", async () => {
      // The last click's own toast may still be up, so it goes first.
      const toast = page.locator(".pm-news");
      if (await toast.isVisible())
        await toast.getByRole("button", { name: /dismiss/i }).click();
      await toast.waitFor({ state: "detached", timeout: 5000 });
      await hireBtn.click();
      await toast.waitFor({ timeout: 5000 }).catch(() => {});
      assert(
        await toast.isVisible(),
        "expected the Captain's Ledger toast to appear even once the ledger array saturated its cap",
      );
      const says = (await toast.textContent()) ?? "";
      assert(
        says.includes("Captain's Ledger") && says.includes("Weaver"),
        `expected the toast to tell of the hire, got: ${says}`,
      );
    });

    await test("a recipe short of material says by how much, and takes nothing", async () => {
      const recipe = weavers.getByRole("button", {
        name: /Make Linen Clothes/,
      });
      const says = (await recipe.textContent()) ?? "";
      assert(
        says.includes("Needs 1 more Hemp"),
        `expected the recipe to name what is short, got: ${says}`,
      );
      const before = await weavers.textContent();
      await recipe.click({ force: true });
      await page.waitForTimeout(300);
      assertEqual(await weavers.textContent(), before, "the weavers");
    });
  } finally {
    await context.close();
  }
}
