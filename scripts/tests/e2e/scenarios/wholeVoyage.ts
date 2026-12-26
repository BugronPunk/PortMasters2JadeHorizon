import type { Page } from "playwright";
import Database from "better-sqlite3";
import type { CaptainLegacySummary } from "../../../../src/lib/game/legacy";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";
import { suite, test, assert, assertEqual } from "../harness";

type Passage = "solo" | "classic" | "horizon" | "daily" | "fleet";

// Two reproducible Fair Winds deals. Match a finished lot to a buyer,
// keep the proceeds for escorts and bills, and take Emergency Loan when
// offered. Both ships start with the ordinary 100 Gold and founding cargo.
const classicCrew = [
  {
    id: "cclassiccrew0000000002680",
    trades: [
      {
        round: 1,
        lot: 3,
        order: 2,
        goods: "Sachet ×1",
        cost: 95,
        reward: 118,
        vat: 3,
      },
      {
        round: 2,
        lot: 2,
        order: 3,
        goods: "Cotton Clothes ×2",
        cost: 100,
        reward: 126,
        vat: 2,
      },
      {
        round: 3,
        lot: 1,
        order: 5,
        goods: "Linen Clothes ×2",
        cost: 60,
        reward: 78,
        vat: 2,
      },
    ],
  },
  {
    id: "cclassiccrew0000000000057",
    trades: [
      {
        round: 1,
        lot: 3,
        order: 5,
        goods: "Cotton Clothes ×2",
        cost: 100,
        reward: 128,
        vat: 2,
      },
      {
        round: 3,
        lot: 1,
        order: 1,
        goods: "Linen Clothes ×2",
        cost: 60,
        reward: 78,
        vat: 2,
      },
    ],
  },
];
type ClassicCaptain = (typeof classicCrew)[number];

// The room and user IDs are the only seed inputs we need to fix. Do this
// before the browsers connect, without writing a save or a Legacy row.
function seedClassic(dbPath: string, roomId: string, crew: TestClient[]) {
  const id = "cclassicpassage0000000000";
  const db = new Database(dbPath, { fileMustExist: true });
  try {
    db.pragma("foreign_keys = ON");
    db.transaction(() => {
      const rename = db.prepare("UPDATE User SET id = ? WHERE id = ?");
      crew.forEach((c, i) => {
        assertEqual(
          rename.run(classicCrew[i].id, c.user!.id).changes,
          1,
          "seed captain",
        );
      });
      assertEqual(
        db.prepare("UPDATE Room SET id = ? WHERE id = ?").run(id, roomId)
          .changes,
        1,
        "seed harbor",
      );
      assertEqual(
        db.pragma("foreign_key_check").length,
        0,
        "sessions and seats followed their IDs",
      );
    })();
  } finally {
    db.close();
  }
  return id;
}

// No freight modifiers apply to these one- and two-item deliveries.
// The 5 Gold minimum applies, and Fair Winds converts Reputation 1:1.
const profit = (trade: ClassicCaptain["trades"][number]) =>
  trade.reward - trade.vat - 5;

async function classicRecord(
  client: TestClient,
  captain: ClassicCaptain,
  gold: number,
) {
  const xp = captain.trades.reduce((total, trade) => total + profit(trade), 0);
  // Level 2 costs 100 XP, level 3 another 200. One captain lands on 300.
  const level = xp >= 300 ? 3 : 2;
  const { legacy } = await client.get<{ legacy: CaptainLegacySummary }>(
    "/api/legacy",
  );
  assertEqual(
    legacy.renownXP,
    xp,
    "Fair Winds pays the sum of the net deliveries once",
  );
  assertEqual(legacy.renownLevel, level, "earned Renown level");
  assertEqual(legacy.voyagesCompleted, 1, "one voyage credited");
  assertEqual(
    legacy.seaMasterCrowns,
    Number(xp === 300),
    "only the higher score wins",
  );
  const { voyages } = await client.getAlmanac();
  assertEqual(voyages.length, 1, "one Almanac record");
  const [record] = voyages;
  assertEqual(record.mode, "classic", "recorded mode");
  assertEqual(record.outcome, "completed", "both ships survived");
  assertEqual(record.rounds, 8, "all Fair Winds rounds");
  assertEqual(record.reputation, xp, "recorded Reputation");
  assertEqual(record.gold, gold, "recorded purse after final expenses");
  return { level, xp, recordId: record.id };
}

