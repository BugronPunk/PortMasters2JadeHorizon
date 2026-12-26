import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { SeaChart } from "../../src/components/portmasters/game/phases/SeaChart";
import { Settlement } from "../../src/components/portmasters/game/phases/Settlement";
import { fleetEventText } from "../../src/lib/game/fleet/events";
import { FLEET_GUIDE } from "../../src/lib/game/fleet/text";
import { uiString } from "../../src/lib/i18n/strings";
import {
  restoreBoonDraft,
  swapBoonChoices,
} from "../../src/lib/game/engine/boons";
import { createRng } from "../../src/lib/game/rng";
import type { LogLine } from "../../src/lib/game/logEntry";
import {
  suite,
  test,
  assert,
  assertArrayEqual,
  assertClose,
  assertEqual,
  seedBaseForRoll,
  seedBaseWhere,
  summary,
  english,
} from "./harness";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEMS,
  MODULES,
  ORIGINS,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  RECIPES,
  TRADE_LINES,
  WORKER_TYPES,
  workerType,
  type Boon,
  type Module,
} from "../../src/lib/game/constants";
import { SEALS } from "../../src/lib/game/seals";
import { GLOSSARY } from "../../src/lib/game/glossary";
import { GLOSSARY_ZH } from "../../src/lib/game/glossary.zh";
import { renderLog } from "../../src/lib/game/logEntry";
import {
  applyBoon,
  calcTransportCost,
  calcVAT,
  calcIncomeTax,
  escortAvailable,
  escortCost,
  explainCardPrice,
  explainExpectedPrice,
  explainTransportCost,
  explainVAT,
  getHireCost,
  hireEscort,
  processProduction,
  purchaseCard,
  purchaseIntel,
  planDeliveries,
  selectBoon,
  completeOrder,
  equipModule,
  payMaintenance,
  quoteOrder,
  raidChance,
  raidOutcome,
  raidProtection,
  raidRisk,
  finishSettlement,
  hireQuote,
  hireWorker,
  rumorQuote,
  skipUpgrade,
  startBoonDrafting,
  upgradeShip,
  resolvePirateAttack,
  startPhase1,
  startPhase2,
  startCharting,
  choosePortOfCall,
  resolveTiding,
  takeTempleCurio,
  chooseCurio,
  dealCurioOffer,
  rollHorizonVoyage,
  tidingDraws,
  handleModuleSelect,
  finalizeModuleSwap,
  lineLit,
  lineCounts,
} from "../../src/lib/game/engine";
import {
  CHART_TRAIT_INFO,
  createInitialGameState,
  normalizeHorizonFields,
  type GameState,
  type GameContext,
  type OrderCard,
  type ResourceCard,
} from "../../src/lib/game/types";

function freshState(
  difficulty: "fair_winds" | "open_waters" | "monsoon" = "fair_winds",
  round = 1,
): GameState {
  const s = createInitialGameState(0, 1, 0, difficulty);
  s.currentRound = round;
  return s;
}
const ctx: GameContext = { seedBase: "audit:tester" };

function boon(id: string): Boon {
  const b = BOONS.find((x) => x.id === id);
  if (!b)
    throw new Error(
      `Boon '${id}' not found in BOONS, was it renamed or removed?`,
    );
  return b;
}
function mod(id: string): Module {
  const m = MODULES.find((x) => x.id === id);
  if (!m)
    throw new Error(
      `Module '${id}' not found in MODULES, was it renamed or removed?`,
    );
  return m;
}

function order(
  overrides: Partial<OrderCard> & { resources: OrderCard["resources"] },
): OrderCard {
  return {
    id: 0,
    demandPort: "Quanzhou Port",
    reward: 100,
    totalItems: overrides.resources.reduce((s, r) => s + (r.required ?? 0), 0),
    isProductOrder: false,
    ...overrides,
  };
}

const audited = new Set<string>();
function auditEffect(id: string, description: string, run: () => void) {
  test(`${id}: ${description}`, () => {
    run();
    audited.add(id);
  });
}

suite("Tier 0 boons");

auditEffect(
  "silk_wind",
  "halves transport cost only for orders carrying Silk",
  () => {
    const s = freshState();
    applyBoon(s, boon("silk_wind"), []);
    const withSilk = calcTransportCost(s, 20, true);
    const without = calcTransportCost(s, 20, false);
    assertEqual(
      withSilk,
      Math.floor(40 * 0.5),
      "20 items, silk: floor(40*0.5)=20",
    );
    assertEqual(without, 40, "20 items, no silk: unaffected");
  },
);

auditEffect("favorable_tides", "flat -4 Gold transport, floored at 5", () => {
  const s = freshState();
  applyBoon(s, boon("favorable_tides"), []);
  assertEqual(calcTransportCost(s, 10), 16, "10 items: 20 - 4 = 16");
});

auditEffect("merchant_charm", "15% off every port purchase card", () => {
  const s = freshState();
  applyBoon(s, boon("merchant_charm"), []);
  const card: ResourceCard = {
    id: 0,
    port: "Quanzhou Port",
    resources: [{ type: "Hemp", quantity: 5, price: 5 }],
    totalCost: 25,
    isProductCard: false,
  };
  assertEqual(
    explainCardPrice(s, card).final,
    Math.floor(25 * 0.85),
    "floor(25*0.85)=21",
  );
});

auditEffect(
  "artisan_inspiration",
  "+1 item produced by every working artisan this round",
  () => {
    const s = freshState();
    applyBoon(s, boon("artisan_inspiration"), []);
    s.workers.weaver.push({
      task: "Linen Clothes",
      producedCount: 0,
      isSkilled: false,
    });
    processProduction(s, []);
    assertEqual(
      s.inventory["Linen Clothes"],
      2,
      "unskilled weaver: base 1 + bonus 1 = 2",
    );
  },
);

auditEffect(
  "emergency_loan",
  "+40 Gold applied immediately on selection, not deferred",
  () => {
    const s = freshState();
    const before = s.money;
    applyBoon(s, boon("emergency_loan"), []);
    assertEqual(
      s.money,
      before + 40,
      "money credited the instant the boon is applied",
    );
  },
);

auditEffect("tax_shelter", "income tax rate overridden to 5%", () => {
  const s = freshState();
  applyBoon(s, boon("tax_shelter"), []);
  assertEqual(
    calcIncomeTax(s, 200),
    10,
    "floor(200*0.05)=10, not the default floor(200*0.10)=20",
  );
});

auditEffect(
  "hemp_monopoly",
  "Hemp costs 2 Gold less per unit at the port",
  () => {
    const s = freshState();
    applyBoon(s, boon("hemp_monopoly"), []);
    const card: ResourceCard = {
      id: 0,
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", quantity: 4, price: 5 }],
      totalCost: 20,
      isProductCard: false,
    };
    assertEqual(
      explainCardPrice(s, card).final,
      12,
      "20 - (4 units * 2g) = 12",
    );
  },
);

auditEffect("master_apprentice", "halves worker wages for the round", () => {
  const s = freshState();
  applyBoon(s, boon("master_apprentice"), []);
  assertEqual(getHireCost(s, "weaver"), Math.floor(8 * 0.5), "floor(8*0.5)=4");
});

suite("Tier 0 modules");

auditEffect("smugglers_hold", "-15% purchase cost, +20% income tax", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("smugglers_hold"), null, []);
  const card: ResourceCard = {
    id: 0,
    port: "Quanzhou Port",
    resources: [{ type: "Hemp", quantity: 4, price: 5 }],
    totalCost: 20,
    isProductCard: false,
  };
  assertEqual(
    explainCardPrice(s, card).final,
    Math.floor(20 * 0.85),
    "purchase: floor(20*0.85)=17",
  );
  assertEqual(calcIncomeTax(s, 100), 12, "income tax: floor(10*1.2)=12");
});

auditEffect(
  "bulk_hauler",
  "-1 Gold transport per item, +15 Gold to every ship upgrade",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("bulk_hauler"), null, []);
    assertEqual(
      calcTransportCost(s, 10),
      5,
      "transport: 20 - 5 (ship lvl1) - 10 (bulk_hauler, 1g/item) = 5",
    );
    const before = s.money;
    const baseCost = s.shipUpgradeCost[s.shipLevel];
    s.phase = 4;
    upgradeShip(s, []);
    assertEqual(
      before - s.money,
      baseCost + 15,
      "upgrade cost includes the +15 penalty",
    );
  },
);

auditEffect("artisans_workshop", "+1 item produced, wages +20%", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("artisans_workshop"), null, []);
  s.workers.weaver.push({
    task: "Linen Clothes",
    producedCount: 0,
    isSkilled: false,
  });
  processProduction(s, []);
  assertEqual(
    s.inventory["Linen Clothes"],
    2,
    "production: base 1 + module 1 = 2",
  );
  assertEqual(
    getHireCost(s, "weaver"),
    Math.floor(8 * 1.2),
    "wage: floor(8*1.2)=9",
  );
});

function deliverHemp(moduleId: string, seed: number) {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod(moduleId), null, []);
  s.phase = 2;
  s.seedBase = `edge-${seed}`;
  s.inventory.Hemp = 2;
  s.customerCards = [
    order({ resources: [{ type: "Hemp", required: 2 }], reward: 50 }),
  ];
  completeOrder(s, 0, []);
  return s;
}

auditEffect(
  "tax_evasion",
  "income tax & VAT halved, 15% audit chance costs 20 Gold on order complete",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("tax_evasion"), null, []);
    assertEqual(calcIncomeTax(s, 100), 5, "income tax halved: floor(10*0.5)=5");
    assertEqual(calcVAT(s, "Sachet", 152), 2, "VAT halved: floor(5*0.5)=2");

    // Two units cost the minimum 5 Gold freight. An audit takes only Gold.
    for (const [seed, fine] of [
      [87281, 20],
      [36310, 0],
      [16086, 20],
    ]) {
      const delivery = deliverHemp("tax_evasion", seed);
      assertEqual(delivery.money, 145 - fine, delivery.seedBase);
      assertEqual(delivery.score, 45, "audit preserves Reputation");
      assertEqual(delivery.roundCosts, 5, "audit cannot reduce taxable profit");
    }
  },
);

auditEffect(
  "silk_monopoly",
  "Silk freight waived, Silk product orders pay +20%",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("silk_monopoly"), null, []);
    assertEqual(calcTransportCost(s, 10, true), 0, "silk freight waived");
    s.inventory["Brocade"] = 5;
    s.customerCards = [
      order({
        id: 0,
        resources: [{ type: "Brocade", required: 2 }],
        reward: 300,
        isProductOrder: true,
      }),
    ];
    const before = s.money;
    const expected = 290 + 58;
    s.phase = 2;
    completeOrder(s, 0, []);
    assertEqual(
      s.money - before,
      expected,
      "reward boosted 20% AFTER VAT is deducted, freight waived",
    );
  },
);

auditEffect(
  "silk_monopoly",
  "raw Silk orders also travel free and pay +20%",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("silk_monopoly"), null, []);
    s.inventory["Silk"] = 5;
    s.customerCards = [
      order({
        id: 0,
        resources: [{ type: "Silk", required: 1 }],
        reward: 100,
        isProductOrder: false,
      }),
    ];
    const before = s.money;
    s.phase = 2;
    completeOrder(s, 0, []);
    assertEqual(
      s.money - before,
      120,
      "raw Silk: 20% bonus with no VAT and no freight",
    );
  },
);

auditEffect(
  "brokers_network",
  "each rumor costs 2 Gold and a purchase reveals 2",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("brokers_network"), null, []);
    assertEqual(s.intelCost, 2, "intel cost dropped to 2");
    s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
    const before = s.money;
    s.phase = 1;
    purchaseIntel(s, []);
    assertEqual(s.revealedIntel.length, 2, "two rumors revealed per purchase");
    assertEqual(
      before - s.money,
      4,
      "both charged at the discounted 2g rate: 2*2=4",
    );
  },
);

auditEffect(
  "salvage_crane",
  "30% chance to refund an order's freight on completion",
  () => {
    for (const [seed, freight] of [
      [7422, 0],
      [4794, 5],
      [16086, 0],
    ]) {
      const delivery = deliverHemp("salvage_crane", seed);
      assertEqual(delivery.money, 150 - freight, delivery.seedBase);
      assertEqual(delivery.score, 50 - freight, "refund restores Reputation");
      assertEqual(
        delivery.roundCosts,
        freight,
        "only paid freight is deductible",
      );
    }

    // Freight that cost nothing has nothing to refund, so nothing is announced.
    const free = freshState();
    free.shipLevel = 2;
    equipModule(free, mod("salvage_crane"), null, []);
    equipModule(free, mod("silk_monopoly"), null, []);
    free.inventory["Silk"] = 2;
    free.customerCards = [
      order({
        id: 0,
        resources: [{ type: "Silk", required: 2 }],
        reward: 50,
        isProductOrder: false,
      }),
    ];
    free.seedBase = seedBaseForRoll(free, "order:0:salvage", (r) => r < 0.3);
    const logs: LogLine[] = [];
    const gold = free.money;
    free.phase = 2;
    completeOrder(free, 0, logs);
    assertEqual(free.money - gold, 60, "the order pays its 20% more");
    assert(
      !logs.some((l) => l.key === "orders.salvage"),
      "and no refund of 0 Gold is announced",
    );
  },
);

