import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "@radix-ui/react-tooltip";
import {
  forcedPaymentLabel,
  Settlement,
} from "../../src/components/portmasters/game/phases/Settlement";
import { WorkerMgmt } from "../../src/components/portmasters/game/phases/WorkerMgmt";
import { HoldPanel } from "../../src/components/portmasters/game/HoldPanel";
import { guideText, tutorialSteps } from "../../src/lib/game/manual";
import {
  applyFleetRoleEffects,
  createFleetState,
  fleetRoleEffects,
  placeFleetOrder,
  planFleetSettlement,
  withFleetVerdict,
} from "../../src/lib/game/fleet";
import {
  suite,
  test,
  assert,
  assertEqual,
  summary,
  english,
  seedBaseWhere,
} from "./harness";
import {
  createInitialGameState,
  normalizeWorkerRoster,
  type GameState,
} from "../../src/lib/game/types";
import {
  applyBoon,
  batchSize,
  fireWorker,
  payWages,
  payMaintenance,
  finishSettlement,
  maintenanceDue,
  hireQuote,
  hireWorker,
  assignTask,
  completePhase2,
  skipUpgrade,
  getHireCost,
} from "../../src/lib/game/engine";
import {
  BOONS,
  CURIOS,
  WAGES,
  MODULES,
  MODULES_TIER0,
  WORKER_TYPES,
  RECIPES,
} from "../../src/lib/game/constants";

function crewed(count: number, type = "weaver"): GameState {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.phase = "worker_mgmt";
  g.money = 1000;
  for (let i = 0; i < count; i++) hireWorker(g, type, logs);
  return g;
}

suite("fireWorker");

test("dismissing a worker charges severance and shrinks the roster", () => {
  const g = crewed(2);
  const logs: LogLine[] = [];
  const before = g.money;
  fireWorker(g, "weaver", 0, logs);
  assertEqual(g.workers.weaver.length, 1, "the roster should lose one weaver");
  assertEqual(
    g.money,
    before - WAGES.weaver,
    "severance of one round's wage should be charged",
  );
});

test("an out of range index is ignored, charging nothing", () => {
  const g = crewed(1);
  const logs: LogLine[] = [];
  const before = g.money;
  fireWorker(g, "weaver", 5, logs);
  fireWorker(g, "weaver", -1, logs);
  assertEqual(g.workers.weaver.length, 1, "the roster must be untouched");
  assertEqual(g.money, before, "no severance may be charged for a bad index");
});

test("an unknown artisan type is ignored rather than throwing", () => {
  const g = crewed(1);
  const logs: LogLine[] = [];
  const before = g.money;
  fireWorker(g, "not_a_real_artisan", 0, logs);
  assertEqual(g.money, before, "an unknown type must cost nothing");
  assertEqual(g.workers.weaver.length, 1, "and must not touch another roster");
});

test("a captain who cannot afford severance keeps the worker", () => {
  const g = crewed(1);
  const logs: LogLine[] = [];
  g.money = WAGES.weaver - 1;
  fireWorker(g, "weaver", 0, logs);
  assertEqual(
    g.workers.weaver.length,
    1,
    "the worker must stay on the roster when severance is unaffordable",
  );
  assertEqual(g.money, WAGES.weaver - 1, "and no Gold may be taken");
});

test("dismissing the right index removes that worker, not simply the last one", () => {
  const g = crewed(3);
  const logs: LogLine[] = [];
  // Tag each worker so the removal is identifiable.
  g.workers.weaver[0].task = "first";
  g.workers.weaver[1].task = "second";
  g.workers.weaver[2].task = "third";
  fireWorker(g, "weaver", 1, logs);
  assertEqual(g.workers.weaver.length, 2, "one worker should be gone");
  assertEqual(g.workers.weaver[0].task, "first", "the first should remain");
  assertEqual(
    g.workers.weaver[1].task,
    "third",
    "the third should have shifted down into the freed slot",
  );
});

