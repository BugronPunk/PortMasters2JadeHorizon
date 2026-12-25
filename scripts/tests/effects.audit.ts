// Effect audit: every Boon and every Ship Module, every distinct modifier
// each one carries, verified against the live BOONS/MODULES data (not a
// hand copied assumption of what they do) and driven through the real
// engine functions that are supposed to react to them.
//
// Chance based effects (Salvage Crane, Tax Evasion's audit, the corrupt
// broker) draw from the engine's named seeded streams, so each case finds a
// seedBase whose stream lands on the side of the threshold it needs instead
// of running N trials and eyeballing the result. The seed is fixed, so the
// branch is proven deterministically every run.
//
// Tally: 8 tier0 boons (1 modifier each) + 8 tier0 modules (15 modifiers,
// several carry two) + 3 tier1 boons + 3 tier1 modules + 3 tier2 boons
// (4 modifiers, deep_sea_escort_pact carries two) + 3 tier2 modules = 36
// distinct effects audited below.
//
// Run with: npx tsx scripts/tests/effects.audit.ts
import type { LogLine } from "../../src/lib/game/logEntry";
import {
  suite,
  test,
  assert,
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
  completeOrder,
  equipModule,
  payMaintenance,
  quoteOrder,
  raidChance,
  raidOutcome,
  hireQuote,
  hireWorker,
  rumorQuote,
  skipUpgrade,
  startBoonDrafting,
  upgradeShip,
  resolvePirateAttack,
  startPhase1,
  startPhase2,
} from "../../src/lib/game/engine";
import {
  CHART_TRAIT_INFO,
  createInitialGameState,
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

// Mirrors completeOrder's real sequencing for a single item product order:
// VAT is computed and subtracted from the ORIGINAL reward first, and only
// then do the percentage reward bonuses (silk_monopoly, charter_order_bonus,
// bureau_token, exotic_order_bonus) stack on what's left, never the other
// way around. `boosts` are applied in the order completeOrder would apply
// them. Transport is a separate deduction from state.money, not part of
// `reward`, so it comes off the total independently at the end. Built on
// the already audited calcVAT/calcTransportCost rather than working their
// formulas out again, so this only exercises completeOrder's own composition.
function expectedProductOrderDelta(
  state: GameState,
  product: string,
  reward: number,
  required: number,
  hasSilk: boolean,
  boosts: number[],
): number {
  const unitVat = calcVAT(state, product, reward / required);
  let r = reward - unitVat * required;
  for (const pct of boosts) r += Math.floor(r * pct);
  const transport = calcTransportCost(state, required, hasSilk);
  return r - transport;
}

// Tier 0 boons (8 effects)
suite("tier0 boons");

test("silk_wind: halves transport cost only for orders carrying Silk", () => {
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
});

test("favorable_tides: flat -4 Gold transport, floored at 5", () => {
  const s = freshState();
  applyBoon(s, boon("favorable_tides"), []);
  assertEqual(calcTransportCost(s, 10), 16, "10 items: 20 - 4 = 16");
});

test("merchant_charm: 15% off every port purchase card", () => {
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

test("artisan_inspiration: +1 item produced by every working artisan this round", () => {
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
});

test("emergency_loan: +40 Gold applied immediately on selection, not deferred", () => {
  const s = freshState();
  const before = s.money;
  applyBoon(s, boon("emergency_loan"), []);
  assertEqual(
    s.money,
    before + 40,
    "money credited the instant the boon is applied",
  );
});

test("tax_shelter: income tax rate overridden to 5%", () => {
  const s = freshState();
  applyBoon(s, boon("tax_shelter"), []);
  assertEqual(
    calcIncomeTax(s, 200),
    10,
    "floor(200*0.05)=10, not the default floor(200*0.10)=20",
  );
});

test("hemp_monopoly: Hemp costs 2 Gold less per unit at the port", () => {
  const s = freshState();
  applyBoon(s, boon("hemp_monopoly"), []);
  const card: ResourceCard = {
    id: 0,
    port: "Quanzhou Port",
    resources: [{ type: "Hemp", quantity: 4, price: 5 }],
    totalCost: 20,
    isProductCard: false,
  };
  assertEqual(explainCardPrice(s, card).final, 12, "20 - (4 units * 2g) = 12");
});

test("master_apprentice: halves worker wages for the round", () => {
  const s = freshState();
  applyBoon(s, boon("master_apprentice"), []);
  assertEqual(getHireCost(s, "weaver"), Math.floor(8 * 0.5), "floor(8*0.5)=4");
});

// Tier 0 modules (15 effects across 8 modules)
suite("tier0 modules");

test("smugglers_hold: -15% purchase cost, +20% income tax", () => {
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

test("bulk_hauler: -1 Gold transport per item, +15 Gold to every ship upgrade", () => {
  const s = freshState();
  s.shipLevel = 1; // required so equipModule can install rather than demand a swap; also grants its own 5g discount
  equipModule(s, mod("bulk_hauler"), null, []);
  assertEqual(
    calcTransportCost(s, 10),
    5,
    "transport: 20 - 5 (ship lvl1) - 10 (bulk_hauler, 1g/item) = 5",
  );
  const before = s.money;
  const baseCost = s.shipUpgradeCost[s.shipLevel];
  upgradeShip(s, []);
  assertEqual(
    before - s.money,
    baseCost + 15,
    "upgrade cost includes the +15 penalty",
  );
});

test("artisans_workshop: +1 item produced, wages +20%", () => {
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

test("tax_evasion: income tax & VAT halved, 15% audit chance costs 20 Gold on order complete", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("tax_evasion"), null, []);
  assertEqual(calcIncomeTax(s, 100), 5, "income tax halved: floor(10*0.5)=5");
  // Sachet break even is 52 (see unit.game.ts); 152 -> taxable 100 -> vat 5 -> halved 2
  assertEqual(calcVAT(s, "Sachet", 152), 2, "VAT halved: floor(5*0.5)=2");

  const s2 = freshState();
  s2.shipLevel = 1;
  equipModule(s2, mod("tax_evasion"), null, []);
  s2.inventory["Hemp"] = 10;
  s2.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Hemp", required: 2 }],
      reward: 50,
      isProductOrder: false,
    }),
  ];
  const moneyBefore = s2.money;
  const transport2 = calcTransportCost(s2, 2);
  s2.seedBase = seedBaseForRoll(s2, "order:0:audit", (r) => r < 0.15);
  completeOrder(s2, 0, []);
  assertEqual(
    s2.money,
    moneyBefore - transport2 + 50 - 20,
    "audit roll under 0.15: the order pays, then 20 Gold is lost",
  );

  const s3 = freshState();
  s3.shipLevel = 1;
  equipModule(s3, mod("tax_evasion"), null, []);
  s3.inventory["Hemp"] = 10;
  s3.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Hemp", required: 2 }],
      reward: 50,
      isProductOrder: false,
    }),
  ];
  const moneyBefore3 = s3.money;
  const transport3 = calcTransportCost(s3, 2);
  s3.seedBase = seedBaseForRoll(s3, "order:0:audit", (r) => r >= 0.15);
  completeOrder(s3, 0, []);
  assertEqual(
    s3.money,
    moneyBefore3 - transport3 + 50,
    "audit roll at or above 0.15: no audit, plain net of reward minus freight",
  );
});