test("Salvage Crane and Tax Evasion Ledger settle independently at the 30% and 15% boundaries", () => {
  // The first two rolls straddle 30% within 0.00002. The next two
  // straddle 15% within 0.00001. The last seed triggers both effects.
  for (const [seed, freight, audit] of [
    [7422, 0, 0],
    [4794, 5, 0],
    [87281, 5, 20],
    [36310, 5, 0],
    [16086, 0, 20],
  ] as const) {
    const g = freshState();
    g.phase = 2;
    g.seedBase = `edge-${seed}`;
    g.shipLevel = 2;
    equipModule(g, mod("salvage_crane"), null, []);
    equipModule(g, mod("tax_evasion"), null, []);
    g.inventory.Sachet = 2;
    g.customerCards = [
      order({
        resources: [{ type: "Sachet", required: 2 }],
        reward: 304,
        isProductOrder: true,
      }),
    ];
    // Per Sachet, 152 less 52 leaves 100 taxable. 5 VAT halved floors to 2.
    const plan = planDeliveries(g, [0, 0]);
    assertEqual(plan.after.money, 395, "100 + 300 after VAT, less 5 freight");
    assertEqual(
      plan.after.customerCards[0].receipt,
      undefined,
      "no result leaks into the preview",
    );
    const logs: LogLine[] = [];
    completeOrder(g, 0, logs);
    const receipt = g.customerCards[0].receipt!;
    assertEqual(receipt.audit, audit, g.seedBase);
    assertEqual(receipt.freight, freight, g.seedBase);
    assertEqual(g.money, 400 - freight - audit, g.seedBase);
    const rewardLine = logs.find((l) => l.key === "orders.reward");
    assertEqual(
      rewardLine?.params.profit,
      300 - freight - audit,
      "ledger net matches actual Gold",
    );
    assertEqual(g.score, 300 - freight, "only freight reduces Reputation");
    assertEqual(g.roundCosts, freight, "only retained freight is deductible");
    assertEqual(g.vatPaid, 4, "VAT per unit");
    assertEqual(
      logs.some((l) => l.key === "orders.salvage"),
      freight === 0,
      "refund logged",
    );
    assertEqual(
      logs.some((l) => l.key === "orders.audit"),
      audit > 0,
      "audit logged",
    );
    const settled = JSON.stringify(g);
    completeOrder(g, 0, logs);
    assertEqual(JSON.stringify(g), settled, "no second roll or payment");
  }
});

test("a malformed or expired order cannot create cargo or overdraw the hold", () => {
  const g = freshState();
  g.phase = 2;
  g.inventory.Hemp = 2;
  for (const quantities of [[-1], [0], [1.5], [2, 2], []]) {
    g.customerCards = [
      order({
        resources: quantities.map((required) => ({ type: "Hemp", required })),
      }),
    ];
    const before = JSON.stringify(g);
    assertEqual(planDeliveries(g, [0]).ids.length, 0, "invalid preview");
    completeOrder(g, 0, []);
    assertEqual(JSON.stringify(g), before, "no mutation");
  }
  g.gameOver = true;
  g.customerCards = [order({ resources: [{ type: "Hemp", required: 1 }] })];
  completeOrder(g, 0, []);
  assertEqual(g.orderCount, 0, "no sale after the voyage ends");
});

test("ledger counts use the singular after one order", () => {
  const s = freshState();
  s.shipLevel = 1;
  s.inventory["Hemp"] = 10;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Hemp", required: 1 }],
      reward: 50,
      isProductOrder: false,
    }),
  ];
  const logs: LogLine[] = [];
  s.phase = 2;
  completeOrder(s, 0, logs);
  assert(
    english(logs).includes("📊 Completed 1 transaction"),
    "one completed order reads singular",
  );
  assert(
    !english(logs).some((line) => line.includes("1 transactions")),
    "no one transactions line",
  );
});

auditEffect(
  "overdrive_engine",
  "-5 Gold transport, +10 Gold maintenance",
  () => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("overdrive_engine"), null, []);
    assertEqual(
      calcTransportCost(s, 10),
      10,
      "transport: 20 - 5 (ship lvl1) - 5 (overdrive_engine) = 10",
    );
    const before = s.money;
    payMaintenance(s, []);
    assertEqual(
      before - s.money,
      s.fixedCost + 10,
      "maintenance includes the +10 penalty",
    );
  },
);

suite("Tier 1 boons and modules");

auditEffect(
  "farsight",
  "reveals one Broker's rumor for free at the start of Phase 1",
  () => {
    const s = freshState("open_waters", 4); // Tier 1 unlocked, farsight is in the pool from here on
    applyBoon(s, boon("farsight"), []);
    const before = s.money;
    const logs: LogLine[] = [];
    startPhase1(s, ctx, logs);
    assertEqual(s.revealedIntel.length, 1, "one rumor revealed by Farsight");
    assertEqual(s.money, before, "no Gold spent: the rumor is free");
    assert(
      english(logs).some((l) => l.includes("Farsight")),
      "log announces the free rumor",
    );
  },
);

auditEffect(
  "kiln_and_forge_guild",
  "Celadon Ware and Bronze Mirror orders pay +15%",
  () => {
    for (const product of ["Bronze Mirror", "Celadon Ware"]) {
      const s = freshState("open_waters", 4);
      applyBoon(s, boon("kiln_and_forge_guild"), []);
      s.inventory[product] = 5;
      s.customerCards = [
        order({
          id: 0,
          resources: [{ type: product, required: 1 }],
          reward: 100,
          isProductOrder: true,
        }),
      ];
      const before = s.money;
      const expected = 98 + 14 - 5;
      s.phase = 2;
      completeOrder(s, 0, []);
      assertEqual(
        s.money - before,
        expected,
        `${product}: reward boosted 15% AFTER VAT is deducted, before freight`,
      );
    }
  },
);

auditEffect("kiln_and_forge_guild", "does not pay on Tier 1 raw goods", () => {
  const s = freshState("open_waters", 4);
  applyBoon(s, boon("kiln_and_forge_guild"), []);
  s.inventory["Porcelain Clay"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Porcelain Clay", required: 1 }],
      reward: 100,
      isProductOrder: false,
    }),
  ];
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    95,
    "no Kiln and Forge bonus on a raw charter good",
  );
});

auditEffect("frontier_tariff_relief", "VAT on finished goods is halved", () => {
  const s = freshState("open_waters", 4);
  applyBoon(s, boon("frontier_tariff_relief"), []);
  assertEqual(
    calcVAT(s, "Sachet", 152),
    2,
    "floor(5*0.5)=2, half the undiscounted VAT of 5",
  );
});

auditEffect("bureau_token", "Tier 1 raw and finished goods pay +10%", () => {
  const s = freshState("open_waters", 4);
  s.shipLevel = 1;
  equipModule(s, mod("bureau_token"), null, []);
  s.inventory["Bronze Mirror"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Bronze Mirror", required: 1 }],
      reward: 100,
      isProductOrder: true,
    }),
  ];
  const before = s.money;
  const expected = 98 + 9 - 5;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "reward boosted 10% AFTER VAT is deducted, before freight",
  );
});

auditEffect("bureau_token", "Tier 1 raw goods also pay +10%", () => {
  const s = freshState("open_waters", 4);
  s.shipLevel = 1;
  equipModule(s, mod("bureau_token"), null, []);
  s.inventory["Porcelain Clay"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Porcelain Clay", required: 1 }],
      reward: 100,
      isProductOrder: false,
    }),
  ];
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    110 - calcTransportCost(s, 1),
    "raw Tier 1 good paid a 10% bonus with no VAT",
  );
});

auditEffect("bureau_token", "does not pay on Tier 2 goods", () => {
  const s = freshState("open_waters", 8);
  s.shipLevel = 1;
  equipModule(s, mod("bureau_token"), null, []);
  s.inventory["Foreign Balm"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Foreign Balm", required: 1 }],
      reward: 100,
      isProductOrder: true,
    }),
  ];
  const before = s.money;
  const expected = 98 - 5;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "Tier 2 goods are outside the Bureau Token's charter lane",
  );
});

auditEffect(
  "kiln_cellar",
  "Porcelain Clay and Copper Ore cost 2 Gold less per unit",
  () => {
    for (const product of ["Porcelain Clay", "Copper Ore"]) {
      const s = freshState("open_waters", 4);
      s.shipLevel = 1;
      equipModule(s, mod("kiln_cellar"), null, []);
      const card: ResourceCard = {
        id: 0,
        port: "Fuzhou Port",
        resources: [{ type: product, quantity: 3, price: 12 }],
        totalCost: 36,
        isProductCard: false,
      };
      assertEqual(
        explainCardPrice(s, card).final,
        30,
        `${product}: 36 - (3 units * 2g) = 30`,
      );
    }
  },
);

auditEffect(
  "ocean_relay",
  "one extra Broker's Whisper rumor, at no extra cost",
  () => {
    const s = freshState("open_waters", 4);
    s.shipLevel = 1;
    equipModule(s, mod("ocean_relay"), null, []);
    s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
    const before = s.money;
    s.phase = 1;
    purchaseIntel(s, []);
    assertEqual(
      s.revealedIntel.length,
      2,
      "base 1 + ocean_relay's extra 1 = 2 rumors",
    );
    assertEqual(
      before - s.money,
      s.intelCost,
      "only the base rumor is charged, the extra is free",
    );
  },
);

suite("Tier 2 boons and modules");

auditEffect(
  "exotic_treasures",
  "Foreign Balm and Pearl String orders pay +15%",
  () => {
    for (const product of ["Foreign Balm", "Pearl String"]) {
      const s = freshState("open_waters", 9); // Tier 2 unlocked (opens at round 8), no mandate collision on round 9
      applyBoon(s, boon("exotic_treasures"), []);
      s.inventory[product] = 5;
      s.customerCards = [
        order({
          id: 0,
          resources: [{ type: product, required: 1 }],
          reward: 100,
          isProductOrder: true,
        }),
      ];
      const before = s.money;
      const expected = product === "Pearl String" ? 99 + 14 - 5 : 98 + 14 - 5;
      s.phase = 2;
      completeOrder(s, 0, []);
      assertEqual(
        s.money - before,
        expected,
        `${product}: reward boosted 15% AFTER VAT is deducted, before freight`,
      );
    }
  },
);

auditEffect("exotic_treasures", "does not pay on Tier 1 goods", () => {
  const s = freshState("open_waters", 9);
  applyBoon(s, boon("exotic_treasures"), []);
  s.inventory["Bronze Mirror"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Bronze Mirror", required: 1 }],
      reward: 100,
      isProductOrder: true,
    }),
  ];
  const before = s.money;
  const expected = 98 - 5;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "Tier 1 goods are outside the Exotic Treasures lane",
  );
});

test("a late escort or raid cannot touch a different phase or its next roll", () => {
  for (const phase of [
    0,
    1,
    2,
    4,
    5,
    "chart",
    "barter",
    "worker_mgmt",
    "module_draft",
    "module_swap",
    "curio_draft",
    "bankruptcy",
    "endgame",
  ] as const) {
    for (const f of [hireEscort, resolvePirateAttack]) {
      const s = freshState();
      s.phase = phase;
      s.money = 101;
      const before = JSON.stringify(s);
      f(s, []);
      assert(
        JSON.stringify(s) === before,
        `${f.name} outside Settlement in ${phase}`,
      );
    }
  }
});

const noop = () => {};
const idlePhaseSync = {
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

function settlementHtml(game: GameState) {
  const panel = createElement(Settlement, {
    game,
    act: noop,
    members: [],
    myUserId: "me",
    phaseSync: idlePhaseSync,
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
  });
  return renderToStaticMarkup(createElement(TooltipProvider, null, panel));
}

test("the Settlement ledger separates wages, personal Tribute and Fleet payments", () => {
  const s = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    origin: "dragon_debtor",
  });
  s.assessments = [
    {
      leg: 1,
      round: 4,
      final: false,
      edict: "customs_censor",
      demand: { kind: "tribute", gold: 70 },
    },
  ];
  s.phase = 3;
  s.currentRound = 4;
  s.pirateAttackResolved = true;
  s.money = 138;
  const text = () =>
    settlementHtml(s)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  assert(
    text().includes(
      "After wages and maintenance 120 Assessment payment −120 After Assessment 0",
    ),
    "the toll and Tribute leave 0 Gold",
  );
  s.money--;
  assert(
    text().includes("impounded") && !text().includes("Assessment payment"),
    "one short takes no Gold",
  );
  s.money = 1;
  s.curios = ["jade_cicada"];
  assert(
    text().includes("After wages and maintenance 0") &&
      text().includes("Jade Cicada will be spent"),
    "the Cicada covers bills only",
  );
  s.fleetTalents = {
    epoch: 0,
    round: 4,
    extraCargoLots: 0,
    vatScale: 1,
    formationCut: 0,
    freightFloor: 0,
    raidWard: false,
    edictScale: 0.5,
  };
  const fleet = text();
  assert(
    fleet.includes("Treasury pays your 70 Gold") &&
      fleet.includes("Treasury also owes 50 Gold"),
    "both sums are shared",
  );
  assert(
    fleet.includes("VAT rises by 50%") && !fleet.includes("impounded"),
    "halved Edict and no personal verdict",
  );
});