test("severance today is priced from the raw wage table, not getHireCost", () => {
  // Documents a real inconsistency rather than asserting it is correct.
  // Artisan's Workshop raises wages 20%, so getHireCost diverges from
  // WAGES while this module is equipped; hireWorker and payWages follow
  // getHireCost, fireWorker does not. Pinned so a refactor cannot quietly
  // change which one severance uses.
  const g = crewed(1);
  const logs: LogLine[] = [];
  const workshop = MODULES_TIER0.find((m) => m.id === "artisans_workshop")!;
  g.equippedModules.push(workshop);

  const viaHireCost = getHireCost(g, "weaver");
  assert(
    viaHireCost !== WAGES.weaver,
    "setup: Artisan's Workshop should make getHireCost differ from the raw wage",
  );

  const before = g.money;
  fireWorker(g, "weaver", 0, logs);
  assertEqual(
    before - g.money,
    WAGES.weaver,
    "severance currently follows the raw WAGES table",
  );
});

suite("payWages");

test("an empty roster is free and never reports bankruptcy", () => {
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  const before = g.money;
  assertEqual(payWages(g, logs), true, "no artisans means nothing to pay");
  assertEqual(g.money, before, "and no Gold should move");
});

test("all Crew effect subsets and trade rosters quote and pay the same wages", () => {
  // Seven binary effects and seven trades aboard. One hand per trade.
  // Check the price of an additional hire even when their trade is absent.
  const wages = {
    weaver: 8,
    master: 12,
    sachet_maker: 20,
    coppersmith: 12,
    potter: 14,
    perfumer: 18,
    jeweler: 24,
  };
  const trades = Object.keys(wages) as (keyof typeof wages)[];
  const effects = [
    "artisans_workshop",
    "family_quarters",
    "rice_wine_cask",
    "foremans_whistle",
    "incense_clock",
    "master_apprentice",
    "artisan_inspiration",
  ];
  for (let mask = 0; mask < 2 ** effects.length; mask++) {
    const on = effects.filter((_, bit) => mask & (1 << bit));
    const has = (id: string) => on.includes(id);
    const expectedWage = (base: number, count: number) => {
      let due = has("master_apprentice") ? base / 2 : base;
      if (has("artisans_workshop")) due = Math.floor((due * 6) / 5);
      if (on.length >= 2) due = Math.floor((due * 9) / 10);
      if (has("rice_wine_cask")) due -= 2;
      if (has("family_quarters")) due -= Math.min(count, 4);
      return Math.max(due, 0);
    };
    const g = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "horizon",
      origin: "wind_keeper",
    });
    g.currentRound = 10;
    g.phase = "worker_mgmt";
    g.shipLevel = 2;
    g.equippedModules = MODULES.filter((m) => has(m.id));
    g.curios = CURIOS.filter((c) => has(c.id)).map((c) => c.id);
    const boons = BOONS.filter((b) => has(b.id));
    for (const boon of boons) {
      g.windBoonId = g.activeBoonId;
      applyBoon(g, boon, []);
    }
    for (let roster = 0; roster < 2 ** trades.length; roster++) {
      g.money = 1000;
      g.roundCosts = g.workerWages = 0;
      const present = trades.filter((_, bit) => roster & (1 << bit));
      for (const trade of trades) {
        g.workers[trade] = present.includes(trade)
          ? [{ task: null, producedCount: 0, isSkilled: false }]
          : [];
      }
      let bill = 0;
      for (const trade of trades) {
        const aboard = present.includes(trade);
        const wage = expectedWage(
          wages[trade],
          present.length + (aboard ? 0 : 1),
        );
        assertEqual(
          hireQuote(g, trade),
          wage,
          `quote ${trade} ${mask}/${roster}`,
        );
        if (aboard) bill += wage;
      }
      g.phase = 3;
      payWages(g, []);
      assertEqual(g.money, 1000 - bill, `purse ${mask}/${roster}`);
      assertEqual(g.workerWages, bill, `ledger ${mask}/${roster}`);
      g.phase = "worker_mgmt";
    }
  }
});