test("silk_monopoly: Silk freight waived, Silk product orders pay +20%", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("silk_monopoly"), null, []);
  assertEqual(calcTransportCost(s, 10, true), 0, "silk freight waived");
  s.inventory["Brocade"] = 5;
  // A reward large enough that the per unit VAT doesn't floor to 0, so this
  // actually exercises "VAT first, then the +20% on what's left" rather than
  // passing by coincidence on a margin too thin to tell the two orders apart.
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Brocade", required: 2 }],
      reward: 300,
      isProductOrder: true,
    }),
  ];
  const before = s.money;
  const expected = expectedProductOrderDelta(s, "Brocade", 300, 2, true, [0.2]);
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "reward boosted 20% AFTER VAT is deducted, freight waived",
  );
});

test("silk_monopoly: raw Silk orders also travel free and pay +20%", () => {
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
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    120,
    "raw Silk: 20% bonus with no VAT and no freight",
  );
});

test("brokers_network: each rumor costs 2 Gold and a purchase reveals 2", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("brokers_network"), null, []);
  assertEqual(s.intelCost, 2, "intel cost dropped to 2");
  s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
  const before = s.money;
  purchaseIntel(s, []);
  assertEqual(s.revealedIntel.length, 2, "two rumors revealed per purchase");
  assertEqual(
    before - s.money,
    4,
    "both charged at the discounted 2g rate: 2*2=4",
  );
});