test("the raid screen only warns of real choices and personal liabilities", () => {
  const game = createInitialGameState(0, 21, 0, "monsoon", { mode: "horizon" });
  game.currentRound = 6;
  game.phase = 3;
  game.money = 50;
  game.assessments = [
    {
      leg: 1,
      round: 6,
      final: false,
      edict: "admiralty_envoy",
      demand: { kind: "tribute", gold: 90 },
    },
  ];
  const html = () => settlementHtml(game);
  const personal = html();
  assert(
    personal.includes("short of the 90 Gold"),
    "a private shortage is real",
  );
  const advised = personal.includes("Hire an escort, or risk it");
  game.redSails = {
    epoch: 0,
    round: 6,
    raids: false,
    closedPort: null,
    escortCover: false,
  };
  game.brokerTippedPirates = true;
  const shared = html();
  const leak = shared.includes("A corrupt broker");
  game.assessments[0].edict = "silk_censor";
  game.redSails.raids = true;
  game.redSails.escortCover = true;
  assertEqual(
    JSON.stringify({
      advised,
      leak,
      covered: html().includes("Already covered"),
    }),
    JSON.stringify({ advised: false, leak: false, covered: true }),
    "no advice to buy a forbidden escort, no leak in Quiet Seas, and acknowledge shared cover",
  );
});

test("the Envoy checks the Warship's own Origin for shared cover", () => {
  const ship = (emperor: boolean, warship: boolean) => {
    const g = createInitialGameState(0, 21, 1, "monsoon", {
      mode: "horizon",
      origin: emperor ? "uncrowned_emperor" : "free_trader",
    });
    g.currentRound = 6;
    g.phase = 3;
    g.money = 200;
    g.assessments = [
      {
        leg: 1,
        round: 6,
        final: false,
        edict: "admiralty_envoy",
        demand: { kind: "tribute", gold: 90 },
      },
    ];
    g.formation = {
      epoch: 1,
      round: 6,
      ships: 2,
      raidSeed: "crew15",
      wide: false,
    };
    g.redSails = {
      epoch: 1,
      round: 6,
      raids: true,
      closedPort: null,
      escortCover: false,
      escortNear: !warship,
    };
    if (warship)
      g.fleetRole = {
        epoch: 1,
        round: 6,
        escortScale: 0.5,
        extraCargoLots: 0,
        freeReroll: false,
        appliedOrders: [],
      };
    return g;
  };
  for (const emperorCommands of [true, false]) {
    const guard = ship(emperorCommands, true);
    const mate = ship(!emperorCommands, false);
    const before = settlementHtml(mate);
    assert(
      before.includes("Uncrowned Emperor") && before.includes("18% raid"),
      "explain conditional cover to either captain",
    );
    assertEqual(
      escortAvailable(mate),
      !emperorCommands,
      "personal eligibility is separate",
    );
    assert(
      !settlementHtml(guard).includes("Warship at your port"),
      "the Warship never waits for itself",
    );
    hireEscort(guard, []);
    assertEqual(
      guard.money,
      emperorCommands ? 185 : 200,
      "only the exempt Warship can pay",
    );
    if (guard.escortHired) {
      mate.redSails!.escortCover = true;
      const confirmed = settlementHtml(mate);
      assert(
        confirmed.includes("Already covered") && confirmed.includes("0% raid"),
        "wait for confirmed cover",
      );
      assert(
        !confirmed.includes("Uncrowned Emperor"),
        "confirmation replaces the conditional notice",
      );
    }
  }
  const zh = uiString("fleet_escort_envoy", "zh");
  assert(
    zh.includes("无冕之君") && zh.includes("已有护航"),
    "the Chinese notice names the exemption and confirmation",
  );
});

test("a late Warship escort protects only ships still waiting to cross", () => {
  const g = createInitialGameState(0, 21, 1, "monsoon", {
    mode: "horizon",
    seal: 8,
  });
  g.currentRound = 13;
  g.phase = 3;
  g.money = 200;
  g.formation = {
    epoch: 1,
    round: 13,
    ships: 2,
    raidSeed: "guard-7",
    wide: false,
  };
  const logs: LogLine[] = [];
  resolvePirateAttack(g, logs);
  assert(
    logs.some((l) => l.key === "pirates.secondSail"),
    "the convoy shares the second roll after a miss",
  );
  g.redSails = {
    epoch: 1,
    round: 13,
    raids: true,
    closedPort: null,
    escortCover: true,
  };
  resolvePirateAttack(g, logs);
  assertEqual(
    g.money,
    0,
    "a later payment does not reverse the first ship's loss",
  );
  assert(
    settlementHtml(g).includes("−200 Gold"),
    "the crossing receipt still shows the loss",
  );
  const port = "Quanzhou Port";
  const guide = FLEET_GUIDE.find((s) => s.title.en === "Formation")!.body;
  for (const locale of ["en", "zh"] as const) {
    const cover = fleetEventText(
      { kind: "escort_cover", userId: "w", port },
      locale,
      (id) => id,
    );
    const together = fleetEventText(
      { kind: "sail_together", userIds: ["w", "c"], port },
      locale,
      (id) => id,
    );
    assert(
      cover.includes(locale === "zh" ? "尚未出航" : "still in port"),
      "the log qualifies late cover",
    );
    assert(
      together.includes(locale === "zh" ? "每次" : "each raid roll"),
      "shared rolls allow a second search",
    );
    assert(
      guide[locale].includes(locale === "zh" ? "海寇再袭" : "Twice Woken"),
      "the guide explains the exception",
    );
  }
});

test("a Warship covering this crossing cancels a pending hire without blocking a later round", () => {
  const g = createInitialGameState(0, 21, 1, "open_waters", {
    mode: "horizon",
  });
  g.phase = 3;
  g.currentRound = 5;
  g.money = 100;
  g.redSails = {
    epoch: 1,
    round: 5,
    raids: true,
    closedPort: null,
    escortCover: false,
  };
  assert(escortAvailable(g), "a personal escort can be selected");
  g.redSails.escortCover = true;
  const before = JSON.stringify(g);
  hireEscort(g, []);
  assert(
    JSON.stringify(g) === before,
    "covered captains pay nothing and can still set sail",
  );
  assert(!escortAvailable(g), "the stale selection is now unavailable");
  const covered = structuredClone(g);
  resolvePirateAttack(covered, []);
  assert(
    covered.pirateAttackResolved && covered.money === 100,
    "the covered crossing succeeds",
  );
  for (const key of ["epoch", "round"] as const) {
    const next = structuredClone(g);
    if (key === "epoch") next.voyageEpoch++;
    else next.currentRound++;
    assert(escortAvailable(next), "old cover cannot protect another " + key);
    hireEscort(next, []);
    assertEqual(next.money, 88, "the next crossing costs the normal fee");
  }
});

test("a guaranteed crossing explains the current immunity, even when the Envoy bars escorts", () => {
  const g = createInitialGameState(0, 21, 1, "monsoon", { mode: "horizon" });
  g.currentRound = 13;
  g.phase = 3;
  g.redSails = {
    epoch: 1,
    round: 13,
    raids: false,
    closedPort: null,
    escortCover: false,
  };
  g.fleetTalents = {
    epoch: 1,
    round: 13,
    extraCargoLots: 0,
    vatScale: 1,
    formationCut: 0.15,
    freightFloor: 3,
    raidWard: true,
    edictScale: 1,
  };
  const check = (label: string) => {
    const html = settlementHtml(g);
    assert(html.includes(label) && html.includes("0% raid"), label);
    assert(
      !html.includes("Pirate Waters Ahead") && !html.includes("own luck"),
      "no hazard warning",
    );
  };
  check("Quiet Seas");
  g.redSails.raids = true;
  check("Fortune Turns");
  g.currentRound = 16;
  g.assessments = [
    {
      leg: 3,
      round: 16,
      final: true,
      edict: "admiralty_envoy",
      demand: { kind: "tribute", gold: 90 },
    },
  ];
  g.portOfCall = "Hakata Port";
  g.chart = {
    leg: 3,
    columns: [],
    rounds: [16],
    traits: { "Hakata Port": "divine_wind" },
  };
  check("Divine Wind");
  g.portOfCall = null;
  assert(
    settlementHtml(g).includes("38% raid"),
    "previous Fleet protection expired",
  );
});

test("Settlement preserves the actual raid, escort or quiet crossing after later transfers and reloads", () => {
  const initial = createInitialGameState(0, 21, 1, "monsoon", {
    mode: "horizon",
  });
  initial.currentRound = 15;
  initial.phase = 3;
  initial.money = 101;
  initial.seedBase = seedBaseForRoll(initial, "raid", (r) => r < 0.3);
  for (const [path, heading, amount] of [
    ["raid", "Pirate raid", "−101 Gold"],
    ["bulkheads", "Watertight Bulkheads", "−50 Gold"],
    ["arrows", "Borrowed Arrows", "+40 Gold"],
    ["escort", "Escort hired", "−15 Gold"],
    ["covered", "Warship escort", "Cricket Cage +8 Gold"],
    ["clear", "Clear seas", "Cricket Cage +8 Gold"],
  ] as const) {
    const g = structuredClone(initial);
    if (path === "arrows") applyBoon(g, boon("borrowed_arrows"), []);
    if (path === "bulkheads") g.equippedModules = [mod("watertight_bulkheads")];
    if (path === "covered" || path === "clear") g.curios = ["cricket_cage"];
    if (path === "clear")
      g.seedBase = seedBaseForRoll(g, "raid", (r) => r > 0.5);
    g.redSails = {
      epoch: 1,
      round: 15,
      raids: true,
      closedPort: null,
      escortCover: path === "covered",
    };
    if (path === "escort") hireEscort(g, []);
    else resolvePirateAttack(g, []);
    // A loan or a Warship's later decision cannot rewrite an earlier crossing.
    g.money += 25;
    g.redSails.escortCover = !g.redSails.escortCover;
    const saved: GameState = JSON.parse(JSON.stringify(g));
    const html = settlementHtml(saved);
    assert(html.includes(heading) && html.includes(amount), path);
    assert(!html.includes("You sailed alone"), path);
    startBoonDrafting(saved, []);
    assert(!saved.roundCrossing, "the next decision has no previous result");
  }
});

test("the broker quotes the increase before protection and the raid card shows fractional risk", () => {
  const g = createInitialGameState(0, 21, 1, "monsoon", { mode: "horizon" });
  g.currentRound = 15;
  g.phase = 1;
  g.phase2DemandTags = ["Tea", "Silk"];
  g.seedBase = seedBaseForRoll(g, "rumor:0", (r) => r < 0.3, 2);
  applyBoon(g, boon("deep_sea_escort_pact"), []);
  g.equippedModules = [mod("persian_dome_compass")];
  const logs: LogLine[] = [];
  purchaseIntel(g, logs);
  const leak = logs.find((line) => line.key === "broker.corrupt");
  assert(!!leak, "the planned leak occurred");
  assert(
    renderLog(leak, "en").includes("8 percentage points before"),
    "base risk in English",
  );
  assert(renderLog(leak, "zh").includes("减免前"), "base risk in Chinese");
  g.phase = 3;
  // (38 + 8) × 0.5 × 0.7 × 0.9, with Southern Seas lit.
  assert(
    settlementHtml(g).includes("14.49% raid"),
    "avoid a whole-point rounding loss",
  );
});

test("the escort preview allows for Cricket Cage or Borrowed Arrows covering a shortfall", () => {
  const game = createInitialGameState(0, 21, 0, "monsoon", { mode: "horizon" });
  game.currentRound = 6;
  game.phase = 3;
  game.assessments = [
    {
      leg: 1,
      round: 6,
      final: false,
      edict: "silk_censor",
      demand: { kind: "tribute", gold: 90 },
    },
  ];
  const html = () => settlementHtml(game);
  game.money = game.fixedCost + 82;
  game.curios = ["cricket_cage"];
  const cricket = html();
  assert(
    cricket.includes("With an escort you would hold"),
    "8 Gold can bridge the gap",
  );
  assert(cricket.includes("8 Gold"), "the amount on a quiet crossing");
  const quiet = structuredClone(game);
  quiet.seedBase = seedBaseForRoll(quiet, "raid", (r) => r > 0.28);
  resolvePirateAttack(quiet, []);
  assertEqual(
    quiet.money - quiet.fixedCost,
    90,
    "exactly enough after the bonus",
  );

  game.money = game.fixedCost + 50;
  applyBoon(game, boon("borrowed_arrows"), []);
  assert(
    html().includes("With an escort you would hold"),
    "a raid can pay the missing 40",
  );
  game.seedBase = seedBaseForRoll(game, "raid", (r) => r < 0.25);
  resolvePirateAttack(game, []);
  assertEqual(
    game.money - game.fixedCost,
    90,
    "a raid instead of the quiet bonus",
  );
});