test("wages are billed per artisan and recorded in the round's cost ledger", () => {
  const g = crewed(3);
  const logs: LogLine[] = [];
  const rate = getHireCost(g, "weaver");
  const before = g.money;

  assertEqual(payWages(g, logs), true, "an affordable payroll should succeed");
  assertEqual(
    before - g.money,
    rate * 3,
    "three weavers should cost three times the rate",
  );
  assertEqual(
    g.workerWages,
    rate * 3,
    "the wage total should land in the voyage's wage ledger",
  );
  assertEqual(g.roundCosts, rate * 3, "and in this round's cost ledger");
});

test("one artisan is billed in the singular", () => {
  const g = crewed(1);
  const logs: LogLine[] = [];
  payWages(g, logs);
  assert(
    english(logs).includes(
      `💰 Paid wages for 1 Weaver: ${getHireCost(g, "weaver")} Gold`,
    ),
    "a lone weaver must not be logged as Weavers",
  );
});

test("a mixed roster bills every artisan type, not just the first", () => {
  const g = crewed(2, "weaver");
  const logs: LogLine[] = [];
  hireWorker(g, "master", logs);
  logs.length = 0;

  const expected = getHireCost(g, "weaver") * 2 + getHireCost(g, "master") * 1;
  const before = g.money;
  assertEqual(payWages(g, logs), true, "the payroll should be affordable");
  assertEqual(
    before - g.money,
    expected,
    "weavers and masters should both be billed",
  );
});

test("a payroll the captain cannot cover reports bankruptcy and takes nothing", () => {
  const g = crewed(2);
  const logs: LogLine[] = [];
  const due = getHireCost(g, "weaver") * 2;
  g.money = due - 1;

  assertEqual(
    payWages(g, logs),
    "bankruptcy",
    "an unaffordable payroll must report bankruptcy",
  );
  assertEqual(
    g.money,
    due - 1,
    "a failed payroll must not partially drain the purse",
  );
  assertEqual(
    g.workerWages,
    0,
    "and must not record wages it never actually paid",
  );
});

test("forced settlement quotes only what the bills will take in both languages", () => {
  // A Weaver needs 8 Gold in full before any of the 15 Gold upkeep is paid.
  for (const [purse, paid] of [
    [5, 0],
    [-5, 0],
    [0, 0],
    [7, 0],
    [8, 8],
    [22, 22],
  ]) {
    const g = createInitialGameState(0, 1, 0, "fair_winds", {
      mode: "horizon",
      solo: true,
    });
    g.phase = "worker_mgmt";
    hireWorker(g, "weaver", []);
    g.phase = 3;
    g.pirateAttackResolved = true;
    g.money = purse;
    const en = forcedPaymentLabel(purse, 8, 23, "en");
    const zh = forcedPaymentLabel(purse, 8, 23, "zh");
    finishSettlement(g, []);
    assertEqual(g.outcome, "bankrupt", `short with ${purse} Gold`);
    assertEqual(purse - g.money, paid, "amount collected");
    assertEqual(g.workerWages + g.maintenanceCosts, paid, "amount recorded");
    assertEqual(en, `Force Pay, ${paid} of 23`, "English payment");
    assertEqual(zh, `强制支付，${paid} / 23`, "Chinese payment");
  }
});

test("exactly enough Gold pays in full rather than tipping into bankruptcy", () => {
  const g = crewed(2);
  const logs: LogLine[] = [];
  const due = getHireCost(g, "weaver") * 2;
  g.money = due;

  assertEqual(payWages(g, logs), true, "an exact balance should still pay");
  assertEqual(g.money, 0, "the purse should be emptied exactly");
});

suite("payMaintenance");

test("an empty purse still says why the voyage ends", () => {
  // The usual way to arrive here is a raid that took every coin this round.
  const g = createInitialGameState();
  const logs: LogLine[] = [];
  g.money = 0;
  const due = maintenanceDue(g);

  assertEqual(
    payMaintenance(g, logs),
    "bankruptcy",
    "nothing to pay with is bankruptcy",
  );
  assert(
    english(logs).includes(
      `⚠️ No Gold left to pay the Ship Maintenance Fee of ${due} Gold`,
    ),
    "the log must name the fee that could not be paid",
  );

  const settled = createInitialGameState();
  settled.phase = 3;
  settled.money = 0;
  const ledger: LogLine[] = [];
  finishSettlement(settled, ledger);
  assert(
    english(ledger).includes("⚠️ Funds depleted! Cannot continue sailing…"),
    "the settlement then closes the voyage with its reason",
  );
});