test("salvage_crane: 30% chance to refund an order's freight on completion", () => {
  const s = freshState();
  s.shipLevel = 1;
  equipModule(s, mod("salvage_crane"), null, []);
  s.inventory["Hemp"] = 10;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Hemp", required: 2 }],
      reward: 50,
      isProductOrder: false,
    }),
  ];
  const transport = calcTransportCost(s, 2);
  const before = s.money;
  s.seedBase = seedBaseForRoll(s, "order:0:salvage", (r) => r < 0.3);
  completeOrder(s, 0, []);
  assertEqual(
    s.money,
    before - transport + 50 + transport,
    "salvage roll under 0.3: refund triggers, freight is returned",
  );

  const s2 = freshState();
  s2.shipLevel = 1;
  equipModule(s2, mod("salvage_crane"), null, []);
  s2.inventory["Hemp"] = 10;
  s2.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Hemp", required: 2 }],
      reward: 50,
      isProductOrder: false,
    }),
  ];
  const transport2 = calcTransportCost(s2, 2);
  const before2 = s2.money;
  s2.seedBase = seedBaseForRoll(s2, "order:0:salvage", (r) => r >= 0.3);
  completeOrder(s2, 0, []);
  assertEqual(
    s2.money,
    before2 - transport2 + 50,
    "salvage roll at or above 0.3: no refund",
  );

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
  completeOrder(free, 0, logs);
  assertEqual(free.money - gold, 60, "the order pays its 20% more");
  assert(
    !logs.some((l) => l.key === "orders.salvage"),
    "and no refund of 0 Gold is announced",
  );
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

test("overdrive_engine: -5 Gold transport, +10 Gold maintenance", () => {
  const s = freshState();
  s.shipLevel = 1; // required so equipModule can install rather than demand a swap; also grants its own 5g discount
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
});

// Tier 1 boons (3 effects) and modules (3 effects)
suite("tier1 boons and modules");

test("farsight: reveals one Broker's rumor for free at the start of Phase 1", () => {
  const s = freshState("open_waters", 4); // tier1 unlocked, farsight is in the pool from here on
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
});

test("kiln_and_forge_guild: Celadon Ware and Bronze Mirror orders pay +15%", () => {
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
    const expected = expectedProductOrderDelta(
      s,
      product,
      100,
      1,
      false,
      [0.15],
    );
    completeOrder(s, 0, []);
    assertEqual(
      s.money - before,
      expected,
      `${product}: reward boosted 15% AFTER VAT is deducted, before freight`,
    );
  }
});

test("kiln_and_forge_guild: does not pay on tier1 raw goods", () => {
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
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    100 - calcTransportCost(s, 1),
    "no Kiln and Forge bonus on a raw charter good",
  );
});

test("frontier_tariff_relief: VAT on finished goods is halved", () => {
  const s = freshState("open_waters", 4);
  applyBoon(s, boon("frontier_tariff_relief"), []);
  assertEqual(
    calcVAT(s, "Sachet", 152),
    2,
    "floor(5*0.5)=2, half the undiscounted VAT of 5",
  );
});

test("bureau_token: tier1 raw and finished goods pay +10%", () => {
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
  const expected = expectedProductOrderDelta(
    s,
    "Bronze Mirror",
    100,
    1,
    false,
    [0.1],
  );
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "reward boosted 10% AFTER VAT is deducted, before freight",
  );
});