test("the crossing warning distinguishes unpaid bills from a Jade Cicada rescue", () => {
  const game = createInitialGameState(0, 21, 1, "open_waters", {
    mode: "horizon",
  });
  game.currentRound = 8;
  game.phase = 3;
  game.assessments = [
    {
      leg: 2,
      round: 8,
      final: false,
      edict: "customs_censor",
      demand: { kind: "tribute", gold: 160 },
    },
  ];
  game.money = 1;
  game.curios = ["jade_cicada"];
  game.seedBase = seedBaseForRoll(game, "raid", (r) => r > 0.3);
  const spent = structuredClone(game);
  spent.curiosSpent = ["jade_cicada"];
  const rescued = settlementHtml(game);
  assert(
    rescued.includes("Jade Cicada") &&
      rescued.includes("0 Gold for the Assessment"),
    "the Cicada leaves zero, not negative Gold",
  );
  assert(
    settlementHtml(spent).includes("17 Gold short on bills"),
    "spent Cicada cannot bridge the gap",
  );
  for (const ship of [game, spent]) {
    resolvePirateAttack(ship, []);
    finishSettlement(ship, []);
  }
  assert(
    game.money === 0 && game.outcome === "impounded",
    "the rescued ship reaches the Tribute at zero",
  );
  assertEqual(
    spent.outcome,
    "bankrupt",
    "without the rescue the ship fails before the Tribute",
  );
});

test("the first and second raid rolls follow each tier's own early and late odds", () => {
  // Fixed seeds. Each category is binomial across captains, so allow five
  // standard deviations for sampling noise. Forbidden outcomes must be zero.
  const trials = 32_768;
  for (const [tier, end, early, late] of [
    ["fair_winds", 8, 0.2, 0.2],
    ["open_waters", 12, 0.22, 0.3],
    ["monsoon", 16, 0.28, 0.38],
  ] as const) {
    const g = createInitialGameState(0, 21, 2, tier, {
      mode: "horizon",
      seal: 8,
    });
    g.phase = 3;
    for (const round of [1, end]) {
      g.currentRound = round;
      let hits = 0,
        retries = 0;
      for (let seed = 0; seed < trials; seed++) {
        g.seedBase = `${tier}-test-${seed}`;
        g.money = 100;
        g.pirateAttackResolved = false;
        const log: LogLine[] = [];
        resolvePirateAttack(g, log);
        if (!g.money) hits++;
        if (log.some((line) => line.key === "pirates.secondSail")) retries++;
      }
      const first = (round === 1 ? early : late) + 0.05; // Seal V
      const second = round === 1 ? 0 : (1 - first) * first;
      for (const [count, p] of [
        [hits - retries, first],
        [retries, second],
        [hits, first + second],
      ]) {
        assertClose(
          count,
          trials * p,
          5 * Math.sqrt(trials * p * (1 - p)),
          `${tier} R${round}`,
        );
      }
    }
  }
});

test("raid rolls match integer odds across tier, Seal and Formation boundaries", () => {
  // Constructed modifiers, independent of the round a card can be drafted.
  // Reuse both draws across Seal IV/V and VII/VIII, and across convoy cuts.
  const unit = 100_000; // percentage points times three discounts in tenths
  const seconds = new Set<string>();
  let cases = 0;
  for (const [tier, end, early, late] of [
    ["fair_winds", 8, 20, 20],
    ["open_waters", 12, 22, 30],
    ["monsoon", 16, 28, 38],
  ] as const) {
    const g = createInitialGameState(0, 21, 1, tier, { mode: "horizon" });
    g.phase = 3;
    g.portOfCall = "Quanzhou Port";
    for (let round = 1; round <= end; round++) {
      g.currentRound = round;
      const base = round <= end / 2 ? early : late;
      // Only Monsoon can leak the location. The Pact, compass and pennant
      // each count as one piece towards Southern Seas.
      for (let bits = 0; bits < (tier === "monsoon" ? 64 : 32); bits++) {
        const pact = bits & 1,
          compass = (bits >> 1) & 1,
          pennant = (bits >> 2) & 1;
        const smuggler = (bits >> 3) & 1,
          waters = (bits >> 4) & 1,
          leak = bits >> 5;
        g.activeBoonId = null;
        g.modifierFlags = {};
        if (pact) applyBoon(g, boon("deep_sea_escort_pact"), []);
        g.equippedModules = compass ? [mod("persian_dome_compass")] : [];
        g.curios = pennant ? ["monsoon_pennant"] : [];
        g.origin = smuggler ? "smuggler" : "free_trader";
        g.brokerTippedPirates = !!leak;
        g.chart = {
          leg: 1,
          rounds: [round],
          columns: [],
          traits: waters ? { "Quanzhou Port": "pirate_waters" } : {},
        };
        const points = base + 5 * smuggler + 10 * waters + 8 * leak;
        const discounts =
          (pact ? 5 : 10) *
          (compass ? 7 : 10) *
          (pact + compass + pennant >= 2 ? 9 : 10);
        g.seedBase = `crossing:${tier}:${round}:${bits}`;
        const raidSeed = `convoy:${g.seedBase}`;
        for (const ships of [1, 2, 3, 4]) {
          g.formation = { epoch: 1, round, ships, raidSeed, wide: false };
          const stream = ships === 1 ? `${g.seedBase}:V1:R${round}` : raidSeed;
          const roll = createRng(`${stream}:raid`)() * unit;
          const retry = createRng(`${stream}:raid2`)() * unit;
          for (const cut of ships === 1 ? [0] : [10, 15]) {
            g.fleetTalents = {
              epoch: 1,
              round,
              formationCut: cut === 15 ? 0.15 : 0,
              extraCargoLots: 0,
              vatScale: 1,
              freightFloor: 0,
              raidWard: false,
              edictScale: 1,
            };
            for (const seal of [4, 5, 7, 8]) {
              g.seal = seal;
              g.money = 101;
              g.pirateAttackResolved = false;
              const before = (points + (seal >= 5 ? 5 : 0)) * discounts;
              const odds = Math.max(5_000, before - cut * 1_000 * (ships - 1));
              // Each tier's final leg lasts exactly four rounds.
              const twice = seal === 8 && round > end - 4;
              const risk = odds * (twice ? 2 * unit - odds : unit);
              const second = twice && roll >= odds && retry < odds;
              const label = `${stream} ships=${ships} cut=${cut} seal=${seal}`;
              assertEqual(Math.round(raidChance(g) * unit), odds, label);
              assertEqual(Math.round(raidRisk(g) * unit ** 2), risk, label);
              const logs: LogLine[] = [];
              resolvePirateAttack(g, logs);
              assertEqual(g.money, roll < odds || second ? 0 : 101, label);
              assertEqual(
                logs.some((l) => l.key === "pirates.secondSail"),
                second,
                label,
              );
              if (second) seconds.add(`${tier}:${ships}`);
              cases++;
            }
          }
        }
      }
    }
  }
  assertEqual(
    cases,
    46_592,
    "all 36 rounds, seven formations, four Seals and all applicable kits",
  );
  assertEqual(
    seconds.size,
    12,
    "a real second strike in every tier and group size",
  );
});

test("crossing protection precedence blocks a pinned second strike and only shared cover bars a second fee", () => {
  // Fortune Turns is a constructed Talent here. The unprotected control
  // misses on the first shared roll and loses the purse on the second.
  for (let bits = 0; bits < 16; bits++) {
    const cover = !!(bits & 1),
      quiet = !!(bits & 2),
      ward = !!(bits & 4),
      wind = !!(bits & 8);
    const g = createInitialGameState(0, 21, 1, "monsoon", {
      mode: "horizon",
      seal: 8,
    });
    g.phase = 3;
    g.currentRound = 13;
    g.money = 101;
    g.portOfCall = wind ? "Hakata Port" : "Quanzhou Port";
    g.chart = {
      leg: 3,
      columns: [],
      rounds: [13],
      traits: { "Hakata Port": "divine_wind" },
    };
    g.formation = {
      epoch: 1,
      round: 13,
      ships: 2,
      raidSeed: "guard-7",
      wide: false,
    };
    g.redSails = {
      epoch: 1,
      round: 13,
      raids: !quiet,
      closedPort: null,
      escortCover: cover,
    };
    g.fleetTalents = {
      epoch: 1,
      round: 13,
      extraCargoLots: 0,
      vatScale: 1,
      formationCut: 0.15,
      freightFloor: 3,
      raidWard: ward,
      edictScale: 1,
    };
    const label = `protection bits=${bits}`;
    assertEqual(
      raidProtection(g),
      cover
        ? "warship"
        : quiet
          ? "quiet"
          : ward
            ? "ward"
            : wind
              ? "wind"
              : null,
      label,
    );
    assertEqual(Math.round(raidRisk(g) * 10_000), bits ? 0 : 4816, label); // 28% per look
    const paid = structuredClone(g);
    hireEscort(paid, []);
    assertEqual(paid.money, cover ? 101 : 86, label);
    assertEqual(paid.escortHired, !cover, label);
    const logs: LogLine[] = [];
    resolvePirateAttack(g, logs);
    assertEqual(g.money, bits ? 101 : 0, label);
    assertEqual(
      logs.some((l) => l.key === "pirates.secondSail"),
      !bits,
      label,
    );
    assertEqual(
      g.roundCrossing?.result,
      cover ? "covered" : bits ? "clear" : "raid",
      label,
    );
  }
});

test("escort discounts stack before rounding on both sides of an exact Gold boundary", () => {
  for (const [tier, rate] of [
    ["fair_winds", 10],
    ["open_waters", 12],
    ["monsoon", 15],
  ] as const) {
    for (let bits = 0; bits < 8; bits++) {
      const pact = bits & 1,
        pennant = (bits >> 1) & 1,
        warship = bits >> 2;
      const g = createInitialGameState(0, 21, 1, tier, { mode: "horizon" });
      g.phase = 3;
      if (pact) applyBoon(g, boon("deep_sea_escort_pact"), []);
      if (pennant) g.curios = ["monsoon_pennant"];
      if (warship)
        g.fleetRole = {
          epoch: 1,
          round: 1,
          escortScale: 0.5,
          extraCargoLots: 0,
          freeReroll: false,
          appliedOrders: [],
        };
      // 800 is an exact fee boundary even with all three reductions.
      for (const money of [-1, 0, 799, 800, 801]) {
        const fee = Math.floor(
          (Math.max(0, money) * rate) / (100 * 2 ** (pact + pennant + warship)),
        );
        const ship = { ...g, money };
        const label = `${tier} discounts=${bits} purse=${money}`;
        assertEqual(escortCost(ship), fee, label);
        hireEscort(ship, []);
        assertEqual(ship.money, money - fee, label);
        assertEqual(ship.roundCrossing?.delta, -fee, label);
      }
    }
  }
});