suite("workshop continuity");

const noop = () => {};
const phaseSync = {
  waiting: false,
  ready: null,
  readyCount: 0,
  requiredCount: 0,
  markReady: noop,
  cancelReady: noop,
  restartVoyage: noop,
  startGame: noop,
  startError: null,
};

function workshop(game: GameState) {
  return renderToStaticMarkup(
    createElement(
      Provider,
      null,
      createElement(WorkerMgmt, {
        game,
        act: noop,
        members: [],
        ctx: { seedBase: "workers" },
        phaseSync,
      }),
    ),
  );
}

test("late roster actions cannot change wages or spend severance outside the workshops", () => {
  const g = crewed(1);
  for (const phase of [
    0,
    "chart",
    5,
    1,
    "barter",
    2,
    3,
    4,
    "curio_draft",
    "module_draft",
    "module_swap",
    "bankruptcy",
    "endgame",
  ] as const) {
    g.phase = phase;
    g.gameOver = phase === "bankruptcy" || phase === "endgame";
    const before = JSON.stringify(g);
    hireWorker(g, "master", []);
    fireWorker(g, "weaver", 0, []);
    assignTask(g, "weaver", "Linen Clothes", []);
    assertEqual(
      JSON.stringify(g) === before,
      true,
      `no roster change during ${phase}`,
    );
  }
});

test("damaged roster entries do not crash settlement or erase a valid queued task", () => {
  const g = crewed(1);
  assignTask(g, "weaver", "Linen Clothes", []);
  g.workers = normalizeWorkerRoster({
    weaver: [
      null,
      ...g.workers.weaver,
      { task: "Pearl String", isSkilled: false, producedCount: -1 },
    ],
    master: [{ task: "Cotton Clothes", isSkilled: true, producedCount: 3 }],
  });
  g.phase = 2;
  completePhase2(g, []);
  assertEqual(
    g.workers.weaver.length,
    2,
    "only the invalid record was removed",
  );
  assertEqual(g.inventory["Linen Clothes"], 1, "the first worker finished");
  assertEqual(
    g.inventory["Cotton Clothes"],
    2,
    "the Master's inherited recipe survived",
  );
  assertEqual(g.inventory["Pearl String"], 0, "no output from an invalid task");
  assertEqual(g.workers.weaver[1].producedCount, 0, "no negative progress");
});

test("the workshop distinguishes each next batch from items already on the way", () => {
  const g = crewed(2);
  g.workers.weaver[0].isSkilled = true;
  g.inventory.Hemp = 4;
  assignTask(g, "weaver", "Linen Clothes", []);
  const linen = () =>
    workshop(g).split('data-good="Linen Clothes"')[1].split("</button>")[0];
  const first = linen();
  assert(first.includes("2 on the way"), "first batch total");
  assert(first.includes("Next batch makes 1"), "the other Weaver makes one");
  hireWorker(g, "weaver", []);
  assignTask(g, "weaver", "Linen Clothes", []);
  const second = linen();
  assert(second.includes("3 on the way"), "queued batches total");
  assert(
    second.includes("Needs 2 more Hemp"),
    "shortage remains visible with a queued batch",
  );
});

test("new hire preview counts skill and bonuses, with doubling only at the kiln", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  g.phase = "worker_mgmt";
  g.currentRound = 5;
  g.curios = ["glaziers_seal"];
  g.modifierFlags.kiln_double_chance = 0.5;
  g.equippedModules = MODULES.filter((m) => m.id === "artisans_workshop");
  const html = workshop(g);
  assert(html.includes("New hire makes 3"), "skilled Potter and Workshop");
  assertEqual(
    html.split("50% chance to double each batch").length - 1,
    2,
    "both kiln goods",
  );
});