test("bureau_token: tier1 raw goods also pay +10%", () => {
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
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    110 - calcTransportCost(s, 1),
    "raw tier1 good paid a 10% bonus with no VAT",
  );
});

test("bureau_token: does not pay on tier2 goods", () => {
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
  const expected = expectedProductOrderDelta(
    s,
    "Foreign Balm",
    100,
    1,
    false,
    [],
  );
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "tier2 goods are outside the Bureau Token's charter lane",
  );
});

test("kiln_cellar: Porcelain Clay and Copper Ore cost 2 Gold less per unit", () => {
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
});

test("ocean_relay: one extra Broker's Whisper rumor, at no extra cost", () => {
  const s = freshState("open_waters", 4);
  s.shipLevel = 1;
  equipModule(s, mod("ocean_relay"), null, []);
  s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
  const before = s.money;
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
});

// Tier 2 boons (4 effects) and modules (3 effects)
suite("tier2 boons and modules");

test("exotic_treasures: Foreign Balm and Pearl String orders pay +15%", () => {
  for (const product of ["Foreign Balm", "Pearl String"]) {
    const s = freshState("open_waters", 9); // tier2 unlocked (opens at round 8), no mandate collision on round 9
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
    const expected = expectedProductOrderDelta(
      s,
      product,
      100,
      1,
      false,
      [0.15],
    );
    completeOrder(s, 0, []);
    assertEqual(
      s.money - before,
      expected,
      `${product}: reward boosted 15% AFTER VAT is deducted, before freight`,
    );
  }
});

test("exotic_treasures: does not pay on tier1 goods", () => {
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
  const expected = expectedProductOrderDelta(
    s,
    "Bronze Mirror",
    100,
    1,
    false,
    [],
  );
  completeOrder(s, 0, []);
  assertEqual(
    s.money - before,
    expected,
    "tier1 goods are outside the Exotic Treasures lane",
  );
});

test("deep_sea_escort_pact: escort fee halved", () => {
  const s = freshState("monsoon", 1); // monsoon escortCostRate 0.15
  applyBoon(s, boon("deep_sea_escort_pact"), []);
  s.money = 200;
  const before = s.money;
  hireEscort(s, []);
  assertEqual(
    before - s.money,
    Math.floor(200 * 0.15 * 0.5),
    "escort cost halved from the base 15% rate",
  );
});

test("deep_sea_escort_pact: pirate raid chance halved", () => {
  // Monsoon round 1 base raid chance is 0.28 (see difficulty.ts). Halved ->
  // 0.14. The same pinned seed gives both states one raid roll strictly
  // between the two, proving the boon changes which side of the roll the
  // raid falls on rather than merely lowering a number.
  const withPact = freshState("monsoon", 1);
  applyBoon(withPact, boon("deep_sea_escort_pact"), []);
  withPact.money = 100;
  const seed = seedBaseForRoll(withPact, "raid", (r) => r > 0.14 && r < 0.28);
  withPact.seedBase = seed;
  resolvePirateAttack(withPact, []);
  assertEqual(
    withPact.money,
    100,
    "roll above the halved 0.14 chance: no raid, Gold untouched",
  );

  const withoutPact = freshState("monsoon", 1);
  withoutPact.money = 100;
  withoutPact.seedBase = seed;
  resolvePirateAttack(withoutPact, []);
  assertEqual(
    withoutPact.money,
    0,
    "the same roll sits below the base 0.28 chance: raid hits, all Gold lost",
  );
});

test("merchants_converge: one extra trade order appears on the board", () => {
  // Round 9: tier2 unlocked (opens round 8) but no Emperor's Mandate scheduled
  // (open_waters mandates fall on 4/8/12), round 8 itself would add a
  // mandate order on top and throw off the plain "+1" count below.
  const s = freshState("open_waters", 9);
  applyBoon(s, boon("merchants_converge"), []);
  const logs: LogLine[] = [];
  startPhase2(s, ctx, logs);
  // marketCountsFor(open_waters, round 9).order === 10 (see difficulty.ts)
  assertEqual(s.customerCards.length, 11, "base 10 + 1 extra order = 11");
  assert(
    english(logs).some((l) => l.includes("Merchants Converge")),
    "log announces the extra order",
  );
});