test("Twice Woken convoy rolls, overrides and costs survive a reload and repeated input", () => {
  const paths = new Set<string>();
  // Seal VIII, a late Monsoon port, a corrupt broker, and two ships
  // together. Cross every subset of the six applicable pieces of gear
  // and Boons, including the Wind Keeper carrying Borrowed Arrows.
  for (let bits = 0; bits < 64; bits++) {
    const pact = !!(bits & 1),
      arrows = !!(bits & 2);
    const compass = !!(bits & 4),
      bulkheads = !!(bits & 8);
    const cricket = !!(bits & 16),
      pennant = !!(bits & 32);
    const s = createInitialGameState(0, 21, 1, "monsoon", {
      mode: "horizon",
      seal: 8,
      origin: "wind_keeper",
    });
    s.currentRound = 15;
    s.phase = 3;
    s.money = 481;
    s.shipLevel = 2;
    s.brokerTippedPirates = true;
    s.portOfCall = "Quanzhou Port";
    s.chart = {
      leg: 3,
      columns: [[{ port: "Quanzhou Port", leads: [] }]],
      rounds: [15],
      traits: { "Quanzhou Port": "pirate_waters" },
    };
    if (compass) equipModule(s, mod("persian_dome_compass"), null, []);
    if (bulkheads) equipModule(s, mod("watertight_bulkheads"), null, []);
    if (cricket) s.curios.push("cricket_cage");
    if (pennant) s.curios.push("monsoon_pennant");
    if (arrows) {
      s.windBoonId = "borrowed_arrows";
      s.modifierFlags = { raid_decoy_gold: 40 };
    }
    if (pact) applyBoon(s, boon("deep_sea_escort_pact"), []);
    s.fleetRole = {
      epoch: 1,
      round: 15,
      escortScale: 0.5,
      extraCargoLots: 0,
      freeReroll: false,
      appliedOrders: [],
    };
    const pieces = [pact, arrows, compass, cricket, pennant].filter(
      Boolean,
    ).length;
    const beforeConvoy =
      61 * (pact ? 0.5 : 1) * (compass ? 0.7 : 1) * (pieces >= 2 ? 0.9 : 1);
    const odds = Math.max(5, beforeConvoy - 10) / 100;
    const expectedFee = Math.floor(
      (481 * 15) / (200 * (pact ? 2 : 1) * (pennant ? 2 : 1)),
    );
    const hired = structuredClone(s);
    hireEscort(hired, []);
    resolvePirateAttack(hired, []);
    hireEscort(hired, []);
    assertEqual(hired.money, 481 - expectedFee, `kit ${bits} hired once`);
    for (let seed = 0; seed < 32; seed++) {
      const raidSeed = `paired-convoy:${seed}`;
      s.formation = { epoch: 1, round: 15, ships: 2, raidSeed, wide: false };
      const first = createRng(`${raidSeed}:raid`)() < odds;
      const second = !first && createRng(`${raidSeed}:raid2`)() < odds;
      const expected =
        first || second
          ? arrows
            ? 521
            : bulkheads
              ? 241
              : 0
          : cricket
            ? 489
            : 481;
      paths.add(first ? "first" : second ? "second" : "quiet");
      const label = `kit ${bits} seed ${seed}`;
      const g: GameState = JSON.parse(JSON.stringify(s));
      normalizeHorizonFields(g, { mode: "horizon", seal: 8 });
      assertClose(raidRisk(g), odds * (2 - odds), 1e-10, label);
      const logs: LogLine[] = [];
      resolvePirateAttack(g, logs);
      assertEqual(g.money, expected, label);
      assertEqual(
        logs.some((l) => l.key === "pirates.secondSail"),
        second,
        label,
      );
      const saved: GameState = JSON.parse(JSON.stringify(g));
      resolvePirateAttack(saved, logs);
      hireEscort(saved, logs);
      assertEqual(saved.money, expected, `after reload: ${label}`);
    }
  }
  assertEqual(
    paths.size,
    3,
    "first strike, second strike and safe passage all exercised",
  );
});

auditEffect("deep_sea_escort_pact", "escort fee halved", () => {
  const s = freshState("monsoon", 1); // monsoon escortCostRate 0.15
  applyBoon(s, boon("deep_sea_escort_pact"), []);
  s.money = 200;
  const before = s.money;
  s.phase = 3;
  hireEscort(s, []);
  assertEqual(
    before - s.money,
    Math.floor(200 * 0.15 * 0.5),
    "escort cost halved from the base 15% rate",
  );
});

auditEffect("deep_sea_escort_pact", "pirate raid chance halved", () => {
  const withPact = freshState("monsoon", 1);
  applyBoon(withPact, boon("deep_sea_escort_pact"), []);
  withPact.money = 100;
  const seed = seedBaseForRoll(withPact, "raid", (r) => r > 0.14 && r < 0.28);
  withPact.seedBase = seed;
  withPact.phase = 3;
  resolvePirateAttack(withPact, []);
  assertEqual(
    withPact.money,
    100,
    "roll above the halved 0.14 chance: no raid, Gold untouched",
  );

  const withoutPact = freshState("monsoon", 1);
  withoutPact.money = 100;
  withoutPact.seedBase = seed;
  withoutPact.phase = 3;
  resolvePirateAttack(withoutPact, []);
  assertEqual(
    withoutPact.money,
    0,
    "the same roll sits below the base 0.28 chance: raid hits, all Gold lost",
  );
});

auditEffect(
  "merchants_converge",
  "one extra trade order appears on the board",
  () => {
    const s = freshState("open_waters", 9);
    applyBoon(s, boon("merchants_converge"), []);
    const logs: LogLine[] = [];
    startPhase2(s, ctx, logs);
    assertEqual(s.customerCards.length, 11, "base 10 + 1 extra order = 11");
    assert(
      english(logs).some((l) => l.includes("Merchants Converge")),
      "log announces the extra order",
    );
  },
);

auditEffect(
  "foreign_quarter_pass",
  "Spices and Pearls cost 3 Gold less per unit",
  () => {
    for (const product of ["Spices", "Pearls"]) {
      const s = freshState("open_waters", 8);
      s.shipLevel = 1;
      equipModule(s, mod("foreign_quarter_pass"), null, []);
      const card: ResourceCard = {
        id: 0,
        port: "Srivijaya Port",
        resources: [{ type: product, quantity: 3, price: 16 }],
        totalCost: 48,
        isProductCard: false,
      };
      assertEqual(
        explainCardPrice(s, card).final,
        39,
        `${product}: 48 - (3 units * 3g) = 39`,
      );
    }
  },
);

auditEffect("persian_dome_compass", "pirate raid risk cut by 30%", () => {
  // Monsoon round 1 base raid chance is 0.28. *0.7 -> 0.196. The same pinned
  // seed gives both states one raid roll strictly between the two.
  const withCompass = freshState("monsoon", 1);
  withCompass.shipLevel = 1;
  equipModule(withCompass, mod("persian_dome_compass"), null, []);
  withCompass.money = 100;
  const seed = seedBaseForRoll(
    withCompass,
    "raid",
    (r) => r > 0.196 && r < 0.28,
  );
  withCompass.seedBase = seed;
  withCompass.phase = 3;
  resolvePirateAttack(withCompass, []);
  assertEqual(
    withCompass.money,
    100,
    "roll above the reduced 0.196 chance: no raid",
  );

  const withoutCompass = freshState("monsoon", 1);
  withoutCompass.money = 100;
  withoutCompass.seedBase = seed;
  withoutCompass.phase = 3;
  resolvePirateAttack(withoutCompass, []);
  assertEqual(
    withoutCompass.money,
    0,
    "the same roll sits below the base 0.28 chance: raid hits",
  );
});

auditEffect(
  "fleet_of_treasures",
  "Foreign Balm / Pearl String freight is 3 Gold cheaper per unit",
  () => {
    const s = freshState("open_waters", 8);
    s.shipLevel = 1;
    equipModule(s, mod("fleet_of_treasures"), null, []);
    s.inventory["Foreign Balm"] = 5;
    s.customerCards = [
      order({
        id: 0,
        resources: [{ type: "Foreign Balm", required: 2 }],
        reward: 100,
        isProductOrder: true,
      }),
    ];
    const before = s.money;
    s.phase = 2;
    completeOrder(s, 0, []);
    const fullTransport = calcTransportCost(s, 2);
    const discountedTransport = Math.max(0, fullTransport - 2 * 3);
    const vat = calcVAT(s, "Foreign Balm", 100 / 2) * 2;
    assertEqual(
      s.money - before,
      100 - vat - discountedTransport,
      "freight cut by 3g/unit before money moves",
    );
  },
);

suite("Additional Boons and Ship Modules");

const linen = (id: number, required: number, reward: number) =>
  order({
    id,
    resources: [{ type: "Linen Clothes", required }],
    reward,
    isProductOrder: true,
  });

auditEffect(
  "borrowed_arrows",
  "a raid takes nothing and leaves 40 Gold, a quiet round pays nothing",
  () => {
    const s = freshState("monsoon", 1);
    applyBoon(s, boon("borrowed_arrows"), []);
    s.money = 100;
    s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.28);
    assertEqual(raidOutcome(s).taken, 0, "the screen says nothing is taken");
    assertEqual(raidOutcome(s).left, 40, "and what the arrows are worth");
    const logs: LogLine[] = [];
    s.phase = 3;
    resolvePirateAttack(s, logs);
    assertEqual(s.money, 140, "the purse is whole and 40 Gold richer");
    assert(
      english(logs).some((l) => l.includes("sold the arrows for 40 Gold")),
      "the ledger tells it",
    );
    const quiet = freshState("monsoon", 1);
    applyBoon(quiet, boon("borrowed_arrows"), []);
    quiet.money = 100;
    quiet.seedBase = seedBaseForRoll(quiet, "raid", (r) => r > 0.28);
    quiet.phase = 3;
    resolvePirateAttack(quiet, []);
    assertEqual(quiet.money, 100, "no raid, no arrows");
  },
);

auditEffect(
  "borrowed_arrows",
  "an escort keeps the raid away, so no arrows are left",
  () => {
    const s = freshState("monsoon", 1);
    applyBoon(s, boon("borrowed_arrows"), []);
    s.money = 100;
    s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.28);
    s.phase = 3;
    hireEscort(s, []);
    const afterFee = s.money;
    resolvePirateAttack(s, []);
    assertEqual(s.money, afterFee, "the raid never happens");
  },
);

auditEffect(
  "borrowed_east_wind",
  "5 Gold off freight for each order already completed, to zero",
  () => {
    const s = freshState();
    applyBoon(s, boon("borrowed_east_wind"), []);
    const freight = [0, 1, 2, 3, 4, 7].map((done) => {
      s.orderCount = done;
      return calcTransportCost(s, 5);
    });
    assertEqual(
      freight.join(","),
      "10,5,0,0,0,0",
      "5 less each time, never below 0",
    );
    const t = freshState();
    applyBoon(t, boon("borrowed_east_wind"), []);
    t.inventory["Hemp"] = 10;
    t.customerCards = [0, 1].map((id) =>
      order({ id, resources: [{ type: "Hemp", required: 5 }], reward: 50 }),
    );
    const paid = [0, 1].map((id) => {
      const quoted = quoteOrder(t, t.customerCards[id]).net;
      const before = t.money;
      t.phase = 2;
      completeOrder(t, id, []);
      assertEqual(t.money - before, quoted, `order ${id} pays its quote`);
      return t.money - before;
    });
    assertEqual(paid.join(","), "40,45", "the second order saves 5 Gold");
  },
);

auditEffect(
  "kiln_transmutation",
  "a kiln batch doubles whole on its own roll, cloth never does",
  () => {
    const smithy = (roll: (r: number) => boolean, withBoon = true) => {
      const s = freshState("open_waters", 4);
      if (withBoon) applyBoon(s, boon("kiln_transmutation"), []);
      for (const [id, task] of [
        ["potter", "Celadon Ware"],
        ["weaver", "Linen Clothes"],
      ])
        s.workers[id] = [{ task, isSkilled: true, producedCount: 2 }];
      s.seedBase = seedBaseForRoll(s, "kiln", roll);
      const logs: LogLine[] = [];
      processProduction(s, logs);
      return { s, lines: english(logs) };
    };
    const lucky = smithy((r) => r >= 0.4999 && r < 0.5);
    assertEqual(lucky.s.inventory["Celadon Ware"], 4, "a skilled pair doubled");
    assertEqual(lucky.s.inventory["Linen Clothes"], 2, "the loom is untouched");
    assert(
      lucky.lines.some((l) => l.includes("Kiln Transmutation")),
      "the ledger names it",
    );
    assertEqual(
      smithy((r) => r >= 0.5 && r < 0.5001).s.inventory["Celadon Ware"],
      2,
      "the other half of the time it does not",
    );
    assertEqual(
      smithy((r) => r < 0.5, false).s.inventory["Celadon Ware"],
      2,
      "and never without the boon",
    );
  },
);

auditEffect(
  "moonlit_auction",
  "only the highest priced order pays 20% more, and it stays the same order",
  () => {
    const s = freshState();
    applyBoon(s, boon("moonlit_auction"), []);
    s.inventory["Linen Clothes"] = 9;
    s.customerCards = [linen(0, 1, 60), linen(1, 1, 100), linen(2, 1, 100)];
    const auctioned = () =>
      s.customerCards
        .filter((c) =>
          quoteOrder(s, c).bonuses.some((b) => b.name === "Moonlit Auction"),
        )
        .map((c) => c.id)
        .join(",");
    assertEqual(auctioned(), "1", "the first of two equal prices");
    const before = s.money;
    s.phase = 2;
    completeOrder(s, 1, []);
    assertEqual(
      s.money - before,
      96 + 19 - 5,
      "paid after VAT, like every other bonus",
    );
    assertEqual(auctioned(), "1", "completing it does not pass the auction on");
    s.customerCards.push({ ...linen(3, 1, 500), isBrokerFavor: true });
    assertEqual(auctioned(), "1", "a Broker's Favor is left out");
  },
);

auditEffect(
  "mulberry_deck",
  "1 Silk a round, one more for every 4 aboard, up to 3",
  () => {
    const spun = [0, 3, 4, 7, 8, 40].map((held) => {
      const s = freshState();
      s.shipLevel = 1;
      equipModule(s, mod("mulberry_deck"), null, []);
      s.inventory["Silk"] = held;
      processProduction(s, []);
      return s.inventory["Silk"] - held;
    });
    assertEqual(spun.join(","), "1,1,2,2,3,3", "the deck's own schedule");
  },
);