export async function sail(
  page: Page,
  mode: Passage,
  captain?: ClassicCaptain,
) {
  const stage = page.locator("[data-step]");
  const forward = page.locator(".pm-quay-act button.pm-forward");
  const locale = await page.locator("html").getAttribute("lang");
  assertEqual(locale, mode === "solo" ? "zh-CN" : "en", "voyage language");
  const visited = new Set<string>();
  let gold = 100;
  let reputation = 0;
  page.setDefaultTimeout(12_000);
  for (;;) {
    const step = await stage.getAttribute("data-step");
    assert(!!step && !visited.has(step), `unexpected repeat of ${step}`);
    visited.add(step);
    // These fixtures use captain and room names in their selected language.
    const copy = await stage.innerText();
    const leak =
      locale === "en"
        ? copy.match(/\p{Script=Han}+/u)
        : copy
            .replace(/\b(?:Ctrl|Enter|Esc|[IVX]+)\b/g, "")
            .match(/[a-z]{2,}/i);
    assert(!leak, `${locale} ${step}: unexpected text ${leak?.[0]}`);
    const [phase, round] = step.split(":");
    const deal = captain?.trades.find((t) => t.round === Number(round));
    if (captain) {
      const vitals = page.locator(".pm-mast-purse .pm-vital-value");
      assertEqual(
        await vitals.first().textContent(),
        String(gold),
        `${step} Gold`,
      );
      assertEqual(
        await vitals.nth(1).textContent(),
        String(reputation),
        `${step} Reputation`,
      );
    }
    if (mode === "fleet" && phase === "bankruptcy") {
      // Bankruptcy can be temporary. A captain returns when the fleet
      // reaches the next leg, or sees the shared result at the end.
      await page
        .locator(
          '[data-fleet-ended], [data-step]:not([data-step^="bankruptcy:"])',
        )
        .first()
        .waitFor({ timeout: 90_000 });
      if (
        await page
          .locator('[data-step]:not([data-step^="bankruptcy:"])')
          .count()
      )
        continue;
    }
    if (phase === "bankruptcy" || phase === "endgame") {
      if (captain)
        assertEqual(phase, "endgame", "completed the Classic voyage");
      assert(visited.has("3:1"), "reached Settlement before the ending");
      assertEqual(visited.has("chart:1"), mode !== "classic", "Sea Chart");
      assertEqual(
        visited.has("barter:1"),
        mode !== "daily" && mode !== "solo",
        "Barter",
      );
      console.log(
        `    ${mode}, ${visited.size} steps, ${phase} on round ${round}`,
      );
      return phase;
    }
    const pick = async (selector: string) => {
      const opt = page.locator(selector).first();
      if (await opt.isVisible()) await opt.click();
    };
    try {
      if (phase === "chart") {
        await pick("[data-terms-choice]");
        await pick('.pm-port:not([aria-disabled="true"])');
        await pick("[data-tiding-choice]:enabled");
      } else if (phase === "5" || phase === "curio_draft") {
        const loan = page
          .locator("[data-draft]:enabled")
          .filter({ hasText: "Emergency Loan" });
        if (captain && (await loan.isVisible())) {
          await loan.click();
          gold += 40;
        } else if (captain) {
          await page
            .locator("[data-draft]:enabled")
            .filter({ hasNotText: "Merchant's Charm" })
            .first()
            .click();
        } else await pick("[data-draft]:enabled");
      } else if (phase === "1" && deal) {
        const lot = page.locator(".pm-lot").nth(deal.lot);
        await lot.getByText(deal.goods, { exact: true }).click();
        assert(
          (await forward.innerText()).includes(`Buy 1 lot, ${deal.cost} Gold`),
          "purchase quote",
        );
        gold -= deal.cost;
      } else if (phase === "2" && deal) {
        const order = page.locator(".pm-order").nth(deal.order);
        await order.getByText(deal.goods, { exact: true }).click();
        assert(
          (await forward.innerText()).includes(
            `Deliver 1 order, +${profit(deal)}`,
          ),
          "delivery quote",
        );
        gold += profit(deal);
        reputation += profit(deal);
      } else if (phase === "2" && mode !== "solo" && !captain) {
        await pick('.pm-order:not([aria-disabled="true"])');
      } else if (phase === "3") {
        const escort = page.locator('[data-raid="escort"]');
        if (await escort.isEnabled()) await escort.click();
        else await page.locator('[data-raid="sail"]').click();
        await forward.click();
        await page.locator(".pm-settle").waitFor();
        // 10% escort, then 15 maintenance. Every trade earns less than
        // 10 Gold after purchases and upkeep, so income tax rounds to zero.
        if (captain) gold -= Math.floor(gold / 10) + 15;
      }
      await forward.click();
      await page
        .locator(`[data-step="${step}"]`)
        .waitFor({ state: "detached" });
    } catch (error) {
      throw new Error(
        `${mode} stalled at ${step} with "${await forward.allTextContents()}". ${error}`,
      );
    }
  }
}