test("foreign_quarter_pass: Spices and Pearls cost 3 Gold less per unit", () => {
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
});

test("persian_dome_compass: pirate raid risk cut by 30%", () => {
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
  resolvePirateAttack(withCompass, []);
  assertEqual(
    withCompass.money,
    100,
    "roll above the reduced 0.196 chance: no raid",
  );

  const withoutCompass = freshState("monsoon", 1);
  withoutCompass.money = 100;
  withoutCompass.seedBase = seed;
  resolvePirateAttack(withoutCompass, []);
  assertEqual(
    withoutCompass.money,
    0,
    "the same roll sits below the base 0.28 chance: raid hits",
  );
});

test("fleet_of_treasures: Foreign Balm / Pearl String freight is 3 Gold cheaper per unit", () => {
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
  completeOrder(s, 0, []);
  const fullTransport = calcTransportCost(s, 2);
  const discountedTransport = Math.max(0, fullTransport - 2 * 3);
  const vat = calcVAT(s, "Foreign Balm", 100 / 2) * 2;
  assertEqual(
    s.money - before,
    100 - vat - discountedTransport,
    "freight cut by 3g/unit before money moves",
  );
});

// The boons and modules that came with the higher Renown levels
suite("boons and modules of the higher Renown levels");

const linen = (id: number, required: number, reward: number) =>
  order({
    id,
    resources: [{ type: "Linen Clothes", required }],
    reward,
    isProductOrder: true,
  });

test("borrowed_arrows: a raid takes nothing and leaves 40 Gold, a quiet round pays nothing", () => {
  const s = freshState("monsoon", 1);
  applyBoon(s, boon("borrowed_arrows"), []);
  s.money = 100;
  s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.28);
  assertEqual(raidOutcome(s).taken, 0, "the screen says nothing is taken");
  assertEqual(raidOutcome(s).left, 40, "and what the arrows are worth");
  const logs: LogLine[] = [];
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
  resolvePirateAttack(quiet, []);
  assertEqual(quiet.money, 100, "no raid, no arrows");
});

test("borrowed_arrows: an escort keeps the raid away, so no arrows are left", () => {
  const s = freshState("monsoon", 1);
  applyBoon(s, boon("borrowed_arrows"), []);
  s.money = 100;
  s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.28);
  hireEscort(s, []);
  const afterFee = s.money;
  resolvePirateAttack(s, []);
  assertEqual(s.money, afterFee, "the raid never happens");
});

test("borrowed_east_wind: 5 Gold off freight for each order already completed, to zero", () => {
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
  // Settled order by order, the second one travels cheaper than the first.
  const t = freshState();
  applyBoon(t, boon("borrowed_east_wind"), []);
  t.inventory["Hemp"] = 10;
  t.customerCards = [0, 1].map((id) =>
    order({ id, resources: [{ type: "Hemp", required: 5 }], reward: 50 }),
  );
  const paid = [0, 1].map((id) => {
    const quoted = quoteOrder(t, t.customerCards[id]).net;
    const before = t.money;
    completeOrder(t, id, []);
    assertEqual(t.money - before, quoted, `order ${id} pays its quote`);
    return t.money - before;
  });
  assertEqual(paid.join(","), "40,45", "the second order saves 5 Gold");
});

test("kiln_transmutation: a kiln batch doubles whole on its own roll, cloth never does", () => {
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
  const lucky = smithy((r) => r < 0.5);
  assertEqual(lucky.s.inventory["Celadon Ware"], 4, "a skilled pair doubled");
  assertEqual(lucky.s.inventory["Linen Clothes"], 2, "the loom is untouched");
  assert(
    lucky.lines.some((l) => l.includes("Kiln Transmutation")),
    "the ledger names it",
  );
  assertEqual(
    smithy((r) => r >= 0.5).s.inventory["Celadon Ware"],
    2,
    "the other half of the time it does not",
  );
  assertEqual(
    smithy((r) => r < 0.5, false).s.inventory["Celadon Ware"],
    2,
    "and never without the boon",
  );
});