auditEffect(
  "family_quarters",
  "wages fall 1 Gold for each different trade, 4 at most",
  () => {
    const trades = [
      "weaver",
      "master",
      "sachet_maker",
      "potter",
      "coppersmith",
    ];
    const plain = freshState("open_waters", 8);
    const s = freshState("open_waters", 8);
    s.shipLevel = 1;
    equipModule(s, mod("family_quarters"), null, []);
    assertEqual(
      getHireCost(s, "weaver"),
      getHireCost(plain, "weaver"),
      "an empty crew saves nothing",
    );
    trades.forEach((id, i) => {
      const hand = { task: null, isSkilled: false, producedCount: 0 };
      // Two hands of one trade count once.
      s.workers[id] = [{ ...hand }, { ...hand }];
      assertEqual(
        getHireCost(plain, "weaver") - getHireCost(s, "weaver"),
        Math.min(4, i + 1),
        `${i + 1} trades aboard`,
      );
    });
  },
);

auditEffect(
  "family_quarters",
  "the wage quoted for a new trade is the wage it draws",
  () => {
    const s = freshState("open_waters", 8);
    s.phase = "worker_mgmt";
    s.shipLevel = 1;
    s.money = 500;
    equipModule(s, mod("family_quarters"), null, []);
    for (const { id } of WORKER_TYPES) {
      for (const hand of ["first", "second"]) {
        const quoted = hireQuote(s, id);
        const logs: LogLine[] = [];
        hireWorker(s, id, logs);
        const line = logs.find((l) => l.key === "workers.hired");
        assertEqual(
          getHireCost(s, id),
          quoted,
          `${hand} ${id}: drawn as quoted`,
        );
        assertEqual(line?.params?.wage, quoted, `${hand} ${id}: and logged`);
      }
    }
  },
);

auditEffect(
  "watertight_bulkheads",
  "a raid takes half the purse, rounded down",
  () => {
    for (const [purse, left] of [
      [100, 50],
      [101, 51],
      [1, 1],
      [0, 0],
      [-20, -20],
    ]) {
      const s = freshState("monsoon", 1);
      s.shipLevel = 1;
      equipModule(s, mod("watertight_bulkheads"), null, []);
      s.money = purse;
      s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.28);
      assertEqual(purse - raidOutcome(s).taken, left, `quoted from ${purse}`);
      s.phase = 3;
      resolvePirateAttack(s, []);
      assertEqual(s.money, left, `left from ${purse}`);
    }
  },
);

suite("quoted figures match what the engine settles");

test("explainTransportCost always lands on calcTransportCost, every step accounted for", () => {
  const setups: [string, (s: GameState) => void][] = [
    ["plain", () => {}],
    ["favorable_tides", (s) => applyBoon(s, boon("favorable_tides"), [])],
    ["silk_wind", (s) => applyBoon(s, boon("silk_wind"), [])],
    ["bulk_hauler", (s) => s.equippedModules.push(mod("bulk_hauler"))],
    [
      "overdrive_engine",
      (s) => s.equippedModules.push(mod("overdrive_engine")),
    ],
    ["silk_monopoly", (s) => s.equippedModules.push(mod("silk_monopoly"))],
  ];
  for (const [label, setup] of setups) {
    for (let ship = 0; ship <= 3; ship++) {
      for (let items = 1; items <= 12; items++) {
        for (const silk of [false, true]) {
          const s = freshState();
          s.shipLevel = ship;
          setup(s);
          const b = explainTransportCost(s, items, silk);
          const where = `${label}, ship ${ship}, ${items} items, silk ${silk}`;
          assertEqual(b.final, calcTransportCost(s, items, silk), where);
          assertEqual(
            b.base + b.steps.reduce((sum, st) => sum + st.delta, 0),
            b.final,
            `${where}: steps sum to the final`,
          );
        }
      }
    }
  }
});

test("a freight breakdown never shows a discount raising the price", () => {
  for (let ship = 1; ship <= 3; ship++) {
    for (let items = 1; items <= 12; items++) {
      const s = freshState();
      s.shipLevel = ship;
      const where = `ship ${ship}, ${items} items`;
      const steps = explainTransportCost(s, items, false).steps;
      const level = steps.find((st) => st.label.startsWith("Ship Level"));
      assert(level !== undefined, `${where}: the discount is listed`);
      assert(level!.delta <= 0, `${where}: and it takes Gold off`);
    }
  }
});

test("every kind of market card says what a discount saved", () => {
  const cards: ResourceCard[] = [
    {
      id: 0,
      port: "Quanzhou Port",
      resources: [{ type: "Silk", quantity: 4, price: 10 }],
      totalCost: 40,
      isProductCard: false,
    },
    {
      id: 1,
      port: "Quanzhou Port",
      resources: [{ type: "Brocade", quantity: 1, price: 60 }],
      totalCost: 60,
      isProductCard: true,
    },
  ];
  for (const card of cards) {
    const s = freshState();
    s.phase = 1;
    s.money = 500;
    s.shipLevel = 2;
    applyBoon(s, boon("merchant_charm"), []);
    s.resourceCards = [card];
    const logs: LogLine[] = [];
    purchaseCard(s, card.id, logs);
    const paid = 500 - s.money;
    const kind = card.isProductCard ? "finished goods" : "raw goods";
    assert(paid < card.totalCost, `${kind}: the discount applies`);
    const saved = logs.find((l) => l.key === "market.saved");
    assertEqual(
      saved?.params?.gold,
      card.totalCost - paid,
      `${kind}: the ledger names the Gold saved`,
    );
  }
});

test("explainVAT names the artisan who actually makes each good", () => {
  const s = freshState();
  for (const [product, recipe] of Object.entries(RECIPES)) {
    const label = explainVAT(s, product, 1000).steps[1].label;
    assertEqual(
      label,
      `${workerType(recipe.worker_type)!.label} wage`,
      `${product} wage label`,
    );
  }
});

test("explainExpectedPrice applies purchase discounts and per unit cuts", () => {
  const plain = freshState("monsoon", 12);
  const s = freshState("monsoon", 12);
  s.equippedModules.push(mod("kiln_cellar"), mod("foreign_quarter_pass"));
  const cases: [string, number][] = [
    ["Copper Ore", 2],
    ["Porcelain Clay", 2],
    ["Spices", 3],
    ["Pearls", 3],
    ["Hemp", 0],
  ];
  for (const [good, cut] of cases) {
    const before = explainExpectedPrice(plain, good);
    const after = explainExpectedPrice(s, good);
    assertEqual(after.min, before.min - cut, `${good} min`);
    assertEqual(after.max, before.max - cut, `${good} max`);
  }

  const charm = freshState("monsoon", 12);
  charm.modifierFlags.purchase_discount = 0.15;
  const productBefore = explainExpectedPrice(plain, "Sachet");
  const productAfter = explainExpectedPrice(charm, "Sachet");
  assertEqual(
    productAfter.min,
    Math.floor(productBefore.min * 0.85),
    "Sachet with Merchant's Charm min",
  );
  assertEqual(
    productAfter.max,
    Math.floor(productBefore.max * 0.85),
    "Sachet with Merchant's Charm max",
  );
  const hold = freshState("monsoon", 12);
  hold.shipLevel = 1;
  equipModule(hold, mod("smugglers_hold"), null, []);
  const productHeld = explainExpectedPrice(hold, "Sachet");
  assertEqual(
    productHeld.min,
    Math.floor(productBefore.min * 0.85),
    "Sachet with Smuggler's Hold min",
  );
  assertEqual(
    productHeld.max,
    Math.floor(productBefore.max * 0.85),
    "Sachet with Smuggler's Hold max",
  );
});

test("quoteOrder predicts completeOrder to the coin, every deterministic effect included", () => {
  type Case = {
    label: string;
    difficulty?: "fair_winds" | "open_waters" | "monsoon";
    round?: number;
    shipLevel?: number;
    boons?: string[];
    modules?: string[];
    order: Partial<OrderCard> & { resources: OrderCard["resources"] };
    expectBonuses: number;
  };
  const cases: Case[] = [
    {
      label: "level 0 ship, two raw items (the 5 Gold minimum)",
      shipLevel: 0,
      order: { resources: [{ type: "Hemp", required: 2 }], reward: 40 },
      expectBonuses: 0,
    },
    {
      label: "Silk Road Monopoly on Brocade",
      modules: ["silk_monopoly"],
      order: {
        resources: [{ type: "Brocade", required: 2 }],
        reward: 300,
        isProductOrder: true,
      },
      expectBonuses: 1,
    },
    {
      label: "Silk Road Monopoly leaves Foreign Balm alone",
      difficulty: "open_waters",
      round: 9,
      modules: ["silk_monopoly"],
      order: {
        resources: [{ type: "Foreign Balm", required: 2 }],
        reward: 240,
        isProductOrder: true,
      },
      expectBonuses: 0,
    },
    {
      label: "Fleet of Treasures, Exotic Treasures and freight together",
      difficulty: "open_waters",
      round: 9,
      boons: ["exotic_treasures"],
      modules: ["fleet_of_treasures"],
      order: {
        resources: [{ type: "Pearl String", required: 3 }],
        reward: 420,
        isProductOrder: true,
      },
      expectBonuses: 1,
    },
    {
      label: "Kiln and Forge Guild with the Bureau Token on Bronze Mirror",
      difficulty: "open_waters",
      round: 5,
      boons: ["kiln_and_forge_guild"],
      modules: ["bureau_token"],
      order: {
        resources: [{ type: "Bronze Mirror", required: 2 }],
        reward: 140,
        isProductOrder: true,
      },
      expectBonuses: 2,
    },
    {
      label: "Broker's Favor commission",
      order: {
        resources: [{ type: "Tea", required: 4 }],
        reward: 90,
        isBrokerFavor: true,
      },
      expectBonuses: 0,
    },
  ];
  for (const c of cases) {
    const s = freshState(c.difficulty, c.round);
    s.shipLevel = c.shipLevel ?? 3;
    for (const id of c.boons ?? []) applyBoon(s, boon(id), []);
    for (const id of c.modules ?? []) s.equippedModules.push(mod(id));
    for (const r of c.order.resources) s.inventory[r.type] = 10;
    const o = order({ id: 0, ...c.order });
    s.customerCards = [o];
    const quote = quoteOrder(s, o);
    assertEqual(quote.bonuses.length, c.expectBonuses, `${c.label}: bonuses`);
    const money = s.money;
    const score = s.score;
    s.seedBase = seedBaseWhere(s, [
      { stream: `order:${o.id}:salvage`, predicate: (r) => r >= 0.3 },
      { stream: `order:${o.id}:audit`, predicate: (r) => r >= 0.15 },
    ]);
    s.phase = 2;
    completeOrder(s, 0, []);
    assertEqual(s.money - money, quote.net, `${c.label}: Gold`);
    assertEqual(s.score - score, quote.net, `${c.label}: Reputation`);
    assertEqual(
      quote.freightBreakdown.final,
      quote.freight,
      `${c.label}: breakdown ends on the freight charged`,
    );
  }
});

test("raidChance and escortCost carry every modifier the roll and the escort use", () => {
  const plain = freshState("monsoon", 1);
  plain.money = 200;
  assertClose(raidChance(plain), 0.28, 1e-9, "base odds");
  assertEqual(escortCost(plain), 30, "base fee");

  const pact = freshState("monsoon", 1);
  pact.money = 200;
  applyBoon(pact, boon("deep_sea_escort_pact"), []);
  assertClose(raidChance(pact), 0.14, 1e-9, "the pact halves the odds");
  assertEqual(escortCost(pact), 15, "the pact halves the fee");
  const before = pact.money;
  pact.phase = 3;
  hireEscort(pact, []);
  assertEqual(before - pact.money, 15, "hireEscort charges the quoted fee");

  const compass = freshState("monsoon", 1);
  compass.equippedModules.push(mod("persian_dome_compass"));
  assertClose(raidChance(compass), 0.28 * 0.7, 1e-9, "the compass cuts 30%");

  const leaked = freshState("monsoon", 1);
  leaked.brokerTippedPirates = true;
  assertClose(raidChance(leaked), 0.36, 1e-9, "a leak adds 8 points");
});

test("Farsight preserves the Lantern and lights the Broker discount with it", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  g.currentRound = 5;
  g.seedBase = ctx.seedBase;
  g.curios = ["celadon_lantern"];
  applyBoon(g, boon("farsight"), []);
  const money = g.money;
  startPhase1(g, ctx, []);
  assertEqual(g.revealedIntel.length, 1, "Farsight");
  assertEqual(g.rumorsThisRound, 0, "the Lantern is unused");
  assertEqual(rumorQuote(g).cost, 0, "the first request is free");
  purchaseIntel(g, []);
  assertEqual(g.money, money, "no charge for the first two rumors");
  assertEqual(rumorQuote(g).cost, 3, "two Broker pieces save 2 Gold");
  purchaseIntel(g, []);
  assertEqual(g.money, money - 3, "discounted charge");
  assertEqual(g.revealedIntel.length, 3, "all three rumors arrived");
});

