import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, fromMenu, openAuthedPage } from "../browser";
import { ORIGINS, type OriginId } from "../../../../src/lib/game/constants";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import {
  beginVoyage,
  dealCurioOffer,
  selectBoon,
  skipUpgrade,
  startBoonDrafting,
} from "../../../../src/lib/game/engine";

const ctx = { seedBase: "e2e:origins" };

function voyageOf(origin: OriginId): GameState {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    solo: true,
    origin,
    seedBase: ctx.seedBase,
  });
  beginVoyage(g, ctx, []);
  return g;
}

async function sailing(baseUrl: string, name: string, game: GameState) {
  const captain = new TestClient(baseUrl);
  await captain.register(uniqueUsername("origins"), "testpass123", name);
  const { room } = await captain.createRoom({
    name: `${name}'s Voyage`,
    difficulty: "open_waters",
    mode: "horizon",
    solo: true,
  });
  await captain.putGameState(room.id, game);
  return { ...(await openAuthedPage(baseUrl, captain)), captain, room };
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the later Captain Origins have their screens");

  await test("the picker shows all twelve, and locks what Renown has not opened", async () => {
    const captain = new TestClient(baseUrl);
    await captain.register(uniqueUsername("picker"), "testpass123", "Picker");
    const { context, page } = await openAuthedPage(baseUrl, captain);
    try {
      await page.getByRole("button", { name: /Sail Alone/i }).click();
      await page
        .locator('[data-origin-id="free_trader"]')
        .waitFor({ timeout: 10_000 });
      for (const o of ORIGINS) {
        const card = page.locator(`[data-origin-id="${o.id}"]`);
        assertEqual(await card.count(), 1, `expected one card for ${o.id}`);
        assertEqual(
          await card.isDisabled(),
          o.unlockLevel > 1,
          `expected ${o.id} to follow its Renown level`,
        );
      }
    } finally {
      await context.close();
    }
  });

  await test("the Emperor cannot sail until a demand is chosen, and a reload keeps it", async () => {
    const game = voyageOf("uncrowned_emperor");
    for (const card of game.chart!.columns[0]) delete card.tiding;
    const { context, page } = await sailing(baseUrl, "Emperor", game);
    try {
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      const choices = page.locator("[data-terms-choice]");
      assertEqual(await choices.count(), 2, "expected two demands");
      await page.locator(".pm-port").first().click();
      const sail = page.getByRole("button", { name: /^Set sail for/ });
      await sail.waitFor({ timeout: 5000 });
      assert(await sail.isDisabled(), "expected the ship to wait");
      await choices.nth(1).click();
      await choices.first().waitFor({ state: "detached", timeout: 5000 });
      assert(await sail.isEnabled(), "expected the ship to be free to sail");
      // The save goes out shortly after the choice.
      await page.waitForTimeout(2500);
      await page.reload({ waitUntil: "networkidle" });
      await atStep(page, "The Sea Chart").waitFor({ timeout: 30_000 });
      assertEqual(await choices.count(), 0, "expected the choice to be kept");
    } finally {
      await context.close();
    }
  });

  await test("the Prince hands a curio over instead of taking one", async () => {
    const game = voyageOf("fallen_prince");
    dealCurioOffer(game, []);
    const { context, page } = await sailing(baseUrl, "Prince", game);
    try {
      const tray = page.locator("[data-draft]");
      await tray.first().waitFor({ timeout: 30_000 });
      assertEqual(await tray.count(), 4, "expected all four on the tray");
      await tray.first().click();
      await page.getByRole("button", { name: /^Hand over / }).click();
      await tray.first().waitFor({ state: "detached", timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  await test("the Minister's Burden tooltips explain that the effects persist", async () => {
    const { context, page } = await sailing(
      baseUrl,
      "Minister",
      voyageOf("exiled_minister"),
    );
    try {
      await page.locator(".pm-menu").waitFor({ timeout: 30_000 });
      await fromMenu(page, "Hold");
      const effects = page.locator(".pm-effect-list").first();
      for (const [name, percent] of [
        ["Under Watch", 25],
        ["Owed a Favor", 20],
      ] as const) {
        await effects.getByText(name, { exact: true }).hover();
        const tooltip = page.locator('[data-slot="tooltip-content"]').filter({
          hasText: `Every Assessment demands ${percent}% more`,
        });
        await tooltip.waitFor({ state: "visible", timeout: 5_000 });
        assert(
          (await tooltip.textContent())?.includes("Temple rite or a Tiding") ===
            true,
          "the tooltip names both ways to lift the Burden",
        );
        await page.keyboard.press("Escape");
        await tooltip.waitFor({ state: "detached", timeout: 5_000 });
      }
    } finally {
      await context.close();
    }
  });

  await test("the Wind Keeper sees both boons in effect", async () => {
    const game = voyageOf("wind_keeper");
    game.money = 300;
    const draft = () => {
      startBoonDrafting(game, []);
      const pick = game.boonChoices.find((b) => !b.modifiers.instant_gold)!;
      selectBoon(game, ctx, pick.id, []);
      return pick.name;
    };
    const first = draft();
    game.phase = 4;
    skipUpgrade(game, [], ctx);
    const second = draft();
    const { context, page } = await sailing(baseUrl, "Keeper", game);
    try {
      await page.locator(".pm-menu").waitFor({ timeout: 30_000 });
      await fromMenu(page, "Hold");
      const effects = page.locator(".pm-effect-list").first();
      await effects.waitFor({ timeout: 5000 });
      const text = (await effects.textContent()) ?? "";
      assert(text.includes(first), `expected ${first} to blow on`);
      assert(text.includes(second), `expected ${second} beside it`);
      assert(text.includes("from last round"), "expected the older one marked");
    } finally {
      await context.close();
    }
  });
}