export async function playVoyage(
  baseUrl: string,
  mode: Exclude<Passage, "solo">,
  dbPath?: string,
) {
  suite(`E2E: ${mode} through the final standings`);
  if (mode === "classic") {
    assert(!!dbPath, "Classic needs the isolated test database");
    await test("a lost profile response on immediate restart preserves the newly earned stake", async () => {
      const crew = await Promise.all(
        ["Lin", "Yue"].map(async (name) => {
          const client = new TestClient(baseUrl);
          await client.register(uniqueUsername("stake"), "testpass123", name);
          return client;
        }),
      );
      const { room } = await crew[0].createRoom({
        name: "Fresh Stake",
        difficulty: "fair_winds",
        mode,
      });
      await crew[1].joinRoomByCode(room.code);
      // Start at the last Shipyard. Both captains can gain two levels on
      // departure, with no interim reload to update their initial level.
      const db = new Database(dbPath, { fileMustExist: true });
      try {
        db.prepare(
          "UPDATE Room SET currentPhase='4', currentRound=8, started=1 WHERE id=?",
        ).run(room.id);
      } finally {
        db.close();
      }
      const game = createInitialGameState();
      game.phase = 4;
      game.currentRound = 8;
      game.score = 300;
      await Promise.all(crew.map((c) => c.putGameState(room.id, game)));
      const tabs = await Promise.all(
        crew.map((c) => openAuthedPage(baseUrl, c)),
      );
      try {
        const [host, mate] = tabs.map((t) => t.page);
        const forward = (page: Page) =>
          page.locator(".pm-quay-act button.pm-forward").click();
        await Promise.all(
          tabs.map(async ({ page }) => {
            await forward(page);
            await page
              .locator(".pm-legacy")
              .getByText("+300 Renown XP", { exact: true })
              .waitFor();
          }),
        );
        let interrupted = false;
        await mate.route(
          "**/api/legacy",
          (route) => {
            interrupted = true;
            return route.fulfill({
              status: 503,
              json: { error: "Profile unavailable" },
            });
          },
          { times: 1 },
        );
        await forward(host);
        await host
          .getByRole("button", { name: "Restart for Everyone" })
          .click();
        await Promise.all(
          tabs.map(async ({ page }) => {
            await page.locator('[data-step="0:1"]').waitFor();
            assertEqual(
              await page.locator(".pm-vital-value").first().textContent(),
              "106",
              "level 3 starting purse",
            );
          }),
        );
        assert(interrupted, "failed the mate's restart lookup");
        await host.getByRole("button", { name: /^Set sail with 2/ }).click();
        await mate.locator('[data-step="5:1"]').waitFor();
        await mate.locator("[data-draft]:enabled").first().click();
        await forward(mate);
        await mate.getByText("1/2 ready", { exact: true }).first().waitFor();
        const saved = JSON.parse(
          (await crew[1].getGameState(room.id)).state!,
        ) as GameState;
        assertEqual(saved.voyageEpoch, 1, "new voyage saved");
        assertEqual(saved.renownLevel, 3, "new unlocks saved");
        assertEqual(saved.money, 106, "new bonus saved");
      } finally {
        await Promise.all(tabs.map((t) => t.context.close()));
      }
    });
  }
  await test("each captain sees the same result after the last bills and a reload", async () => {
    const host = new TestClient(baseUrl);
    await host.register(uniqueUsername("passage"), "testpass123", "Ling");
    const daily = mode === "daily";
    const { room } = daily
      ? await host.startDaily()
      : await host.createRoom({
          name: "Long Passage",
          difficulty: "fair_winds",
          mode: mode === "classic" ? "classic" : "horizon",
          sharedChart: mode !== "classic",
        });
    const crew = [host];
    if (!daily) {
      const mate = new TestClient(baseUrl);
      await mate.register(uniqueUsername("mate"), "testpass123", "Yun");
      await mate.joinRoomByCode(room.code);
      crew.push(mate);
    }
    if (mode === "classic") {
      assert(!!dbPath, "Classic needs the isolated test database");
      room.id = seedClassic(dbPath, room.id, crew);
    }
    const sessions = await Promise.all(
      crew.map((c) => openAuthedPage(baseUrl, c)),
    );
    try {
      const first = sessions[0].page;
      if (mode === "fleet") {
        await first.locator('[data-fleet="charter"]').click();
        for (const { page } of sessions)
          await page.locator('[data-fleet="chartered"]').waitFor();
      }
      if (!daily)
        await first.getByRole("button", { name: /^Set sail with 2/ }).click();
      await Promise.all(
        sessions.map(async ({ page }, i) => {
          await page.locator('[data-step]:not([data-step^="0:"])').waitFor();
          return sail(
            page,
            mode,
            mode === "classic" ? classicCrew[i] : undefined,
          );
        }),
      );
      const fleetOutcome = async (page: Page) =>
        page.locator("[data-fleet-ended]").getAttribute("data-fleet-ended");
      // The personal phases can differ when just one ship is laid up.
      const outcome = mode === "fleet" ? await fleetOutcome(first) : null;
      if (mode === "fleet")
        assert(
          outcome === "completed" || outcome === "lost_at_sea",
          "Fair Winds ends without a commendation when no Tribute is funded",
        );
      const ranks = await Promise.all(
        sessions.map(async ({ page }, i) => {
          if (mode === "fleet")
            assertEqual(
              await fleetOutcome(page),
              outcome,
              "shared Fleet outcome",
            );
          const rows = page.locator(".pm-standings li");
          await rows.first().waitFor();
          assertEqual(await rows.count(), crew.length, "full final roster");
          const standings = await rows.allTextContents();
          const xp = async () => {
            const { legacy } = await crew[i].get<{
              legacy: { renownXP: number };
            }>("/api/legacy");
            return legacy.renownXP;
          };
          const paid = await xp();
          const checkClassic = async () => {
            const saved = JSON.parse(
              (await crew[i].getGameState(room.id)).state!,
            ) as GameState;
            assertEqual(
              saved.totalOrdersCompleted,
              classicCrew[i].trades.length,
              "all tickets delivered once",
            );
            assertEqual(
              saved.money,
              Number(
                await page.locator(".pm-vital-value").first().textContent(),
              ),
              "saved final Gold",
            );
            assertEqual(saved.score, paid, "saved Reputation paid in full");
            const result = await classicRecord(
              crew[i],
              classicCrew[i],
              saved.money,
            );
            await page
              .locator(".pm-legacy")
              .getByText(`+${result.xp} Renown XP`, { exact: true })
              .waitFor();
            return result;
          };
          const record = mode === "classic" ? await checkClassic() : null;
          await page.reload({ waitUntil: "networkidle" });
          await rows.first().waitFor();
          if (mode === "fleet")
            assertEqual(
              await fleetOutcome(page),
              outcome,
              "restored Fleet outcome",
            );
          assertEqual(
            (await rows.allTextContents()).join(),
            standings.join(),
            "restored standings",
          );
          assertEqual(await xp(), paid, "unchanged XP on reload");
          if (record)
            assertEqual(
              (await checkClassic()).recordId,
              record.recordId,
              "same voyage after reload",
            );
          return { standings: standings.join(), record };
        }),
      );
      if (!daily)
        assertEqual(
          ranks[0].standings,
          ranks[1].standings,
          "identical standings",
        );
      else assert((await host.getDaily()).completed, "Daily attempt closed");
      if (mode === "classic") {
        await first.locator(".pm-quay-act button.pm-forward").click();
        await first
          .getByRole("button", { name: "Restart for Everyone" })
          .click();
        await Promise.all(
          sessions.map(async ({ page }, i) => {
            const { level, xp } = ranks[i].record!;
            const stake = 100 + 3 * (level - 1);
            await page.locator('[data-step="0:1"]').waitFor();
            const vitals = page.locator(".pm-mast-purse .pm-vital-value");
            assertEqual(
              await vitals.first().textContent(),
              String(stake),
              "new level sets the starting purse",
            );
            assertEqual(
              await vitals.nth(1).textContent(),
              "0",
              "new voyage clears Reputation",
            );
            assertEqual(
              await page.locator(".pm-standings").count(),
              0,
              "old standings cleared",
            );
            console.log(
              `    Classic captain ${i + 1}: ${xp} XP, level ${level}, restarted with ${stake} Gold`,
            );
          }),
        );
      }
    } finally {
      await Promise.all(sessions.map(({ context }) => context.close()));
    }
  });
}