test("rumorQuote names exactly what one press of the rumor button buys", () => {
  const setups: [string, string[], number, number, number][] = [
    ["no module", [], 1, 0, 5],
    ["Broker's Network", ["brokers_network"], 2, 0, 4],
    ["Ocean Interpreter", ["ocean_relay"], 1, 1, 5],
  ];
  for (const [label, mods, paid, free, cost] of setups) {
    const s = freshState("open_waters", 5);
    s.shipLevel = 3;
    for (const id of mods) equipModule(s, mod(id), null, []);
    s.phase2DemandTags = ["Hemp", "Silk", "Tea", "Sachet", "Brocade"];
    const quote = rumorQuote(s);
    assertEqual(quote.paid, paid, `${label}: paid rumors`);
    assertEqual(quote.free, free, `${label}: free rumors`);
    assertEqual(quote.cost, cost, `${label}: price`);
    const money = s.money;
    s.phase = 1;
    purchaseIntel(s, []);
    assertEqual(s.revealedIntel.length, paid + free, `${label}: revealed`);
    assertEqual(money - s.money, cost, `${label}: charged`);
  }
});

test("rumorQuote never sells or prices more rumors than the Broker has left", () => {
  for (const [left, paid, free, cost] of [
    [0, 0, 0, 0],
    [1, 1, 0, 2],
    [2, 2, 0, 4],
    [3, 2, 1, 4],
  ]) {
    const s = freshState("open_waters", 5);
    s.shipLevel = 3;
    equipModule(s, mod("brokers_network"), null, []);
    equipModule(s, mod("ocean_relay"), null, []);
    s.phase = 1;
    s.money = 50;
    s.phase2DemandTags = ["Hemp", "Silk", "Tea"].slice(0, left);
    const quote = rumorQuote(s);
    assertEqual(quote.paid, paid, `${left} left: paid rumors`);
    assertEqual(quote.free, free, `${left} left: free rumors`);
    assertEqual(quote.cost, cost, `${left} left: price`);
    purchaseIntel(s, []);
    assertEqual(50 - s.money, cost, `${left} left: charged`);
    assertEqual(s.revealedIntel.length, paid + free, `${left} left: heard`);
  }
  // A purse that stops after one paid rumor still hears the interpreter's.
  const thin = freshState("open_waters", 5);
  thin.shipLevel = 3;
  equipModule(thin, mod("brokers_network"), null, []);
  equipModule(thin, mod("ocean_relay"), null, []);
  thin.money = 3;
  thin.phase2DemandTags = ["Hemp", "Silk"];
  thin.phase = 1;
  purchaseIntel(thin, []);
  assertEqual(thin.money, 1, "one rumor is paid for");
  assertEqual(thin.revealedIntel.length, 2, "and the free one still arrives");
});

test("the round end income tax counts each cost once", () => {
  const s = freshState();
  s.phase = 4;
  s.money = 1000;
  s.roundRevenue = 300;
  s.roundCosts = 150;
  s.materialCosts = 60;
  s.workerWages = 24;
  s.maintenanceCosts = 15;
  const logs: LogLine[] = [];
  skipUpgrade(s, logs);
  assertEqual(s.incomeTaxPaid, 15, "10% of 300 minus 150");
  assertEqual(s.money, 985, "only the tax left the purse");
  assert(
    english(logs).includes("💸 Total Cost this round: 150 Gold"),
    "total cost reported once",
  );
  assert(
    english(logs).includes("   📦 Materials: 60 Gold"),
    "materials reported",
  );
  assert(
    english(logs).includes("   ⚓ Freight: 51 Gold"),
    "freight is the remainder",
  );
});

test("the round end ledger keeps non freight setbacks out of Freight", () => {
  const s = freshState();
  s.phase = 4;
  s.money = 1000;
  s.roundRevenue = 300;
  s.roundCosts = 150;
  s.materialCosts = 60;
  s.workerWages = 24;
  s.maintenanceCosts = 15;
  s.otherCosts = 20;
  const logs: LogLine[] = [];
  skipUpgrade(s, logs);
  assert(
    english(logs).includes("   ⚓ Freight: 31 Gold"),
    "freight is what remains after other costs are named",
  );
  assert(
    english(logs).includes("   🧾 Other Costs: 20 Gold"),
    "the non freight setbacks get their own line",
  );
  assert(
    logs.some((line) => renderLog(line, "zh") === "   🧾 其他支出：20 金币"),
    "the new ledger line reads in Chinese",
  );
});

test("the income tax line reports the rate actually charged", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("smugglers_hold"), null, []);
  s.phase = 4;
  s.money = 1000;
  s.roundRevenue = 300;
  s.roundCosts = 150;
  const logs: LogLine[] = [];
  skipUpgrade(s, logs);
  assert(
    english(logs).includes("🏛️ Income Tax Paid (12%): 18 Gold"),
    "the log shows the effective 12% rate, not the nominal 10%",
  );
});

test("a profit too small to tax is never called no profit", () => {
  const taxLine = (revenue: number) => {
    const s = freshState();
    s.phase = 4;
    s.roundRevenue = revenue;
    s.roundCosts = 100;
    const before = s.money;
    const logs: LogLine[] = [];
    skipUpgrade(s, logs);
    assertEqual(s.money, before, `${revenue - 100} Gold of profit: no tax`);
    return logs.map((l) => l.key).filter((key) => key.startsWith("tax."));
  };
  assertEqual(taxLine(109).join(), "tax.tooSmall", "9 Gold of profit");
  assertEqual(taxLine(100).join(), "tax.noProfit", "none at all");
  assertEqual(taxLine(60).join(), "tax.noProfit", "a loss");
});

test("a crew of only charter artisans can still be offered Artisan's Inspiration", () => {
  const s = freshState("open_waters", 6);
  s.workers.potter.push({
    task: null,
    producedCount: 0,
    isSkilled: false,
  });
  let offered = false;
  for (let i = 0; i < 300 && !offered; i++) {
    // Each iteration needs its own seed, or all 300 drafts are the same draw.
    s.seedBase = `inspiration-test:${i}`;
    startBoonDrafting(s, []);
    offered = s.boonChoices.some((b) => b.id === "artisan_inspiration");
  }
  assert(offered, "offered at least once in 300 drafts");
});

suite("coverage cross check");

test("every Boon and Module has a passing effect test", () => {
  const ids = [...BOONS, ...MODULES].map((card) => card.id);
  assertArrayEqual([...audited], ids, "missing, stale or duplicate effect IDs");
});

test("effect names, amounts and odds agree in both card languages and glossaries", () => {
  const figures = (text: string) =>
    text
      .replace(/八五折/g, "15%")
      .replace(/两成/g, "20%")
      .replace(/\bone (?=extra|free)/gi, "1 ")
      .replace(/\bhalf\b|halved|even chance|减半|一半|五成/gi, "50%")
      .match(/\d+%?/g) ?? [];
  for (const card of [...BOONS, ...MODULES, ...CURIOS, ...EDICTS, ...BURDENS]) {
    assert(!!card.nameZh && !!card.descZh, `${card.id} missing Chinese text`);
    assert(!/\p{Script=Han}/u.test(card.name + card.desc), card.id);
    assert(!/[a-z]/i.test(card.nameZh + card.descZh), card.id);
    assertEqual(GLOSSARY[card.name], card.desc, card.id);
    assertEqual(GLOSSARY_ZH[card.name], card.descZh, card.id);
    assertArrayEqual(figures(card.descZh), figures(card.desc), card.id);
  }
});

test("loading a lost Boon draft restores its seeded offer without a second charge", () => {
  for (const swapped of [false, true]) {
    const g = freshState();
    g.money = 45;
    g.seedBase = ctx.seedBase;
    startBoonDrafting(g, []);
    if (swapped) swapBoonChoices(g, []);
    const ids = g.boonChoices.map((b) => b.id);
    const money = g.money;
    g.boonChoices = [boon("moonlit_auction")];
    g.pendingReady = { phase: "5", round: 1, boonId: "moonlit_auction" };
    normalizeHorizonFields(g, { mode: "classic" });
    restoreBoonDraft(g);
    assertArrayEqual(
      g.boonChoices.map((b) => b.id),
      ids,
      "the seeded draft returns",
    );
    assert(!g.pendingReady, "a missing Boon cannot keep the player ready");
    assertEqual(g.money, money, "no second charge");
    assertEqual(g.boonSwapUsed, swapped, "swap availability");
    g.boonChoices = [boon(ids[0])];
    g.pendingReady = { phase: "5", round: 1, boonId: ids[0] };
    restoreBoonDraft(g);
    assertEqual(g.boonChoices.length, 1, "a surviving hand stays intact");
    assertEqual(g.pendingReady?.boonId, ids[0], "a valid vote survives");
  }
});

test("a Ministry of Rites save keeps its skip vote and never deals Boons", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  g.currentRound = 4;
  g.assessments = [
    {
      leg: 1,
      round: 4,
      final: false,
      edict: "ministry_of_rites",
      demand: { kind: "tribute", gold: 70 },
    },
  ];
  g.phase = 5;
  g.boonChoices = [boon("silk_wind")];
  g.pendingReady = { phase: "5", round: 4 };
  restoreBoonDraft(g);
  assertEqual(g.boonChoices.length, 0, "no draft");
  assert(!!g.pendingReady, "the vote to skip survives");
});

test("a stale offer cannot jump a tier, duplicate a wind or bypass the artisan requirement", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    origin: "wind_keeper",
  });
  g.phase = 5;
  g.windBoonId = "emergency_loan";
  const invalid = ["moonlit_auction", "artisan_inspiration", "emergency_loan"];
  g.boonChoices = [...invalid, "silk_wind", "silk_wind"].map(boon);
  const before = JSON.stringify(g);
  for (const id of invalid) selectBoon(g, ctx, id, []);
  assertEqual(JSON.stringify(g), before, "no late grant or phase transition");
  normalizeHorizonFields(g, { mode: "horizon" });
  assertArrayEqual(
    g.boonChoices.map((b) => b.id),
    ["silk_wind"],
    "eligible choices",
  );
  selectBoon(g, ctx, "silk_wind", []);
  assertEqual(g.phase, 1, "valid choice starts the market");
});

test("saved fittings and active Boons reload current rules without repeating instant rewards", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    origin: "wind_keeper",
  });
  g.shipLevel = 3;
  g.activeBoonId = "emergency_loan";
  g.windBoonId = "hemp_monopoly";
  g.modifierFlags = { hemp_price_reduction: 99, bills_waived: 1 };
  const network = mod("brokers_network");
  g.equippedModules = [
    { ...network, name: "obsolete", line: "loom", descZh: "outdated" },
    mod("bulk_hauler"),
    mod("overdrive_engine"),
  ];
  g._draftChoices = [
    network,
    mod("salvage_crane"),
    mod("watertight_bulkheads"),
  ];
  g._newModule = network;
  g.phase = "module_swap";
  const funds = g.money;
  normalizeHorizonFields(g, { mode: "horizon" });
  assertEqual(g.money, funds, "no second instant payment");
  assertEqual(
    g.modifierFlags.hemp_price_reduction,
    2,
    "rebuilt carried effect",
  );
  assertEqual(g.modifierFlags.bills_waived, 1, "Jade Cicada waiver survives");
  assertEqual(g.equippedModules[0].name, network.name, "English");
  assertEqual(g.equippedModules[0].descZh, network.descZh, "Chinese");
  assertEqual(lineCounts(g).loom, 1, "only Hemp Monopoly lights Loom");
  assertEqual(lineCounts(g).broker, 1, "Network restored to Broker");
  assertEqual(g.shipUpgradePenalty, 15, "rigging surcharge");
  assertEqual(g.maintenancePenalty, 10, "engine surcharge");
  g.phase2DemandTags = ["Silk", "Hemp"];
  assertEqual(rumorQuote(g).cost, 4, "two rumors at 2 Gold");
  assertEqual(
    g.phase as GameState["phase"],
    "module_draft",
    "back out of stale replacement",
  );
  assertArrayEqual(
    g._draftChoices!.map((m) => m.id),
    ["salvage_crane"],
    "installed and future tier choices removed",
  );
  normalizeHorizonFields(g, { mode: "horizon", dailyKey: "2026-12-26" });
  assertEqual(g._draftChoices!.length, 0, "Daily Voyages use Renown 1");
  const before = JSON.stringify(g);
  equipModule(g, network, 1, []);
  equipModule(g, mod("salvage_crane"), 99, []);
  assertEqual(
    JSON.stringify(g),
    before,
    "duplicate and invalid replacements are inert",
  );
});