test("the Hold and promotion log describe skill without overriding bonuses", () => {
  const game = crewed(1);
  game.solo = true;
  game.equippedModules = MODULES.filter((m) => m.id === "artisans_workshop");
  assignTask(game, "weaver", "Linen Clothes", []);
  game.phase = 2;
  const logs: LogLine[] = [];
  completePhase2(game, logs);
  const promotion = logs.find((l) => l.key === "workers.promoted")!;
  assert(
    renderLog(promotion, "en").includes("before bonuses"),
    "promotion explains base output",
  );
  assert(
    renderLog(promotion, "zh").includes("基础产量"),
    "Chinese promotion explains base output",
  );
  const hold = () =>
    renderToStaticMarkup(
      createElement(
        Provider,
        null,
        createElement(HoldPanel, {
          game,
          after: game,
          logs: [],
          tab: "hold",
          onTab: noop,
          onRepayLoan: noop,
          convoy: {
            ventures: [],
            locked: false,
            error: null,
            clearError: noop,
            post: noop,
            contribute: noop,
          },
          myUserId: "me",
          assessment: false,
          spread: true,
        }),
      ),
    );
  assert(hold().includes('data-item="Weaver"'), "one Weaver is singular");
  game.workers.weaver.push({ task: null, isSkilled: false, producedCount: 0 });
  const mixed = hold();
  assert(mixed.includes('data-item="Weavers"'), "two Weavers are plural");
  assert(
    mixed.includes("1 skilled, 3 per batch"),
    "a skilled Weaver with a Workshop makes three",
  );
  assert(
    mixed.includes("1 unskilled, 2 per batch"),
    "the unskilled Weaver beside them gets only the Workshop bonus",
  );
});

test("the tutorial and reference explain the gap between orders and production in both languages", () => {
  for (const mode of ["classic", "horizon"] as const)
    for (const locale of ["en", "zh"] as const) {
      const timing =
        locale === "zh"
          ? "本回合结算时入舱"
          : "arrive at this round's Settlement";
      assert(
        tutorialSteps("open_waters", mode, false, locale).some((step) =>
          step.content.includes(timing),
        ),
        `${locale} tutorial`,
      );
      assert(
        guideText("open_waters", mode, false, locale).includes(timing),
        `${locale} reference`,
      );
    }
});

test("a bad dismissal index never charges severance or removes a neighbor", () => {
  const g = crewed(2);
  for (const idx of [0.5, NaN]) fireWorker(g, "weaver", idx, []);
  assertEqual(g.workers.weaver.length, 2, "no artisan left");
  assertEqual(g.money, 1000, "no severance");
});

test("round and mode open each trade on its own charter", () => {
  for (const mode of ["classic", "horizon"] as const)
    for (const [difficulty, starts] of [
      ["fair_winds", mode === "classic" ? [1, 99, 99] : [1, 5, 99]],
      ["open_waters", mode === "classic" ? [1, 4, 8] : [1, 5, 9]],
      ["monsoon", mode === "classic" ? [1, 6, 11] : [1, 7, 13]],
    ] as const) {
      const g = createInitialGameState(0, 1, 0, difficulty, { mode });
      g.phase = "worker_mgmt";
      for (let r = 1; r <= g.maxRounds; r++) {
        g.currentRound = r;
        for (const w of WORKER_TYPES) {
          const before = g.workers[w.id].length;
          hireWorker(g, w.id, []);
          assertEqual(
            g.workers[w.id].length - before,
            +(r >= starts[w.tier]),
            `${mode} ${difficulty} round ${r} ${w.id}`,
          );
        }
      }
    }
});