test("moonlit_auction: only the highest priced order pays 20% more, and it stays the same order", () => {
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
  completeOrder(s, 1, []);
  assertEqual(
    s.money - before,
    expectedProductOrderDelta(s, "Linen Clothes", 100, 1, false, [0.2]),
    "paid after VAT, like every other bonus",
  );
  assertEqual(auctioned(), "1", "completing it does not pass the auction on");
  // A captain writes a Broker's Favor, so it can never take the auction.
  s.customerCards.push({ ...linen(3, 1, 500), isBrokerFavor: true });
  assertEqual(auctioned(), "1", "a Broker's Favor is left out");
});

test("mulberry_deck: 1 Silk a round, one more for every 4 aboard, up to 3", () => {
  const spun = [0, 3, 4, 7, 8, 40].map((held) => {
    const s = freshState();
    s.shipLevel = 1;
    equipModule(s, mod("mulberry_deck"), null, []);
    s.inventory["Silk"] = held;
    processProduction(s, []);
    return s.inventory["Silk"] - held;
  });
  assertEqual(spun.join(","), "1,1,2,2,3,3", "the deck's own schedule");
});

test("family_quarters: wages fall 1 Gold for each different trade, 4 at most", () => {
  const trades = ["weaver", "master", "sachet_maker", "potter", "coppersmith"];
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
});

test("family_quarters: the wage quoted for a new trade is the wage it draws", () => {
  // The quote used to leave out the trade being hired, 1 Gold too high.
  const s = freshState("open_waters", 8);
  s.shipLevel = 1;
  s.money = 500;
  equipModule(s, mod("family_quarters"), null, []);
  for (const { id } of WORKER_TYPES) {
    for (const hand of ["first", "second"]) {
      const quoted = hireQuote(s, id);
      const logs: LogLine[] = [];
      hireWorker(s, id, logs);
      const line = logs.find((l) => l.key === "workers.hired");
      assertEqual(getHireCost(s, id), quoted, `${hand} ${id}: drawn as quoted`);
      assertEqual(line?.params?.wage, quoted, `${hand} ${id}: and logged`);
    }
  }
});

test("watertight_bulkheads: a raid takes half the purse, rounded down", () => {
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
    resolvePirateAttack(s, []);
    assertEqual(s.money, left, `left from ${purse}`);
  }
});

// What the screens quote is what the engine settles. Every figure a captain
// reads before committing (a freight breakdown, an order's net, the odds and
// fee on the pirate screen, the rumor button's price) comes from an engine
// function, and each is held here to the exact amount the matching action
// then charges or pays.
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

  // Finished goods carry the Merchant's Charm and Smuggler's Hold discounts
  // their market cards charge, in the same order explainCardPrice applies them.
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
    // Both chance rolls are pinned above their thresholds, so neither the
    // Salvage Crane nor the Tax Evasion audit can fire and muddy the
    // comparison between the quote and the settlement.
    s.seedBase = seedBaseWhere(s, [
      { stream: `order:${o.id}:salvage`, predicate: (r) => r >= 0.3 },
      { stream: `order:${o.id}:audit`, predicate: (r) => r >= 0.15 },
    ]);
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
  // Monsoon round 1 at 200 Gold: a 28% raid chance and a 15% escort fee.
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
  hireEscort(pact, []);
  assertEqual(before - pact.money, 15, "hireEscort charges the quoted fee");

  const compass = freshState("monsoon", 1);
  compass.equippedModules.push(mod("persian_dome_compass"));
  assertClose(raidChance(compass), 0.28 * 0.7, 1e-9, "the compass cuts 30%");

  const leaked = freshState("monsoon", 1);
  leaked.brokerTippedPirates = true;
  assertClose(raidChance(leaked), 0.36, 1e-9, "a leak adds 8 points");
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
    purchaseIntel(s, []);
    assertEqual(s.revealedIntel.length, paid + free, `${label}: revealed`);
    assertEqual(money - s.money, cost, `${label}: charged`);
  }
});