test("every good, artisan, trait, and entity has both EN and ZH glossary entries", () => {
  const keys = [
    ...ITEMS,
    ...WORKER_TYPES.map((w) => w.label),
    ...Object.values(CHART_TRAIT_INFO).map((t) => t.name),
    ...BOONS.map((b) => b.name),
    ...MODULES.map((m) => m.name),
    ...CURIOS.map((c) => c.name),
    ...EDICTS.map((e) => e.name),
    ...BURDENS.map((b) => b.name),
    ...ORIGINS.map((o) => o.name),
    ...SEALS.map((s) => s.name),
    ...PORTS_TIER0,
    ...PORTS_TIER1,
    ...PORTS_TIER2,
    ...TRADE_LINES.map((l) => `${l.name} line`),
    "Emperor's Mandate",
    "Broker's Favor",
    "Guaranteed",
  ];
  const missingEn = keys.filter((k) => !GLOSSARY[k]?.trim());
  const missingZh = keys.filter((k) => !GLOSSARY_ZH[k]?.trim());
  assert(
    missingEn.length === 0,
    `Missing English glossary entries: ${missingEn.join(", ")}`,
  );
  assert(
    missingZh.length === 0,
    `Missing Chinese glossary entries: ${missingZh.join(", ")}`,
  );
});

suite("Jade Curios and Trade Lines");

test("Renown opens the right Curios for every tier, with the Daily pool held at level 1", () => {
  const releases: [number, string[]][] = [
    [
      1,
      [
        "weavers_thimble",
        "silkworm_basket",
        "dragon_kiln_ember",
        "glaziers_seal",
        "tide_table",
        "lacquered_hull",
        "celadon_lantern",
        "teahouse_token",
      ],
    ],
    [
      3,
      ["monsoon_pennant", "spice_scale", "rice_wine_cask", "foremans_whistle"],
    ],
    [5, ["lacquer_ledger", "quanzhou_abacus", "jade_cicada", "imperial_writ"]],
    [7, ["hundred_patch_robe"]],
    [9, ["empty_gourd"]],
    [11, ["twin_carp_casket"]],
    [13, ["cricket_cage"]],
    [15, ["incense_clock"]],
    [17, ["chicken_cup"]],
    [19, ["lubans_rule"]],
  ];
  for (const tier of ["fair_winds", "open_waters", "monsoon"] as const) {
    for (let level = 1; level <= 21; level++) {
      for (const voyage of ["ordinary", "narrow", "daily"]) {
        const dailyKey = voyage === "daily" ? "2026-07-05" : null;
        const seal = voyage === "narrow" ? 7 : 0;
        const game = createInitialGameState(0, level, 0, tier, {
          mode: "horizon",
          solo: true,
          dailyKey,
          seal,
        });
        const expected = releases
          .flatMap(([at, ids]) => (at <= (dailyKey ? 1 : level) ? ids : []))
          .filter((id) => tier !== "fair_winds" || id !== "spice_scale");
        const label = `${tier}/${voyage}/Renown ${level}`;
        rollHorizonVoyage(game, ctx);
        assertArrayEqual(game.curioDeck, expected, label);
        assertEqual(tidingDraws(game).curios, expected.length, label);
        const first = game.curioDeck.slice(0, seal ? 2 : 3);
        dealCurioOffer(game, []);
        normalizeHorizonFields(game, { mode: "horizon", seal });
        assertEqual(game.curioChoices.join(), first.join(), label);
        chooseCurio(game, first[0], []);
        assertEqual(tidingDraws(game).curios, expected.length - 1, label);
        assert(
          first.every((id) => !game.curioDeck.includes(id)),
          label,
        );
      }
    }
  }
});

test("a damaged save cannot light a line twice with one Curio or offer it back", () => {
  const game = createInitialGameState(0, 20, 0, "monsoon", { mode: "horizon" });
  game.phase = "curio_draft";
  game.curios = ["quanzhou_abacus", "quanzhou_abacus"];
  game.curioChoices = ["quanzhou_abacus"];
  game.curioDeck = ["tide_table", "tide_table", "jade_cicada", "cricket_cage"];
  normalizeHorizonFields(game, { mode: "horizon" });
  assertEqual(
    calcIncomeTax(game, 100),
    10,
    "a single Abacus cannot cut income tax",
  );
  assertEqual(game.curios.length, 1, "one piece on the shelf");
  assertEqual(
    game.curioChoices.length,
    0,
    "a stale tray permits the empty tray exit",
  );
  game.phase = 3;
  dealCurioOffer(game, []);
  assertEqual(
    game.curioChoices.join(),
    "tide_table,jade_cicada,cricket_cage",
    "ordered unique draw",
  );
  chooseCurio(game, "jade_cicada", []);
  assertEqual(
    game.curios.join(),
    "quanzhou_abacus,jade_cicada",
    "the choice still works",
  );
});

test("a legacy duplicate install cannot light Freight or charge its penalty twice", () => {
  for (const id of ["bulk_hauler", "overdrive_engine"]) {
    const g = createInitialGameState(0, 1, 0, "open_waters", {
      mode: "horizon",
    });
    g.shipLevel = 2;
    g.equippedModules = [mod(id), mod(id)];
    g.shipUpgradePenalty = id === "bulk_hauler" ? 30 : 0;
    g.maintenancePenalty = id === "overdrive_engine" ? 20 : 0;
    const saved: GameState = JSON.parse(JSON.stringify(g));
    normalizeHorizonFields(saved, { mode: "horizon" });
    assertEqual(lineCounts(saved).freight, 1, "one distinct Freight piece");
    assertEqual(
      calcTransportCost(saved, 10),
      id === "bulk_hauler" ? 0 : 5,
      "one module discount without the two-piece bonus",
    );
    assertEqual(saved.equippedModules.length, 1, "one occupied slot");
    assertEqual(saved.shipUpgradePenalty, id === "bulk_hauler" ? 15 : 0, id);
    assertEqual(
      saved.maintenancePenalty,
      id === "overdrive_engine" ? 10 : 0,
      id,
    );
    equipModule(saved, mod("silk_monopoly"), 0, []);
    assertEqual(
      saved.shipUpgradePenalty + saved.maintenancePenalty,
      0,
      "no residual penalty",
    );
  }
});

test("a damaged duplicate Wind Keeper carry counts once without erasing a distinct piece", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    origin: "wind_keeper",
  });
  g.activeBoonId = g.windBoonId = "merchant_charm";
  normalizeHorizonFields(g, { mode: "horizon" });
  assertEqual(calcIncomeTax(g, 100), 10, "one Charm cannot light Ledger");
  assertEqual(
    g.activeBoonId,
    "merchant_charm",
    "the current boon can still carry",
  );
  g.windBoonId = "emergency_loan";
  normalizeHorizonFields(g, { mode: "horizon" });
  assertEqual(calcIncomeTax(g, 100), 8, "distinct Ledger pieces still stack");
});

test("a restored Prince can hand over only an active Curio", () => {
  const game = createInitialGameState(0, 20, 0, "monsoon", {
    mode: "horizon",
    origin: "fallen_prince",
  });
  game.phase = "curio_draft";
  game.curioTribute = true;
  game.curios = ["imperial_writ", "tide_table"];
  game.curiosSpent = ["imperial_writ"];
  game.curioChoices = ["imperial_writ", "jade_cicada", "tide_table"];
  normalizeHorizonFields(game, { mode: "horizon" });
  chooseCurio(game, "imperial_writ", []);
  assertEqual(
    game.curioChoices.join(),
    "tide_table",
    "only an active piece can leave",
  );
  chooseCurio(game, "tide_table", []);
  assertEqual(
    game.curios.join(),
    "imperial_writ",
    "spent Writ remains on the shelf",
  );
  assertEqual(String(game.phase), "4", "continue to the Shipyard");
});

test("Temple Curios identify their Trade Line progress before the purchase", () => {
  const game = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  const seed = { seedBase: "temple:20" };
  game.curios = ["foremans_whistle"];
  game.curioDeck = ["incense_clock", "jade_cicada"];
  startCharting(game, [], seed);
  choosePortOfCall(game, "Quanzhou Port", []);
  const chart = createElement(SeaChart, {
    game,
    ctx: seed,
    act: noop,
    members: [],
    phaseSync: idlePhaseSync,
  });
  const html = renderToStaticMarkup(
    createElement(TooltipProvider, null, chart),
  );
  assert(html.includes("Incense Clock"), "the Temple is open");
  assert(html.includes('data-trade-line="crew"'), "Clock names its line");
  assert(html.includes('data-trade-line-count="1"'), "one piece aboard");
  assertEqual(
    html.match(/data-trade-line=/g)?.length,
    1,
    "Cicada belongs to no line",
  );
});

test("every module replacement changes Trade Lines only on confirmation", () => {
  // Back each module's line with one or two permanent pieces. Switching
  // lines transfers the first bonus or capstone. A same-line swap keeps it.
  // Leave Luban's Rule out so the single level-one slot is always full.
  for (const old of MODULES) {
    for (const next of MODULES) {
      if (next.id === old.id) continue;
      for (const n of [1, 2]) {
        const game = createInitialGameState(0, 20, 0, "monsoon", {
          mode: "horizon",
        });
        game.currentRound = 13;
        game.shipLevel = 1;
        game.curios = [...new Set([old.line, next.line])].flatMap((line) =>
          CURIOS.filter((c) => c.line === line && c.id !== "lubans_rule")
            .slice(0, n)
            .map((c) => c.id),
        );
        equipModule(game, old, null, []);
        game.phase = "module_draft";
        game._draftChoices = [next];
        const label = `${old.id} to ${next.id} with ${n} Curios per line`;
        handleModuleSelect(game, 0, []);
        assertEqual(String(game.phase), "module_swap", label);
        const threshold = n === 1 ? 2 : 3;
        for (const { id } of TRADE_LINES)
          assertEqual(lineLit(game, id, threshold), id === old.line, label);

        const saved: GameState = JSON.parse(JSON.stringify(game));
        normalizeHorizonFields(saved, { mode: "horizon" });
        finalizeModuleSwap(saved, 0, []);
        assertEqual(saved.equippedModules[0].id, next.id, label);
        for (const { id } of TRADE_LINES)
          assertEqual(lineLit(saved, id, threshold), id === next.line, label);
      }
    }
  }
});

test("a Tiding at a Temple cannot leave its prize on sale", () => {
  // Reduced from Open Waters, round 5, seed temple:11836.
  const s = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
  });
  const seed = { seedBase: "temple:11836" };
  s.currentRound = 5;
  s.curios = ["foremans_whistle"];
  s.curioDeck = ["incense_clock", "lacquer_ledger", "lacquered_hull"];
  startCharting(s, [], seed);
  choosePortOfCall(s, "Hangzhou Port", []);
  const original = [...s.templeCurioChoices];
  assertEqual(original.join(), "incense_clock,lacquer_ledger", "original tray");
  assert(
    resolveTiding(s, seed, "recover", []),
    "recover the scholar's satchel",
  );
  assert(s.curios.includes("incense_clock"), "the Tiding gave the Clock");
  const offered = "lacquer_ledger,lacquered_hull";
  assertEqual(s.templeCurioChoices.join(), offered, "both offers can be taken");

  const saved = structuredClone(s);
  saved.templeCurioChoices = original; // Saved before the tray was refreshed.
  normalizeHorizonFields(saved, { mode: "horizon" });
  assertEqual(saved.templeCurioChoices.join(), offered, "restored tray");
  const before = saved.money;
  takeTempleCurio(saved, "incense_clock", []);
  assertEqual(saved.money, before, "a stale click costs nothing");
  takeTempleCurio(saved, "lacquered_hull", []);
  assertEqual(saved.money, before - 60, "one leg two purchase");
  assert(saved.curios.includes("lacquered_hull"), "replacement bought");
  assertEqual(saved.templeCurioChoices.length, 0, "purchase closes the tray");
});

for (const origin of ["free_trader", "silk_heiress", "wind_keeper"] as const) {
  test(`every Curio, module and boon triple lights and expires on time for ${origin}`, () => {
    for (const c of CURIOS) {
      for (const m of MODULES) {
        for (const b of BOONS) {
          const s = createInitialGameState(0, 20, 0, "monsoon", {
            mode: "horizon",
            origin,
          });
          s.shipLevel = 1;
          s.currentRound = 13;
          s.curios = [c.id];
          s.equippedModules = [m];
          applyBoon(s, b, []);
          const lit = lineCounts(s);
          for (const { id } of TRADE_LINES) {
            const expected =
              Number(c.line === id) +
              Number(m.line === id) +
              Number(b.line === id);
            const first = origin === "silk_heiress" && id === "loom" ? 1 : 2;
            const key = [c.id, m.id, b.id, id].join("/");
            assertEqual(lit[id], expected, key);
            assertEqual(lineLit(s, id, 2), expected >= first, key);
            assertEqual(lineLit(s, id, 3), expected > first, key);
          }
          s.phase = 4;
          skipUpgrade(s, [], ctx);
          if (!b.line) continue;
          if (origin === "wind_keeper") {
            assertEqual(lineCounts(s)[b.line], lit[b.line], b.id);
            s.phase = 4;
            skipUpgrade(s, [], ctx);
          }
          assertEqual(lineCounts(s)[b.line], lit[b.line] - 1, b.id);
        }
      }
    }
  });
}

const ok = summary();
process.exit(ok ? 0 : 1);