test("only a qualified artisan can start each recipe, once per idle hand", () => {
  const allowed: Record<string, string[]> = {
    weaver: ["Linen Clothes", "Cotton Clothes"],
    master: ["Brocade", "Linen Clothes", "Cotton Clothes"],
    sachet_maker: ["Sachet"],
    potter: ["Celadon Ware"],
    coppersmith: ["Bronze Mirror"],
    perfumer: ["Foreign Balm"],
    jeweler: ["Pearl String"],
  };
  const materials: Record<string, Record<string, number>> = {
    "Linen Clothes": { Hemp: 2 },
    "Cotton Clothes": { Hemp: 2, Silk: 1 },
    Brocade: { Silk: 3 },
    Sachet: { Silk: 1, Tea: 2 },
    "Celadon Ware": { "Porcelain Clay": 3 },
    "Bronze Mirror": { "Copper Ore": 3 },
    "Foreign Balm": { Spices: 2, Silk: 1 },
    "Pearl String": { Pearls: 2, Silk: 1 },
  };
  for (const w of WORKER_TYPES)
    for (const good of Object.keys(RECIPES)) {
      const g = createInitialGameState(0, 1, 0, "open_waters");
      g.phase = "worker_mgmt";
      g.currentRound = 8;
      hireWorker(g, w.id, []);
      const expected = allowed[w.id].includes(good);
      for (const item of Object.keys(g.inventory)) g.inventory[item] = 0;
      Object.assign(g.inventory, materials[good]);
      if (expected) {
        for (const item of Object.keys(materials[good])) {
          g.inventory[item]--;
          const before = JSON.stringify(g);
          const logs: LogLine[] = [];
          assignTask(g, w.id, good, logs);
          assertEqual(logs[0]?.key, "workers.shortage", `missing ${item}`);
          assert(
            JSON.stringify(g) === before,
            `short on ${item}, takes nothing`,
          );
          g.inventory[item]++;
        }
      }
      assignTask(g, w.id, good, []);
      assignTask(g, w.id, good, []);
      assertEqual(
        g.workers[w.id][0].task,
        expected ? good : null,
        `${w.id} ${good}`,
      );
      for (const [name, amount] of Object.entries(materials[good]))
        assertEqual(
          g.inventory[name],
          expected ? 0 : amount,
          `${w.id} ${name}`,
        );
    }
});

test("zero wage hires stay available in debt, and an exact wage is only paid at Settlement", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  g.phase = "worker_mgmt";
  g.currentRound = 6;
  g.curios = ["rice_wine_cask"];
  g.equippedModules = MODULES.filter((m) => m.id === "family_quarters");
  applyBoon(
    g,
    BOONS.find((b) => b.id === "master_apprentice")!,
    [],
  );
  // Weaver: 8 halved, then 10% off, minus 2 for the cask and 1 for the new trade.
  g.money = -1;
  hireWorker(g, "weaver", []);
  assertEqual(g.workers.weaver.length, 1, "the Weaver is free");
  // Master: 12 halved, then 10% off, minus 2 for the cask and 2 for two trades.
  g.money = 0;
  assert(workshop(g).includes("Need 1 more Gold to hire"), "short by one");
  hireWorker(g, "master", []);
  assertEqual(g.workers.master.length, 0, "cannot yet afford a Master");
  g.money = 1;
  hireWorker(g, "master", []);
  assertEqual(g.money, 1, "no up-front fee");
  assertEqual(g.workers.master.length, 1, "exact affordability");
  payWages(g, []);
  assertEqual(g.money, 0, "two idle workers paid");
  assertEqual(g.workerWages, 1, "only the Master draws a wage");
});