test("rumorQuote never sells or prices more rumors than the Broker has left", () => {
  // It used to ask 4 Gold for two rumors with one left, then charge 2.
  for (const [left, paid, free, cost] of [
    [1, 1, 0, 2],
    [2, 2, 0, 4],
    [3, 2, 1, 4],
  ]) {
    const s = freshState("open_waters", 5);
    s.shipLevel = 3;
    equipModule(s, mod("brokers_network"), null, []);
    equipModule(s, mod("ocean_relay"), null, []);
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
  purchaseIntel(thin, []);
  assertEqual(thin.money, 1, "one rumor is paid for");
  assertEqual(thin.revealedIntel.length, 2, "and the free one still arrives");
});

test("the round end income tax counts each cost once", () => {
  // roundCosts already holds the wages and maintenance it breaks out below.
  // Adding them again, as the original build did, would tax 111 instead of
  // the true 150 of profit.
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
  // Tiding losses and temple purchases add to roundCosts without being
  // freight. Before they had their own bucket, they silently inflated the
  // Freight line and made the breakdown disagree with the quote history.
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
  // Smuggler's Hold multiplies the charge after incomeTaxRate is computed.
  // Printing the nominal 10% next to 18 Gold taken overstated how much of
  // the 150 Gold profit the captain kept.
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
  // Weight zero removes a boon from the draft outright, and the weight used
  // to count only the three founding artisans.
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

// Cross check: every Boon and Module in the game data appears in the audit
// checklist below. The list is kept by hand, so it catches a new entry added
// without a matching audit, but it cannot prove that a test still exists.
suite("coverage cross check");

test("every BOONS id appears in the audit checklist", () => {
  const auditedIds = [
    "silk_wind",
    "favorable_tides",
    "merchant_charm",
    "artisan_inspiration",
    "emergency_loan",
    "tax_shelter",
    "hemp_monopoly",
    "master_apprentice",
    "farsight",
    "kiln_and_forge_guild",
    "frontier_tariff_relief",
    "exotic_treasures",
    "deep_sea_escort_pact",
    "merchants_converge",
    "borrowed_arrows",
    "borrowed_east_wind",
    "kiln_transmutation",
    "moonlit_auction",
  ];
  const actualIds = BOONS.map((b) => b.id);
  const missing = actualIds.filter((id) => !auditedIds.includes(id));
  const stale = auditedIds.filter((id) => !actualIds.includes(id));
  assert(
    missing.length === 0,
    `Boons with no audit test: ${missing.join(", ")}`,
  );
  assert(
    stale.length === 0,
    `Audited ids no longer in BOONS (renamed/removed?): ${stale.join(", ")}`,
  );
});

test("every MODULES id appears in the audit checklist", () => {
  const auditedIds = [
    "smugglers_hold",
    "bulk_hauler",
    "artisans_workshop",
    "tax_evasion",
    "silk_monopoly",
    "brokers_network",
    "salvage_crane",
    "overdrive_engine",
    "bureau_token",
    "kiln_cellar",
    "ocean_relay",
    "foreign_quarter_pass",
    "persian_dome_compass",
    "fleet_of_treasures",
    "mulberry_deck",
    "family_quarters",
    "watertight_bulkheads",
  ];
  const actualIds = MODULES.map((m) => m.id);
  const missing = actualIds.filter((id) => !auditedIds.includes(id));
  const stale = auditedIds.filter((id) => !actualIds.includes(id));
  assert(
    missing.length === 0,
    `Modules with no audit test: ${missing.join(", ")}`,
  );
  assert(
    stale.length === 0,
    `Audited ids no longer in MODULES (renamed/removed?): ${stale.join(", ")}`,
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

const ok = summary();
process.exit(ok ? 0 : 1);