test("all eight three-batch kiln outcomes survive reload, then the carried Crew bonus expires", () => {
  for (let mask = 0; mask < 8; mask++) {
    const g = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "horizon",
      origin: "wind_keeper",
    });
    g.currentRound = 6;
    g.phase = "worker_mgmt";
    g.money = 100;
    g.shipLevel = 2;
    g.equippedModules = MODULES.filter((m) =>
      ["artisans_workshop", "family_quarters"].includes(m.id),
    );
    const carried = BOONS.find((b) => b.id === "artisan_inspiration")!;
    g.windBoonId = carried.id;
    g.modifierFlags = carried.modifiers;
    applyBoon(
      g,
      BOONS.find((b) => b.id === "kiln_transmutation")!,
      [],
    );
    g.inventory["Porcelain Clay"] = 6;
    g.inventory["Copper Ore"] = 3;
    hireWorker(g, "weaver", []);
    hireWorker(g, "coppersmith", []);
    hireWorker(g, "potter", []);
    hireWorker(g, "potter", []);
    g.workers.potter[0].isSkilled = true;
    assignTask(g, "weaver", "Linen Clothes", []);
    assignTask(g, "potter", "Celadon Ware", []);
    assignTask(g, "potter", "Celadon Ware", []);
    assignTask(g, "coppersmith", "Bronze Mirror", []);
    g.phase = 2;
    // Only the smith and the two potters draw. The Weaver never spends a roll.
    const doubled = (draw: number) => !!(mask & (1 << draw));
    g.seedBase = seedBaseWhere(
      g,
      [0, 1, 2].map((draw) => ({
        stream: "kiln",
        draw,
        predicate: (roll: number) => roll < 0.5 === doubled(draw),
      })),
    );
    const saved: GameState = JSON.parse(JSON.stringify(g));
    saved.workers = normalizeWorkerRoster(saved.workers);
    completePhase2(g, []);
    completePhase2(saved, []);
    assertEqual(
      JSON.stringify(saved),
      JSON.stringify(g),
      "same production after reload",
    );
    // Inspiration, Workshop and Crew each add one before the kiln doubles.
    assertEqual(g.inventory["Linen Clothes"], 4, "ordinary cloth");
    assertEqual(g.inventory["Bronze Mirror"], doubled(0) ? 8 : 4, "forge");
    assertEqual(
      g.inventory["Celadon Ware"],
      (doubled(1) ? 10 : 5) + (doubled(2) ? 8 : 4),
      "kiln",
    );
    g.pirateAttackResolved = true;
    finishSettlement(g, []);
    assertEqual(
      g.workerWages,
      5 + 9 + 11 + 11,
      "workshop, Crew and three trades",
    );
    assertEqual(g.money, 46, "wages and 18 Gold maintenance");
    skipUpgrade(g, []);
    assertEqual(
      g.windBoonId,
      "kiln_transmutation",
      "only the new boon carries",
    );
    assertEqual(
      batchSize(g, g.workers.potter[1]),
      3,
      "promoted, Workshop remains, Crew capstone dark",
    );
  }
});

test("unknown or stale assignments leave the hold and queue alone", () => {
  const g = crewed(1);
  g.phase = "worker_mgmt";
  g.inventory.Hemp = 2;
  assignTask(g, "weaver", "missing", []);
  g.phase = 2;
  assignTask(g, "weaver", "Linen Clothes", []);
  assertEqual(g.inventory.Hemp, 2, "no materials taken");
  assertEqual(g.workers.weaver[0].task, null, "no task");
});

function ledger(game: GameState) {
  return renderToStaticMarkup(
    createElement(
      Provider,
      null,
      createElement(Settlement, {
        game,
        act: noop,
        members: [],
        myUserId: "me",
        aid: {
          requests: [],
          error: null,
          post: noop,
          cancel: noop,
          help: noop,
          repay: noop,
          clearError: noop,
        },
        backing: {
          loans: [],
          error: null,
          clearError: noop,
          offer: noop,
          redirect: noop,
        },
        phaseSync,
      }),
    ),
  );
}

function openStores(purse: number, treasury: number, cicada = false) {
  const fleet = createFleetState(
    "open_waters",
    [
      { userId: "c1", name: "Mate" },
      { userId: "me", name: "Weaver" },
    ],
    { c1: "quartermaster" },
  );
  assert(fleet.ok, "two sailing captains");
  const s = fleet.value;
  s.treasury = treasury;
  assert(placeFleetOrder(s, "c1", 2, "me").ok, "Open the Stores");
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  g.currentRound = 2;
  applyFleetRoleEffects(g, fleetRoleEffects(s, "me", 2)!);
  g.phase = "worker_mgmt";
  hireWorker(g, "weaver", []);
  g.phase = 3;
  g.pirateAttackResolved = true;
  g.money = purse;
  if (cicada) g.curios = ["jade_cicada"];
  const saves = new Map([
    ["me", g],
    ["c1", { ...g, money: 100 }],
  ]);
  const plan = planFleetSettlement(s, 2, saves, new Map());
  assert(plan !== null, "Treasury payment");
  const settle = withFleetVerdict(
    finishSettlement,
    JSON.parse(JSON.stringify(plan.verdict)),
    "me",
  );
  return { g, s, settle };
}

test("Open the Stores pays the crew even when the captain cannot cover the remaining wages", () => {
  for (const purse of [0, 2, 3]) {
    const { g, s, settle } = openStores(purse, 5);
    g.debts.push({
      id: "loan",
      amount: 10,
      counterpartyId: "c1",
      counterpartyName: "Mate",
    });
    settle(g, []);
    assertEqual(s.treasury, 0, "5 Gold left the Treasury");
    assertEqual(g.outcome, "bankrupt", "the captain cannot cover both bills");
    assertEqual(
      g.workerWages,
      purse < 3 ? 5 : 8,
      "Treasury funds went to wages",
    );
    assertEqual(
      g.roundCosts,
      g.workerWages,
      "the wage payment was recorded once",
    );
    assertEqual(
      g._pendingDebtSettlements?.[0].amount,
      purse < 3 ? purse : 0,
      "only personal Gold can repay the loan",
    );
    const saved = JSON.stringify(g);
    settle(g, []);
    assertEqual(
      JSON.stringify(g),
      saved,
      "no extra payment after a repeated advance",
    );
  }
});

test("the ledger waits for Open the Stores before promising a Cicada will be spent", () => {
  for (const purse of [17, 18]) {
    const { g, settle } = openStores(purse, 8, true);
    const html = ledger(JSON.parse(JSON.stringify(g)));
    assert(
      html.includes("Open the Stores"),
      "the Treasury wage contribution is pending",
    );
    assert(
      !html.includes("Jade Cicada covers the shortfall"),
      "no guaranteed use",
    );
    settle(g, []);
    assertEqual(
      g.curiosSpent.includes("jade_cicada"),
      purse === 17,
      "only a remaining shortfall consumes the Cicada",
    );
    assertEqual(g.workerWages, 8, "one Weaver paid");
    assertEqual(
      g.maintenanceCosts,
      purse,
      "only the captain's Gold went to upkeep",
    );
    assertEqual(g.money, 0, "settlement purse");
    assert(!g.gameOver, "still sailing");
    skipUpgrade(g, []);
    g.phase = 3;
    g.pirateAttackResolved = true;
    assert(
      !ledger(g).includes("Open the Stores"),
      "last round's order expired",
    );
    assertEqual(g.workerWages, 0, "the new round has no prepaid wages");
  }
});

test("Settlement shows actual output after reload, clears it next round and never spins twice", () => {
  const g = createInitialGameState(0, 1, 0, "open_waters");
  g.currentRound = 4;
  g.money = 100;
  g.phase = "worker_mgmt";
  g.inventory["Porcelain Clay"] = 6;
  g.equippedModules = MODULES.filter((m) => m.id === "mulberry_deck");
  g.modifierFlags.kiln_double_chance = 1;
  for (let i = 0; i < 2; i++) {
    hireWorker(g, "potter", []);
    assignTask(g, "potter", "Celadon Ware", []);
  }
  g.phase = 2;
  completePhase2(g, []);
  g.pirateAttackResolved = true;
  const saved: GameState = JSON.parse(JSON.stringify(g));
  const html = () => ledger(saved);
  assertEqual(saved.inventory["Celadon Ware"], 4, "two doubled batches");
  assert(
    html().includes("Celadon Ware ×4"),
    "actual doubled output is visible",
  );
  assert(html().includes("Silk ×2"), "Mulberry Deck output is visible too");
  const silk = saved.inventory.Silk;
  completePhase2(saved, []);
  assertEqual(
    saved.inventory.Silk,
    silk,
    "a duplicate transition cannot spin more Silk",
  );
  finishSettlement(saved, []);
  skipUpgrade(saved, []);
  assert(!html().includes("Celadon Ware ×4"), "no stale arrivals");
});

const ok = summary();
process.exit(ok ? 0 : 1);
