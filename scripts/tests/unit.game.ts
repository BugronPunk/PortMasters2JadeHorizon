import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { guideText, tutorialSteps } from "../../src/lib/game/manual";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Shipyard } from "../../src/components/portmasters/game/phases/Shipyard";
import { Orders } from "../../src/components/portmasters/game/phases/Orders";
import { rumorOffer } from "../../src/components/portmasters/game/GameModals";
import { settleMarks } from "../../src/lib/useMarks";
import { currentAgeId } from "../../src/lib/game/ages";
import { Purchase } from "../../src/components/portmasters/game/phases/Purchase";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { shipNotes } from "../../src/components/portmasters/game/shipNotes";
import { ShipPanel } from "../../src/components/portmasters/game/ShipPanel";
import {
  suite,
  test,
  assert,
  assertEqual,
  assertClose,
  assertArrayEqual,
  summary,
  english,
} from "./harness";
import {
  DIFFICULTIES,
  type Difficulty,
  normalizeDifficulty,
  roundsFor,
  unlockedTierFor,
  marketCountsFor,
  charterOpensOn,
  pirateChanceFor,
  mandateIndexFor,
} from "../../src/lib/game/difficulty";
import {
  unlockedResources,
  unlockedPorts,
  unlockedBoons,
  unlockedModules,
  unlockedWorkerTypes,
  unlockedResourceDraw,
} from "../../src/lib/game/pools";
import {
  RESOURCES_TIER0,
  RESOURCES_TIER1,
  RESOURCES_TIER2,
  COMMODITIES,
  WAGES,
  MERCHANT_RATINGS,
  MODULES,
  RESOURCES,
  PRODUCTS,
  WORD_ON_THE_DOCKS_THRESHOLD,
  WORD_ON_THE_DOCKS_REWARD,
  TIDEWATCH_SURGE_THRESHOLD,
} from "../../src/lib/game/constants";
import {
  calcTransportCost,
  explainTransportCost,
  calcVAT,
  explainVAT,
  calcIncomeTax,
  getHireCost,
  brokersFavorCommission,
  explainCardPrice,
  merchantRatingForScore,
  skipUpgrade,
  upgradeShip,
  hasModule,
  chooseCurio,
  dealCurioOffer,
  equipModule,
  finalizeModuleSwap,
  handleModuleSelect,
  lineCounts,
  startModuleDrafting,
  swapModuleChoices,
  planPurchases,
  portGoods,
  purchaseCard,
  raidChance,
  selectBoon,
  startBoonDrafting,
  startPhase1,
  tallyPurchasesByResource,
  applyHarborPulse,
  applyTidewatchSurge,
  claimWordOnTheDocksReward,
  completeOrder,
  callBrokersFavor,
  planDeliveries,
  rumorQuote,
  purchaseIntel,
  startPhase2,
  quoteOrder,
  receiveRepayment,
  clearRedirectedLoan,
} from "../../src/lib/game/engine";
import {
  createInitialGameState,
  normalizeHorizonFields,
  type GameState,
  type OrderCard,
  type ResourceCard,
} from "../../src/lib/game/types";
import {
  xpRequiredForLevel,
  levelForRenownXP,
  renownStartingGoldBonus,
  parseStatsByDifficulty,
  recordVoyageInStats,
} from "../../src/lib/game/legacy";
import { qualifyingMerits } from "../../src/lib/game/merits";
import { computeHarborPulse, PULSE_CAP } from "../../src/lib/game/harborPulse";
import { productPurchasePrice } from "../../src/lib/game/engine/pricing";
import {
  checkSave,
  describeFindings,
  plausibleCeiling,
  snapshotFromSave,
  MAX_PLAUSIBLE_GOLD_PER_ROUND,
} from "../../src/lib/game/integrity";

function freshState(
  difficulty: "fair_winds" | "open_waters" | "monsoon" = "fair_winds",
): GameState {
  return createInitialGameState(0, 1, 0, difficulty);
}

// Difficulty selectors
suite("difficulty selectors");

test("normalizeDifficulty falls back to fair_winds on garbage input", () => {
  assertEqual(normalizeDifficulty("nonsense"), "fair_winds", "unknown string");
  assertEqual(normalizeDifficulty(undefined), "fair_winds", "undefined");
  assertEqual(normalizeDifficulty(null), "fair_winds", "null");
  assertEqual(normalizeDifficulty(42), "fair_winds", "number");
  assertEqual(
    normalizeDifficulty("monsoon"),
    "monsoon",
    "valid value passes through",
  );
});

test("roundsFor matches each tier's configured voyage length", () => {
  assertEqual(roundsFor("fair_winds"), 8, "fair_winds");
  assertEqual(roundsFor("open_waters"), 12, "open_waters");
  assertEqual(roundsFor("monsoon"), 16, "monsoon");
});

test("tutorial goals match solo eligibility and Horizon survival rules", () => {
  for (const locale of ["en", "zh"] as const)
    for (const solo of [true, false])
      for (const mode of ["classic", "horizon"] as const) {
        const goals = tutorialSteps("fair_winds", mode, solo, locale).find(
          (step) => step.title.includes("🏆"),
        )!.content;
        assertEqual(
          /Sea Master|海上霸主/.test(goals),
          !solo,
          "only the harbor crowns a winner",
        );
        assertEqual(
          /Jade Cicada|翠玉金蝉/.test(goals),
          mode === "horizon",
          "Cicada can cover bills",
        );
        assertEqual(
          /Fleet Rescue|船队救援/.test(goals),
          mode === "horizon" && !solo,
          "Fleet exception",
        );
      }
});

test("the guide describes this voyage's charter or leg openings and the current boon", () => {
  for (const [difficulty, classic, horizon] of [
    ["fair_winds", [], [5]],
    ["open_waters", [4, 8], [5, 9]],
    ["monsoon", [6, 11], [7, 13]],
  ] as const) {
    for (const mode of ["classic", "horizon"] as const) {
      for (const locale of ["en", "zh"] as const) {
        const guide = guideText(difficulty, mode, false, locale);
        const where = `${difficulty} ${mode} ${locale}`;
        if (mode === "horizon") {
          assert(
            !/founding trade|charter opens twice|largest Emperor's Mandates|八回合基础贸易|丝路特许两度扩张|最大的朝廷旨意/.test(
              guide,
            ),
            `${where} includes a Classic summary`,
          );
        }
        const openings = [
          ...guide.matchAll(/^• (?:Round |第 )(\d+)(?::| 回合：)/gm),
        ];
        assertEqual(
          openings.map((m) => m[1]).join(),
          (mode === "classic" ? classic : horizon).join(),
          `${where} opening rounds`,
        );
        assert(
          !guide.includes("为下个回合挑选一项福缘"),
          `${where} delays a boon`,
        );
      }
    }
  }
});

test("the guide quotes the Monsoon broker's leak chance and single raid increase", () => {
  for (const mode of ["classic", "horizon"] as const)
    for (const locale of ["en", "zh"] as const) {
      const guide = guideText("monsoon", mode, false, locale);
      const line = guide
        .split("\n")
        .find(
          (s) => s.includes("30%") && /8 (percentage points|个百分点)/.test(s),
        );
      assert(
        !!line && /once|一次/.test(line),
        `${mode} ${locale} broker warning`,
      );
      const tutorial = tutorialSteps("monsoon", mode, false, locale)
        .map((s) => s.content)
        .join("\n");
      for (const text of [line, tutorial]) {
        assert(
          /Farsight.*never leaks|千里慧眼.*不会泄密/.test(text),
          "Farsight is safe",
        );
        assert(/even free|免费.*也/.test(text), "free Broker rumors can leak");
      }
    }
});

test("Trade Line instructions explain when a replaced module or surrendered curio stops counting", () => {
  for (const locale of ["en", "zh"] as const) {
    const guide = guideText("open_waters", "horizon", false, locale);
    const tutorial = tutorialSteps("open_waters", "horizon", false, locale)
      .map((s) => s.content)
      .join("\n");
    for (const text of [guide, tutorial]) {
      assert(/only while equipped|仅在装配期间/.test(text), "module lifetime");
      assert(/only while aboard|仅在船上时/.test(text), "curio lifetime");
    }
  }
});

test("the shared Horizon guide explains the Fleet exception to the Seal price", () => {
  for (const locale of ["en", "zh"] as const) {
    const guide = guideText("open_waters", "horizon", false, locale);
    assert(
      /Signal Flags.*Seal IV|旗语传令.*玉印 IV/.test(guide),
      "free Fleet swap despite the Seal",
    );
    for (const other of [
      guideText("open_waters", "horizon", true, locale),
      guideText("open_waters", "classic", false, locale),
    ]) {
      assert(
        !/Signal Flags|旗语传令/.test(other),
        "Fleet orders do not apply here",
      );
    }
  }
});

test("a reloaded voyage follows the room's schedule and upkeep through its final round", () => {
  for (const [difficulty, rounds, maintenance] of [
    ["fair_winds", 8, 15],
    ["open_waters", 12, 18],
    ["monsoon", 16, 22],
  ] as const) {
    for (const mode of ["classic", "horizon"] as const) {
      const s = createInitialGameState(0, 1, 0, difficulty, { mode });
      s.maxRounds = rounds === 8 ? 16 : 8;
      s.fixedCost = 99;
      s.shipLevel = 1;
      s.equippedModules = [MODULES.find((m) => m.id === "overdrive_engine")!];
      s.currentRound = rounds;
      s.phase = 4;
      normalizeHorizonFields(s, { mode, seal: 1 });
      assertEqual(s.maxRounds, rounds, `${mode} ${difficulty} rounds`);
      assertEqual(
        s.fixedCost,
        maintenance + (mode === "classic" ? 0 : 3),
        "upkeep",
      );
      assertEqual(s.maintenancePenalty, 10, "keep the ship's own penalty");
      skipUpgrade(s, []);
      assertEqual<GameState["phase"]>(
        s.phase,
        "endgame",
        "ends with the rest of the room",
      );
    }
  }
});

test("leaving the shipyard after a paid upgrade records the work in both languages", () => {
  const s = freshState();
  s.phase = 4;
  const logs: LogLine[] = [];
  upgradeShip(s, logs);
  skipUpgrade(s, logs);
  assertEqual(s.shipLevel, 1, "hull raised");
  assertEqual(s.money, 85, "upgrade paid");
  assert(
    logs.some((line) => line.key === "ship.upgraded"),
    "upgrade recorded",
  );
  for (const locale of ["en", "zh"] as const) {
    const ledger = logs.map((line) => renderLog(line, locale)).join("\n");
    assert(
      ledger.includes(locale === "en" ? "Left the Shipyard" : "已离开船坞"),
      `${locale} records departure without contradicting the upgrade`,
    );
  }
});

test("unlockedTierFor: fair_winds never leaves tier 0", () => {
  for (const round of [1, 4, 8, 100]) {
    assertEqual(unlockedTierFor("fair_winds", round), 0, `round ${round}`);
  }
});

test("unlockedTierFor: open_waters opens tier 1 at round 4, tier 2 at round 8", () => {
  assertEqual(unlockedTierFor("open_waters", 1), 0, "round 1");
  assertEqual(unlockedTierFor("open_waters", 3), 0, "round 3");
  assertEqual(unlockedTierFor("open_waters", 4), 1, "round 4 (charter opens)");
  assertEqual(unlockedTierFor("open_waters", 7), 1, "round 7");
  assertEqual(unlockedTierFor("open_waters", 8), 2, "round 8 (charter opens)");
  assertEqual(unlockedTierFor("open_waters", 12), 2, "round 12");
});

test("unlockedTierFor: monsoon opens tier 1 at round 6, tier 2 at round 11", () => {
  assertEqual(unlockedTierFor("monsoon", 5), 0, "round 5");
  assertEqual(unlockedTierFor("monsoon", 6), 1, "round 6 (charter opens)");
  assertEqual(unlockedTierFor("monsoon", 10), 1, "round 10");
  assertEqual(unlockedTierFor("monsoon", 11), 2, "round 11 (charter opens)");
  assertEqual(unlockedTierFor("monsoon", 16), 2, "round 16");
});

test("marketCountsFor: fair_winds is a flat 6/6 board all voyage", () => {
  for (const round of [1, 4, 8]) {
    const c = marketCountsFor("fair_winds", round);
    assertEqual(c.purchase, 6, `purchase round ${round}`);
    assertEqual(c.order, 6, `order round ${round}`);
  }
});

test("marketCountsFor: open_waters widens 6 -> 8 -> 10 on schedule", () => {
  assertEqual(marketCountsFor("open_waters", 1).purchase, 6, "round 1");
  assertEqual(marketCountsFor("open_waters", 4).purchase, 8, "round 4");
  assertEqual(marketCountsFor("open_waters", 8).purchase, 10, "round 8");
  assertEqual(marketCountsFor("open_waters", 12).purchase, 10, "round 12");
  // order board grows in lockstep with the purchase board
  assertEqual(marketCountsFor("open_waters", 8).order, 10, "order round 8");
});

test("marketCountsFor: monsoon widens 6 -> 8 -> 11 on schedule", () => {
  assertEqual(marketCountsFor("monsoon", 1).purchase, 6, "round 1");
  assertEqual(marketCountsFor("monsoon", 6).purchase, 8, "round 6");
  assertEqual(marketCountsFor("monsoon", 11).purchase, 11, "round 11");
  assertEqual(marketCountsFor("monsoon", 16).purchase, 11, "round 16");
});

test("charterOpensOn fires exactly on tierUnlock rounds, nowhere else", () => {
  assert(!charterOpensOn("fair_winds", 4), "fair_winds never charters");
  assert(charterOpensOn("open_waters", 4), "open_waters round 4");
  assert(charterOpensOn("open_waters", 8), "open_waters round 8");
  assert(!charterOpensOn("open_waters", 5), "open_waters round 5 (no charter)");
  assert(charterOpensOn("monsoon", 6), "monsoon round 6");
  assert(charterOpensOn("monsoon", 11), "monsoon round 11");
});

test("pirateChanceFor: fair_winds is a flat 20% all voyage", () => {
  for (const round of [1, 4, 8]) {
    assertEqual(pirateChanceFor("fair_winds", round, 8), 0.2, `round ${round}`);
  }
});

test("pirateChanceFor: open_waters steps up past the midpoint (round 6 of 12)", () => {
  assertEqual(pirateChanceFor("open_waters", 1, 12), 0.22, "round 1");
  assertEqual(
    pirateChanceFor("open_waters", 6, 12),
    0.22,
    "round 6 (still first half)",
  );
  assertEqual(
    pirateChanceFor("open_waters", 7, 12),
    0.3,
    "round 7 (past midpoint)",
  );
  assertEqual(pirateChanceFor("open_waters", 12, 12), 0.3, "round 12");
});

test("pirateChanceFor: monsoon steps up past the midpoint (round 8 of 16)", () => {
  assertEqual(
    pirateChanceFor("monsoon", 8, 16),
    0.28,
    "round 8 (still first half)",
  );
  assertEqual(
    pirateChanceFor("monsoon", 9, 16),
    0.38,
    "round 9 (past midpoint)",
  );
});

test("mandateIndexFor matches each tier's schedule exactly", () => {
  assertEqual(
    mandateIndexFor("fair_winds", 4),
    undefined,
    "fair_winds never mandates",
  );
  assertEqual(
    mandateIndexFor("open_waters", 4),
    0,
    "open_waters round 4 -> small",
  );
  assertEqual(
    mandateIndexFor("open_waters", 8),
    1,
    "open_waters round 8 -> medium",
  );
  assertEqual(
    mandateIndexFor("open_waters", 12),
    2,
    "open_waters round 12 -> large",
  );
  assertEqual(
    mandateIndexFor("open_waters", 5),
    undefined,
    "open_waters round 5 -> none",
  );
  assertEqual(mandateIndexFor("monsoon", 6), 1, "monsoon round 6 -> medium");
  assertEqual(mandateIndexFor("monsoon", 12), 2, "monsoon round 12 -> large");
  assertEqual(mandateIndexFor("monsoon", 16), 2, "monsoon round 16 -> large");
});

// Content pools
suite("content pools");

test("unlockedResources: fair_winds only ever sees the founding trio", () => {
  for (const round of [1, 4, 8]) {
    assertArrayEqual(
      unlockedResources("fair_winds", round),
      [...RESOURCES_TIER0],
      `round ${round}`,
    );
  }
});

test("unlockedResources: open_waters accumulates tier1 then tier2", () => {
  assertArrayEqual(
    unlockedResources("open_waters", 1),
    [...RESOURCES_TIER0],
    "round 1: tier0 only",
  );
  assertArrayEqual(
    unlockedResources("open_waters", 4),
    [...RESOURCES_TIER0, ...RESOURCES_TIER1],
    "round 4: tier0+1",
  );
  assertArrayEqual(
    unlockedResources("open_waters", 8),
    [...RESOURCES_TIER0, ...RESOURCES_TIER1, ...RESOURCES_TIER2],
    "round 8: tier0+1+2",
  );
});

test("unlockedPorts/Products/Boons/Modules grow in lockstep with the same tier schedule", () => {
  const roundsAndTiers: [string, number, number][] = [
    ["open_waters", 1, 0],
    ["open_waters", 4, 1],
    ["open_waters", 8, 2],
  ];
  for (const [diff, round, tier] of roundsAndTiers) {
    const expectedPortCount = tier === 0 ? 8 : tier === 1 ? 11 : 15;
    const expectedBoonCount = tier === 0 ? 10 : tier === 1 ? 14 : 18;
    const expectedModuleCount = tier === 0 ? 9 : tier === 1 ? 13 : 17;
    assertEqual(
      unlockedPorts(diff, round).length,
      expectedPortCount,
      `${diff} r${round} ports`,
    );
    assertEqual(
      unlockedBoons(diff, round).length,
      expectedBoonCount,
      `${diff} r${round} boons`,
    );
    assertEqual(
      unlockedModules(diff, round).length,
      expectedModuleCount,
      `${diff} r${round} modules`,
    );
  }
});

test("the open port pool holds one name more than the largest board, in every round and mode", () => {
  for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
    for (const mode of ["classic", "horizon"] as const) {
      const voyage = { difficulty, mode };
      for (let round = 1; round <= 16; round++) {
        const counts = marketCountsFor(voyage, round);
        // One card of headroom for Tidewatch Alert or Merchants Converge.
        // Teahouse Token can still add one more on a Horizon board, so the
        // largest boards may repeat a single name.
        const largest = Math.max(counts.purchase, counts.order) + 1;
        assert(
          unlockedPorts(voyage, round).length >= largest,
          `${difficulty} ${mode} r${round}: needs ${largest} port names`,
        );
      }
    }
  }
});

test("unlockedWorkerTypes: gains coppersmith+potter at tier1, perfumer+jeweler at tier2", () => {
  assertEqual(
    unlockedWorkerTypes("fair_winds", 8).length,
    3,
    "fair_winds always 3",
  );
  assertEqual(
    unlockedWorkerTypes("open_waters", 1).length,
    3,
    "open_waters round 1",
  );
  assertEqual(
    unlockedWorkerTypes("open_waters", 4).length,
    5,
    "open_waters round 4 (+coppersmith,potter)",
  );
  assertEqual(
    unlockedWorkerTypes("open_waters", 8).length,
    7,
    "open_waters round 8 (+perfumer,jeweler)",
  );
  const tier1Ids = unlockedWorkerTypes("open_waters", 4).map((w) => w.id);
  assert(tier1Ids.includes("coppersmith"), "coppersmith present at tier1");
  assert(tier1Ids.includes("potter"), "potter present at tier1");
  assert(!tier1Ids.includes("perfumer"), "perfumer absent before tier2");
});

test("unlockedResourceDraw sums to 1.0 at every tier", () => {
  const cases: [string, number][] = [
    ["fair_winds", 1],
    ["open_waters", 4],
    ["open_waters", 8],
    ["monsoon", 6],
    ["monsoon", 11],
  ];
  for (const [diff, round] of cases) {
    const { probs } = unlockedResourceDraw(diff, round);
    const total = probs.reduce((s, p) => s + p, 0);
    assertClose(total, 1.0, 1e-9, `${diff} r${round} draw table sums to 1`);
  }
});

test("unlockedResourceDraw: Fair Winds keeps the exact legacy 0.40/0.35/0.25 table", () => {
  const { items, probs } = unlockedResourceDraw("fair_winds", 8);
  const byItem = Object.fromEntries(items.map((it, i) => [it, probs[i]]));
  assertClose(byItem["Hemp"], 0.4, 1e-9, "Hemp");
  assertClose(byItem["Silk"], 0.35, 1e-9, "Silk");
  assertClose(byItem["Tea"], 0.25, 1e-9, "Tea");
});

// Price / VAT / transport math
suite("price and tax math");

test("calcTransportCost: base formula, ship level discount, floor at 5 (no modules)", () => {
  const s = freshState();
  assertEqual(calcTransportCost(s, 5), 10, "5 items, no ship level: 5*2=10");
  s.shipLevel = 3;
  assertEqual(
    calcTransportCost(s, 5),
    5,
    "5 items, ship level 3: max(5, 10 minus 15) = 5",
  );
});

test("calcTransportCost: bulk_hauler subtracts 1 per item, overdrive_engine subtracts flat 5", () => {
  const s = freshState();
  s.equippedModules = [
    { id: "bulk_hauler", name: "Bulk Hauler Rigging", icon: "🏗️", desc: "" },
  ];
  // 10 items: base 20, bulk_hauler -10 -> 10
  assertEqual(calcTransportCost(s, 10), 10, "bulk_hauler: 20 - 10 items = 10");

  const s2 = freshState();
  s2.equippedModules = [
    { id: "overdrive_engine", name: "Overdrive Engine", icon: "⚙️", desc: "" },
  ];
  assertEqual(calcTransportCost(s2, 10), 15, "overdrive_engine: 20 - 5 = 15");
});

test("calcTransportCost: silk_monopoly zeroes freight only when the order carries Silk", () => {
  const s = freshState();
  s.equippedModules = [
    { id: "silk_monopoly", name: "Silk Road Monopoly", icon: "👘", desc: "" },
  ];
  assertEqual(
    calcTransportCost(s, 10, true),
    0,
    "hasSilk=true -> free freight",
  );
  assertEqual(
    calcTransportCost(s, 10, false),
    20,
    "hasSilk=false -> unaffected",
  );
});

test("explainTransportCost mirrors calcTransportCost's final cost across module combos", () => {
  const combos: string[][] = [
    [],
    ["bulk_hauler"],
    ["overdrive_engine"],
    ["bulk_hauler", "overdrive_engine"],
    ["silk_monopoly"],
  ];
  for (const ids of combos) {
    const s = freshState();
    s.shipLevel = 2;
    s.equippedModules = ids.map((id) => ({ id, name: id, icon: "", desc: "" }));
    for (const hasSilk of [true, false]) {
      const a = calcTransportCost(s, 12, hasSilk);
      const b = explainTransportCost(s, 12, hasSilk).final;
      assertEqual(b, a, `modules=[${ids}] hasSilk=${hasSilk}`);
    }
  }
});

test("calcVAT: no VAT when the margin is zero or negative", () => {
  const s = freshState();
  // Sachet: materials Silk×1 (avg 8) + Tea×2 (avg 12) = 32, worker wage 20 -> break even at 52
  assertEqual(calcVAT(s, "Sachet", 52), 0, "exactly break even");
  assertEqual(calcVAT(s, "Sachet", 40), 0, "below break even");
});

test("calcVAT: 5% of the margin above material + wage cost, floored", () => {
  const s = freshState();
  // taxable = 152 - 32 - 20 = 100 -> vat = floor(100*0.05) = 5
  assertEqual(calcVAT(s, "Sachet", 152), 5, "5% of a 100 Gold margin");
});

test("calcVAT: vat_discount and tax_evasion module stack multiplicatively, each floored in turn", () => {
  const s = freshState();
  s.modifierFlags = { vat_discount: 0.5 };
  // vat = floor(100*0.05) = 5; discount -> floor(5*0.5) = 2
  assertEqual(calcVAT(s, "Sachet", 152), 2, "vat_discount 0.5 halves 5 -> 2");

  const s2 = freshState();
  s2.equippedModules = [
    { id: "tax_evasion", name: "Tax Evasion Ledger", icon: "📕", desc: "" },
  ];
  assertEqual(calcVAT(s2, "Sachet", 152), 2, "tax_evasion halves 5 -> 2");

  const s3 = freshState();
  s3.modifierFlags = { vat_discount: 0.5 };
  s3.equippedModules = [
    { id: "tax_evasion", name: "Tax Evasion Ledger", icon: "📕", desc: "" },
  ];
  // 5 -> floor(5*0.5)=2 -> floor(2*0.5)=1
  assertEqual(calcVAT(s3, "Sachet", 152), 1, "both stack: 5 -> 2 -> 1");
});

test("explainVAT mirrors calcVAT's final figure", () => {
  const s = freshState();
  s.modifierFlags = { vat_discount: 0.5 };
  s.equippedModules = [
    { id: "tax_evasion", name: "Tax Evasion Ledger", icon: "📕", desc: "" },
  ];
  assertEqual(
    explainVAT(s, "Sachet", 152).final,
    calcVAT(s, "Sachet", 152),
    "breakdown matches calc",
  );
});

test("calcIncomeTax: 10% default rate, smugglers_hold +20%, tax_evasion -50%, no tax on loss", () => {
  const s = freshState();
  assertEqual(calcIncomeTax(s, 100), 10, "default 10%");
  assertEqual(calcIncomeTax(s, -50), 0, "no tax on a loss");
  const s2 = freshState();
  s2.equippedModules = [
    { id: "smugglers_hold", name: "Smuggler's Hold", icon: "🏴‍☠️", desc: "" },
  ];
  assertEqual(calcIncomeTax(s2, 100), 12, "smugglers_hold: floor(10*1.2)=12");
  const s3 = freshState();
  s3.equippedModules = [
    { id: "tax_evasion", name: "Tax Evasion Ledger", icon: "📕", desc: "" },
  ];
  assertEqual(calcIncomeTax(s3, 100), 5, "tax_evasion: floor(10*0.5)=5");
});

test("getHireCost: hire_discount and artisans_workshop surcharge apply to every wage lookup", () => {
  const s = freshState();
  assertEqual(
    getHireCost(s, "weaver"),
    WAGES.weaver,
    "no modifiers: base wage",
  );
  const s2 = freshState();
  s2.modifierFlags = { hire_discount: 0.5 };
  assertEqual(
    getHireCost(s2, "weaver"),
    Math.floor(WAGES.weaver * 0.5),
    "50% hire discount",
  );
  const s3 = freshState();
  s3.equippedModules = [
    {
      id: "artisans_workshop",
      name: "Artisan's Workshop",
      icon: "🛠️",
      desc: "",
    },
  ];
  assertEqual(
    getHireCost(s3, "weaver"),
    Math.floor(WAGES.weaver * 1.2),
    "artisans_workshop +20%",
  );
});

test("a Broker's Favor is charged on what the sale pays, so it never pays below nothing or past the cap", () => {
  for (const good of ["Brocade", "Sachet", "Pearl String"])
    for (const units of [1, 5, 20, 100]) {
      const s = createInitialGameState(0, 5, 0, "monsoon");
      const order = {
        id: 0,
        demandPort: "Quanzhou Port",
        resources: [{ type: good, required: units }],
        reward: 150 * units,
        totalItems: units,
        isProductOrder: true,
        isBrokerFavor: true,
      };
      const plain = quoteOrder(s, order).payout;
      assert(plain >= 0, `${units} ${good}: ${plain} Gold after VAT`);
      s.equippedModules.push(
        ...MODULES.filter((m) => m.id === "silk_monopoly"),
      );
      const boosted = quoteOrder(s, order).payout;
      assert(
        boosted >= plain && boosted <= 200,
        `${units} ${good}: ${boosted} Gold with a bonus`,
      );
    }
});

test("a Bronze Mirror at the midpoint markup costs exactly 60 Gold", () => {
  // Exercise the pricing function directly. 37.5 × 160% is exactly 60.
  for (const [roll, price] of [
    [0.5 - 2 ** -32, 59],
    [0.5, 60],
    [0.5 + 2 ** -32, 60],
  ])
    assertEqual(
      productPurchasePrice("Bronze Mirror", roll).price,
      price,
      `roll ${roll}`,
    );
});

test("brokersFavorCommission: zero reward has zero commission; net payout is bounded below the cap", () => {
  assertEqual(brokersFavorCommission(0), 0, "zero reward");
  const cap = 200;
  // The remainder 200 exp(−sale/200) is positive and less than one
  // throughout this interval, even when subtracting it loses precision.
  for (const sale of [7485, 7486, 7487, 7783]) {
    const fee = sale - 199;
    assertEqual(brokersFavorCommission(sale), fee, `${sale} normal commission`);
    assertEqual(
      brokersFavorCommission(sale, "broker"),
      Math.floor((3 * fee) / 4),
      `${sale} discounted commission`,
    );
  }
  for (const reward of [50, 200, 1000, 100000]) {
    const commission = brokersFavorCommission(reward);
    const net = reward - commission;
    assert(
      net < cap,
      `net payout ${net} must stay below the ${cap} Gold cap (reward=${reward})`,
    );
    assert(
      commission >= 0,
      `commission must never be negative (reward=${reward})`,
    );
  }
  // Monotonic: a bigger ask never nets the captain less than a smaller one.
  let prevNet = -1;
  for (const reward of [10, 50, 100, 300, 1000, 5000]) {
    const net = reward - brokersFavorCommission(reward);
    assert(
      net >= prevNet,
      `net payout should be never decreasing in reward (reward=${reward})`,
    );
    prevNet = net;
  }
});

test("explainCardPrice: kiln_cellar discounts Porcelain Clay/Copper Ore by 2g/unit", () => {
  const s = freshState();
  s.equippedModules = [
    { id: "kiln_cellar", name: "Kiln Cellar", icon: "🔥", desc: "" },
  ];
  const card = {
    id: 0,
    port: "Fuzhou Port",
    resources: [{ type: "Porcelain Clay", quantity: 3, price: 10 }],
    totalCost: 30,
    isProductCard: false,
  };
  assertEqual(explainCardPrice(s, card).final, 24, "30 - (3 units * 2g) = 24");
});

test("explainCardPrice: foreign_quarter_pass discounts Spices/Pearls by 3g/unit", () => {
  const s = freshState();
  s.equippedModules = [
    {
      id: "foreign_quarter_pass",
      name: "Foreign Quarter Pass",
      icon: "🪪",
      desc: "",
    },
  ];
  const card = {
    id: 0,
    port: "Srivijaya Port",
    resources: [{ type: "Pearls", quantity: 2, price: 20 }],
    totalCost: 40,
    isProductCard: false,
  };
  assertEqual(explainCardPrice(s, card).final, 34, "40 - (2 units * 3g) = 34");
});

test("hasModule reflects equippedModules membership exactly", () => {
  const s = freshState();
  assert(!hasModule(s, "kiln_cellar"), "not equipped yet");
  s.equippedModules = [
    { id: "kiln_cellar", name: "Kiln Cellar", icon: "🔥", desc: "" },
  ];
  assert(hasModule(s, "kiln_cellar"), "now equipped");
  assert(!hasModule(s, "bureau_token"), "different module still absent");
});

test("merchantRatingForScore picks the highest threshold the score clears", () => {
  assertEqual(merchantRatingForScore(0).label, "Novice Merchant", "score 0");
  assertEqual(
    merchantRatingForScore(49).label,
    "Novice Merchant",
    "score 49 (just under Qualified)",
  );
  assertEqual(merchantRatingForScore(50).label, "Qualified Trader", "score 50");
  assertEqual(
    merchantRatingForScore(300).label,
    "King of Silk Road",
    "score 300",
  );
  assertEqual(
    merchantRatingForScore(9999).label,
    "King of Silk Road",
    "way above top threshold",
  );
  assertEqual(
    merchantRatingForScore(-5).label,
    MERCHANT_RATINGS[MERCHANT_RATINGS.length - 1].label,
    "negative score floors to lowest tier",
  );
});

// Legacy / Renown
suite("legacy and renown");

test("xpRequiredForLevel follows the documented triangular curve", () => {
  assertEqual(xpRequiredForLevel(1), 0, "level 1");
  assertEqual(xpRequiredForLevel(2), 100, "level 2");
  assertEqual(xpRequiredForLevel(3), 300, "level 3");
  assertEqual(xpRequiredForLevel(4), 600, "level 4");
  assertEqual(xpRequiredForLevel(5), 1000, "level 5");
});

test("levelForRenownXP inverts xpRequiredForLevel at every boundary", () => {
  assertEqual(levelForRenownXP(0), 1, "0 xp");
  assertEqual(levelForRenownXP(99), 1, "just under level 2");
  assertEqual(levelForRenownXP(100), 2, "exactly level 2's threshold");
  assertEqual(levelForRenownXP(299), 2, "just under level 3");
  assertEqual(levelForRenownXP(300), 3, "exactly level 3's threshold");
});

test("renownStartingGoldBonus: +3/level above 1, capped at 60", () => {
  assertEqual(renownStartingGoldBonus(1), 0, "level 1: no bonus");
  assertEqual(renownStartingGoldBonus(2), 3, "level 2");
  assertEqual(renownStartingGoldBonus(21), 60, "level 21: cap reached");
  assertEqual(renownStartingGoldBonus(50), 60, "level 50: still capped");
});

test("parseStatsByDifficulty / recordVoyageInStats round trip and degrade gracefully", () => {
  assertEqual(
    Object.keys(parseStatsByDifficulty(null)).length,
    0,
    "null -> empty",
  );
  assertEqual(
    Object.keys(parseStatsByDifficulty("not json")).length,
    0,
    "malformed -> empty",
  );
  assertEqual(
    Object.keys(parseStatsByDifficulty("[1,2,3]")).length,
    0,
    "array -> empty",
  );

  let stats = parseStatsByDifficulty("{}");
  stats = recordVoyageInStats(stats, "monsoon", {
    crowned: true,
    reputation: 250,
  });
  assertEqual(stats.monsoon.crowns, 1, "first monsoon crown recorded");
  assertEqual(stats.monsoon.bestScore, 250, "best score recorded");
  stats = recordVoyageInStats(stats, "monsoon", {
    crowned: false,
    reputation: 400,
  });
  assertEqual(stats.monsoon.crowns, 1, "uncrowned voyage doesn't add a crown");
  assertEqual(stats.monsoon.bestScore, 400, "best score still tracks the max");
});

// Merits
suite("difficulty scoped merits");

test("open_water_captain requires open_waters and no bankruptcy", () => {
  const base = {
    newVoyagesCompleted: 1,
    crowned: false,
    priorSeaMasterCrowns: 0,
    reputation: 10,
    newRenownLevel: 1,
    consecutiveSolventVoyages: 1,
  };
  assert(
    qualifyingMerits({
      ...base,
      difficulty: "open_waters",
      bankrupt: false,
    }).includes("open_water_captain"),
    "solvent open_waters voyage qualifies",
  );
  assert(
    !qualifyingMerits({
      ...base,
      difficulty: "open_waters",
      bankrupt: true,
    }).includes("open_water_captain"),
    "bankrupt open_waters voyage does not qualify",
  );
  assert(
    !qualifyingMerits({
      ...base,
      difficulty: "fair_winds",
      bankrupt: false,
    }).includes("open_water_captain"),
    "fair_winds never qualifies",
  );
});

test("storm_sovereign requires a monsoon crown; eye_of_the_storm requires monsoon + 200 reputation", () => {
  const base = {
    newVoyagesCompleted: 1,
    priorSeaMasterCrowns: 0,
    newRenownLevel: 1,
    consecutiveSolventVoyages: 1,
    bankrupt: false,
  };
  assert(
    qualifyingMerits({
      ...base,
      difficulty: "monsoon",
      crowned: true,
      reputation: 10,
    }).includes("storm_sovereign"),
    "crowned monsoon voyage qualifies for storm_sovereign",
  );
  assert(
    !qualifyingMerits({
      ...base,
      difficulty: "monsoon",
      crowned: false,
      reputation: 10,
    }).includes("storm_sovereign"),
    "uncrowned monsoon voyage does not",
  );
  assert(
    qualifyingMerits({
      ...base,
      difficulty: "monsoon",
      crowned: false,
      reputation: 200,
    }).includes("eye_of_the_storm"),
    "200+ reputation on monsoon qualifies regardless of crown",
  );
  assert(
    !qualifyingMerits({
      ...base,
      difficulty: "open_waters",
      crowned: true,
      reputation: 200,
    }).includes("eye_of_the_storm"),
    "eye_of_the_storm is monsoon only",
  );
});

test("eye_of_the_storm requires finishing the voyage, not going bankrupt on the way", () => {
  // The merit reads "Finish a Monsoon Season voyage with 200+ Reputation",
  // and its own threshold comment says surviving the sixteen rounds is the
  // point. A captain who went bankrupt with 200 banked never finished.
  assert(
    !qualifyingMerits({
      newVoyagesCompleted: 1,
      priorSeaMasterCrowns: 0,
      newRenownLevel: 1,
      consecutiveSolventVoyages: 0,
      crowned: false,
      reputation: 250,
      difficulty: "monsoon",
      bankrupt: true,
    }).includes("eye_of_the_storm"),
    "bankrupt monsoon voyage does not qualify, whatever the Reputation",
  );
});

// Sanity on the config table itself
suite("difficulty config integrity");

test("every difficulty's mandate schedule only references valid MANDATE_TEMPLATES indices", () => {
  for (const [key, cfg] of Object.entries(DIFFICULTIES)) {
    for (const [round, idx] of Object.entries(cfg.mandates)) {
      assert(
        idx >= 0 && idx <= 2,
        `${key} round ${round}: mandate index ${idx} out of range`,
      );
    }
  }
});

test("every difficulty's tierUnlock rounds fall within its own voyage length", () => {
  for (const [key, cfg] of Object.entries(DIFFICULTIES)) {
    for (const [tier, round] of Object.entries(cfg.tierUnlock)) {
      assert(
        round <= cfg.rounds,
        `${key} tier ${tier} unlocks at round ${round}, past its ${cfg.rounds}-round voyage`,
      );
    }
  }
});

// Harbor systems (Manifests 01 to 03)
// Pure function coverage for the three room wide harbor systems merged via
// PR #12: The Harbor Pulse (price nudge), Word on the Docks (the race to
// three orders), and Tidewatch Alerts (combined reputation surge). Each system's
// authoritative "who won" or "did the room cross the line" arbitration
// lives in src/server/realtime.ts and its phases.ts (roomPulseTallies,
// roomDocksWinners, roomSurges), which needs a live socket connection to
// exercise and is out of scope for this framework free script; what's
// tested here is every piece of it that's a pure function reachable
// without one: the pricing formula itself (computeHarborPulse, hoisted out
// of the server into src/lib/game/harborPulse.ts for exactly this reason,
// the same move pools.ts made for difficulty.ts) and every exported engine
// function these systems added or touched.
suite("harbor systems (Manifests 01 to 03)");

function orderCard(
  overrides: Partial<OrderCard> & { resources: OrderCard["resources"] },
): OrderCard {
  return {
    id: 0,
    demandPort: "Quanzhou Port",
    reward: 50,
    totalItems: overrides.resources.reduce((s, r) => s + (r.required ?? 0), 0),
    isProductOrder: false,
    ...overrides,
  };
}

// The Harbor Pulse: computeHarborPulse

const FOUNDING_GOODS = ["Hemp", "Silk", "Tea"];

test("computeHarborPulse: no tally (round 1, or nobody reported) is neutral", () => {
  assertEqual(
    Object.keys(computeHarborPulse(undefined, FOUNDING_GOODS)).length,
    0,
    "undefined tally -> {}",
  );
  assertEqual(
    Object.keys(computeHarborPulse({}, FOUNDING_GOODS)).length,
    0,
    "empty tally -> {}",
  );
});

test("computeHarborPulse: a good bought at exactly an even share is untouched", () => {
  const pulse = computeHarborPulse(
    { Hemp: 10, Silk: 10, Tea: 10 },
    FOUNDING_GOODS,
  );
  assertClose(pulse.Hemp, 0, 1e-9, "Hemp at baseline share");
  assertClose(pulse.Silk, 0, 1e-9, "Silk at baseline share");
  assertClose(pulse.Tea, 0, 1e-9, "Tea at baseline share");
});

test("computeHarborPulse: a good the room leaned into gets a positive nudge, clamped to PULSE_CAP", () => {
  // Hemp alone: share = 1.0, unclamped nudge = (1 - 1/3) * 0.6 = 0.4, far past
  // the 0.12 cap, so the clamp is what this test is actually pinning down.
  const pulse = computeHarborPulse({ Hemp: 100 }, FOUNDING_GOODS);
  assertClose(pulse.Hemp, PULSE_CAP, 1e-9, "clamped to +PULSE_CAP");
});

test("computeHarborPulse: a good nobody bought softens, though the tally never names it", () => {
  // The server only records goods somebody bought, so Silk and Tea are
  // simply absent here. Measured against the goods on sale they each hold a
  // share of 0: unclamped nudge = (0 - 1/3) * 0.6 = -0.2, past the cap. Read
  // off the tally's own keys instead, they used to get no nudge at all.
  const pulse = computeHarborPulse({ Hemp: 100 }, FOUNDING_GOODS);
  assertClose(pulse.Silk, -PULSE_CAP, 1e-9, "absent Silk clamped low");
  assertClose(pulse.Tea, -PULSE_CAP, 1e-9, "absent Tea clamped low");
});

test("computeHarborPulse: the even split counts every good on sale, not a fixed three", () => {
  // Five goods open after the first charter, bought in equal amounts: every
  // share is exactly the 1/5 baseline, so nothing moves. Against the old
  // fixed 1/3 baseline all five would have softened by 8% at once.
  const goods = ["Hemp", "Silk", "Tea", "Porcelain Clay", "Copper Ore"];
  const tally = Object.fromEntries(goods.map((g) => [g, 20]));
  const pulse = computeHarborPulse(tally, goods);
  for (const g of goods) assertClose(pulse[g], 0, 1e-9, `${g} at 1/5`);
});

test("computeHarborPulse: an underrepresented but present good still clamps at -PULSE_CAP", () => {
  const pulse = computeHarborPulse(
    { Hemp: 1, Silk: 495, Tea: 495 },
    FOUNDING_GOODS,
  );
  assertClose(pulse.Hemp, -PULSE_CAP, 1e-9, "clamped to -PULSE_CAP");
});

test("computeHarborPulse: a total of zero (all reported quantities zero or negative) is neutral", () => {
  // addPulseReport already filters zero or negative quantities before they ever
  // reach this function, but the pure function is defensive on its own
  // terms too: this pins that defensiveness down independently of the
  // caller that currently guarantees it.
  const pulse = computeHarborPulse({ Hemp: 0 }, FOUNDING_GOODS);
  assertEqual(Object.keys(pulse).length, 0, "zero total -> {}");
});

test("computeHarborPulse: a good outside the market that round is ignored", () => {
  // Only the goods passed in are measured, so a stray tally entry for a good
  // no charter had opened neither skews the total nor earns a nudge.
  const pulse = computeHarborPulse(
    { Hemp: 10, Silk: 10, Tea: 10, Spices: 500 },
    FOUNDING_GOODS,
  );
  assertEqual(pulse.Spices, undefined, "no entry for an unopened good");
  assertClose(pulse.Hemp, 0, 1e-9, "Hemp still at baseline");
});

// The Harbor Pulse: tallyPurchasesByResource

test("tallyPurchasesByResource: sums only purchased, raw resource cards", () => {
  const s = freshState();
  s.resourceCards = [
    {
      id: 0,
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", quantity: 2, price: 4 }],
      totalCost: 8,
      isProductCard: false,
    },
    {
      id: 1,
      port: "Hangzhou Port",
      resources: [{ type: "Silk", quantity: 1, price: 8 }],
      totalCost: 8,
      isProductCard: false,
    },
    // Purchased but a finished good card: the pulse is about raw goods, so
    // this must never contribute, even though it's in purchasedCards below.
    {
      id: 2,
      port: "Guangzhou Port",
      resources: [{ type: "Sachet", quantity: 1, price: 100 }],
      totalCost: 100,
      isProductCard: true,
    },
    // On the board but never bought: must not contribute either.
    {
      id: 3,
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", quantity: 5, price: 4 }],
      totalCost: 20,
      isProductCard: false,
    },
  ] as ResourceCard[];
  s.purchasedCards = [0, 1, 2];
  const tally = tallyPurchasesByResource(s);
  assertEqual(tally.Hemp, 2, "only the purchased Hemp card counts");
  assertEqual(tally.Silk, 1, "purchased Silk card counts");
  assertEqual(
    tally.Sachet,
    undefined,
    "product cards never enter the pulse tally",
  );
});

test("tallyPurchasesByResource: sums multiple purchased cards of the same resource", () => {
  const s = freshState();
  s.resourceCards = [
    {
      id: 0,
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", quantity: 2, price: 4 }],
      totalCost: 8,
      isProductCard: false,
    },
    {
      id: 1,
      port: "Ningbo Port",
      resources: [{ type: "Hemp", quantity: 3, price: 5 }],
      totalCost: 15,
      isProductCard: false,
    },
  ] as ResourceCard[];
  s.purchasedCards = [0, 1];
  assertEqual(tallyPurchasesByResource(s).Hemp, 5, "2 + 3 across two cards");
});

test("tallyPurchasesByResource: nothing purchased yields an empty tally", () => {
  const s = freshState();
  s.resourceCards = [
    {
      id: 0,
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", quantity: 2, price: 4 }],
      totalCost: 8,
      isProductCard: false,
    },
  ] as ResourceCard[];
  s.purchasedCards = [];
  assertEqual(
    Object.keys(tallyPurchasesByResource(s)).length,
    0,
    "no purchases -> {}",
  );
});

// The Harbor Pulse: applyHarborPulse

test("applyHarborPulse replaces state.harborPulse wholesale, not a merge", () => {
  const s = freshState();
  s.harborPulse = { Silk: 0.05 };
  applyHarborPulse(s, { Hemp: 0.1 });
  assertEqual(s.harborPulse.Hemp, 0.1, "new pulse value present");
  assertEqual(s.harborPulse.Silk, undefined, "prior round's pulse is gone");
});

// Tidewatch Alerts: applyTidewatchSurge

test("applyTidewatchSurge: flips the flag once and logs exactly once", () => {
  const s = freshState();
  const logs: LogLine[] = [];
  applyTidewatchSurge(s, logs);
  assertEqual(s.tidewatchSurge, true, "flag set");
  assertEqual(logs.length, 1, "exactly one log line");
  assert(english(logs)[0].includes("Tidewatch"), "log names the system");
});

test("applyTidewatchSurge: idempotent once already flipped, never a repeat announcement", () => {
  const s = freshState();
  const logs: LogLine[] = [];
  applyTidewatchSurge(s, logs);
  applyTidewatchSurge(s, logs);
  applyTidewatchSurge(s, logs);
  assertEqual(logs.length, 1, "still exactly one log line after 3 calls");
  assertEqual(s.tidewatchSurge, true, "flag stays true");
});

// Word on the Docks: claimWordOnTheDocksReward

test("claimWordOnTheDocksReward: pays the reward exactly once per call and logs it", () => {
  const s = freshState();
  const before = s.money;
  const logs: LogLine[] = [];
  claimWordOnTheDocksReward(s, logs);
  assertEqual(s.money, before + WORD_ON_THE_DOCKS_REWARD, "reward credited");
  assertEqual(logs.length, 1, "exactly one log line");
  assert(
    english(logs)[0].includes("Word on the Docks"),
    "log names the system",
  );
});

// Word on the Docks: completeOrder's one shot claim signal

test("completeOrder: _pendingDocksClaim is unset before the threshold, set exactly at it", () => {
  const s = freshState();
  s.phase = 2;
  s.inventory.Hemp = 100;
  s.customerCards = Array.from(
    { length: WORD_ON_THE_DOCKS_THRESHOLD },
    (_, i) => orderCard({ id: i, resources: [{ type: "Hemp", required: 1 }] }),
  );
  for (let i = 0; i < WORD_ON_THE_DOCKS_THRESHOLD - 1; i++) {
    completeOrder(s, i, []);
    assertEqual(
      s._pendingDocksClaim,
      undefined,
      `order ${i + 1}/${WORD_ON_THE_DOCKS_THRESHOLD}: not yet at the threshold`,
    );
  }
  completeOrder(s, WORD_ON_THE_DOCKS_THRESHOLD - 1, []);
  assertEqual(
    s._pendingDocksClaim?.total,
    WORD_ON_THE_DOCKS_THRESHOLD,
    "claim fires the instant the threshold is crossed",
  );
});

test("completeOrder: never sets _pendingDocksClaim a second time past the threshold", () => {
  const s = freshState();
  s.phase = 2;
  s.inventory.Hemp = 100;
  s.customerCards = Array.from(
    { length: WORD_ON_THE_DOCKS_THRESHOLD + 1 },
    (_, i) => orderCard({ id: i, resources: [{ type: "Hemp", required: 1 }] }),
  );
  for (let i = 0; i < WORD_ON_THE_DOCKS_THRESHOLD; i++) completeOrder(s, i, []);
  assertEqual(
    s._pendingDocksClaim?.total,
    WORD_ON_THE_DOCKS_THRESHOLD,
    "sanity: fired at the threshold",
  );
  // Simulate GameRoom.tsx relaying and clearing the signal, the same
  // handshake the real client performs (see GameRoom.tsx's docks:claim
  // relay) before this captain's very next order completes.
  delete s._pendingDocksClaim;
  completeOrder(s, WORD_ON_THE_DOCKS_THRESHOLD, []);
  assertEqual(
    s._pendingDocksClaim,
    undefined,
    "the === guard is one shot: a 6th completed order never resets the claim",
  );
});

// Constant sanity: guards silent balance drift
// These numbers are load bearing in guideText()/tipsText() copy and in the
// server's arbitration logic; a change here should be a deliberate design
// decision, not a typo that silently desyncs the rules text from the code.

test("harbor system constants match the documented design", () => {
  assertEqual(WORD_ON_THE_DOCKS_THRESHOLD, 5, "first to 5 completed orders");
  assertEqual(WORD_ON_THE_DOCKS_REWARD, 25, "25 Gold reward");
  assertEqual(TIDEWATCH_SURGE_THRESHOLD, 500, "combined Reputation past 500");
});

// Bequest Routing (Manifest 07)
suite("Bequest Routing");

function stateWithLoanGiven(): GameState {
  const s = freshState();
  s.loansGiven = [
    {
      id: "debt1",
      counterpartyId: "borrower1",
      counterpartyName: "Captain Borrower",
      amount: 40,
    },
  ];
  return s;
}

test("receiveRepayment credits Gold and removes the closed loan (the ordinary, unredirected path)", () => {
  const s = stateWithLoanGiven();
  const before = s.money;
  const logs: LogLine[] = [];
  receiveRepayment(s, "debt1", 40, "Captain Borrower", logs);
  assertEqual(s.money, before + 40, "Gold credited to the original lender");
  assertEqual(s.loansGiven.length, 0, "closed loan removed from loansGiven");
  assertEqual(logs.length, 1, "one log line");
});

test("clearRedirectedLoan removes the loan without touching Gold, since the redirect target was credited instead", () => {
  const s = stateWithLoanGiven();
  const before = s.money;
  const logs: LogLine[] = [];
  clearRedirectedLoan(s, "debt1", "Captain Ally", logs);
  assertEqual(
    s.money,
    before,
    "no Gold change on the original lender's own client",
  );
  assertEqual(
    s.loansGiven.length,
    0,
    "the redirected loan still gets removed, so it never sits stale forever",
  );
  assertEqual(logs.length, 1, "one log line naming who it was paid out to");
  assert(
    english(logs)[0].includes("Captain Ally"),
    "log names the redirect target",
  );
});

test("clearRedirectedLoan only removes the matching debt, leaving any other outstanding loan untouched", () => {
  const s = stateWithLoanGiven();
  s.loansGiven.push({
    id: "debt2",
    counterpartyId: "borrower2",
    counterpartyName: "Captain Other",
    amount: 15,
  });
  clearRedirectedLoan(s, "debt1", "Captain Ally", []);
  assertEqual(s.loansGiven.length, 1, "only debt1 was removed");
  assertEqual(s.loansGiven[0].id, "debt2", "debt2 is still tracked");
});

// Ledger Integrity Pass
// The guard only ever flags, never rejects, so the property that actually
// matters is that ordinary play can never trip it. These pin both ends: a
// real voyage's numbers stay plausible, and a forged one does not.
suite("Ledger Integrity: implausible saves are flagged, real ones never are");

test("the three bands are ordered: ok, then suspect, then impossible", () => {
  const ceiling = plausibleCeiling(MAX_PLAUSIBLE_GOLD_PER_ROUND, 4);
  assertEqual(
    checkSave({ money: 500, score: 300 }, 4).severity,
    "ok",
    "ordinary play is ok",
  );
  assertEqual(
    checkSave({ money: Math.floor(ceiling / 2), score: 0 }, 4).severity,
    "suspect",
    "well past normal but under the ceiling only records",
  );
  assertEqual(
    checkSave({ money: ceiling + 1, score: 0 }, 4).severity,
    "impossible",
    "over the ceiling is the band that acts",
  );
});

test("only the impossible band is ever acted on, so suspect stays a recording band", () => {
  const ceiling = plausibleCeiling(MAX_PLAUSIBLE_GOLD_PER_ROUND, 8);
  const suspect = checkSave({ money: Math.floor(ceiling / 2), score: 0 }, 8);
  assert(!suspect.plausible, "a suspect save is still reported");
  assert(
    suspect.severity !== "impossible",
    "but it is never escalated to the band that costs a captain their Renown",
  );
});

test("corruption is always impossible, never merely suspect", () => {
  assertEqual(
    checkSave({ money: NaN, score: 0 }, 3).severity,
    "impossible",
    "NaN cannot be explained by a good round",
  );
  assertEqual(
    checkSave({ money: Infinity, score: 0 }, 3).severity,
    "impossible",
    "nor can an infinite figure",
  );
});

test("a captain in the red is never treated as a forger", () => {
  // Both of these are ordinary bad luck, not tampering. The Tax Evasion
  // Ledger's audit takes a flat 20 Gold whether or not the captain has it,
  // and an order whose transport outruns its reward moves Reputation down.
  assertEqual(
    checkSave({ money: -15, score: 30 }, 4).severity,
    "ok",
    "an audit suffered while poor leaves honest Gold below zero",
  );
  assertEqual(
    checkSave({ money: 100, score: -18 }, 4).severity,
    "ok",
    "a badly judged order leaves honest Reputation below zero",
  );
  assertEqual(
    checkSave({ money: -999999, score: -999999 }, 4).severity,
    "ok",
    "and there is nothing to gain by forging a negative anyway",
  );
});

test("a save from an ordinary voyage is plausible at every round", () => {
  for (let round = 1; round <= 16; round++) {
    const v = checkSave({ money: 400, score: 300 }, round);
    assert(v.plausible, `round ${round} of ordinary play stays plausible`);
  }
});

test("the top merchant rating is nowhere near the ceiling, even in round one", () => {
  const v = checkSave({ money: 1000, score: 300 }, 1);
  assert(
    v.plausible,
    "a whole voyage's best score is still plausible in a single round, by design",
  );
});

test("a forged fortune is flagged, naming the field and the ceiling", () => {
  const v = checkSave({ money: 9_999_999, score: 300 }, 4);
  assert(!v.plausible, "millions of Gold by round four is not plausible");
  assertEqual(v.findings.length, 1, "only the offending field is reported");
  assertEqual(v.findings[0].field, "money", "the Gold field is named");
  assert(
    describeFindings(v.findings).includes("money=9999999"),
    "the description carries the claimed value",
  );
});

test("both fields are reported when both are forged", () => {
  const v = checkSave({ money: 9_999_999, score: 9_999_999 }, 2);
  assertEqual(v.findings.length, 2, "Gold and Reputation are both named");
});

test("corrupt values are caught, not just large ones", () => {
  assert(!checkSave({ money: NaN, score: 0 }, 3).plausible, "NaN is flagged");
  assert(
    !checkSave({ money: Infinity, score: 0 }, 3).plausible,
    "Infinity is flagged",
  );
  assert(
    checkSave({ money: -5, score: 0 }, 3).plausible,
    "a captain in the red is honest bad luck, not corruption",
  );
});

test("the ceiling grows with the rounds actually elapsed on the server", () => {
  const early = plausibleCeiling(MAX_PLAUSIBLE_GOLD_PER_ROUND, 1);
  const late = plausibleCeiling(MAX_PLAUSIBLE_GOLD_PER_ROUND, 12);
  assert(late > early, "a longer voyage allows more");
  const forged = { money: late - 1, score: 0 };
  assertEqual(
    checkSave(forged, 1).severity,
    "impossible",
    "a round twelve fortune claimed in round one is impossible",
  );
  assertEqual(
    checkSave(forged, 12).severity,
    "suspect",
    "the same figure at round twelve is under the ceiling, so it records without acting",
  );
});

test("a round count of zero or nonsense still allows one full round", () => {
  assertEqual(
    plausibleCeiling(100, 0),
    plausibleCeiling(100, 1),
    "zero rounds is treated as one",
  );
});

test("leaving a field out is not a way around the guard", () => {
  // The hole this closes: requiring both fields meant a save could skip the
  // check entirely by omitting one, and the forged half was written as sent.
  assertEqual(
    checkSave({ money: 9_999_999 }, 2).severity,
    "impossible",
    "forged Gold is caught even with no Reputation alongside it",
  );
  assertEqual(
    checkSave({ score: 9_999_999 }, 2).severity,
    "impossible",
    "and the same the other way round",
  );
  assertEqual(
    checkSave({ money: 200 }, 2).severity,
    "ok",
    "an honest partial save is still fine",
  );
  assertEqual(
    checkSave({}, 2).severity,
    "ok",
    "a save carrying neither field has nothing to judge",
  );
});

test("snapshotFromSave reads only real numbers, and rejects everything else", () => {
  assertEqual(
    snapshotFromSave({ money: 10, score: 20 })?.money,
    10,
    "a well formed save is read",
  );
  assertEqual(snapshotFromSave(null), null, "null is not a save");
  assertEqual(snapshotFromSave([1, 2]), null, "an array is not a save");
  assertEqual(
    snapshotFromSave({ money: "10", score: 20 })?.money,
    undefined,
    "a stringified number is not trusted, and is simply not judged",
  );
  assertEqual(
    snapshotFromSave({ money: "10", score: 20 })?.score,
    20,
    "while the readable field beside it still is",
  );
  assertEqual(
    snapshotFromSave({ score: 20 })?.money,
    undefined,
    "a save missing Gold carries no Gold to judge",
  );
});

suite("Shipyard continuity");

function shipyardHtml(game: GameState) {
  const noop = () => {};
  return renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(Shipyard, {
        game,
        members: [],
        act: noop,
        phaseSync: {
          waiting: false,
          ready: null,
          readyCount: 0,
          requiredCount: 0,
          markReady: noop,
          cancelReady: noop,
          restartVoyage: noop,
          startGame: noop,
          startError: null,
        },
      }),
    ),
  );
}

test("surrendering Luban's Rule at level zero leaves a replacement available", () => {
  const g = createInitialGameState(0, 20, 0, "open_waters", {
    mode: "horizon",
    origin: "fallen_prince",
  });
  g.curios = ["lubans_rule"];
  equipModule(
    g,
    MODULES.find((m) => m.id === "bulk_hauler")!,
    null,
    [],
  );
  dealCurioOffer(g, []);
  chooseCurio(g, "lubans_rule", []);
  assertEqual(g.shipLevel, 0, "no hull slots");
  assertEqual(g.curios.length, 0, "Rule surrendered");
  assert(
    shipyardHtml(g).includes("Module Draft and swap"),
    "replacement button missing",
  );
  assert(
    shipNotes(g, "en")[2].text.includes("1 retained"),
    "ship note lost the fitting",
  );
  assert(
    shipNotes(g, "zh")[2].text.includes("保留"),
    "Chinese ship note lost the fitting",
  );
  const panel = renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(ShipPanel, {
        game: g,
        myUserId: "prince",
        memberIds: ["prince"],
        statuses: {},
        titled: true,
      }),
    ),
  );
  assert(
    panel.includes("1 retained") && !panel.includes("1 of 0"),
    "Ship panel should explain the retained fitting",
  );
  startModuleDrafting(g);
  handleModuleSelect(g, 0, []);
  assertEqual(g.phase, "module_swap", "must replace the sole module");
  finalizeModuleSwap(g, 0, []);
  assertEqual(g.equippedModules.length, 1, "no extra slot");
  assertEqual(g.shipUpgradePenalty, 0, "the old rigging left");
});

test("the last Shipyard shows the tax after refitting and warns of a loan default", () => {
  const g = createInitialGameState();
  g.currentRound = g.maxRounds;
  g.shipLevel = 1;
  g.phase = 4;
  g.roundRevenue = 120;
  g.roundCosts = 20;
  g.money = 20;
  g.debts = [
    { id: "a", counterpartyId: "b", counterpartyName: "Li", amount: 12 },
  ];
  equipModule(
    g,
    MODULES.find((m) => m.id === "smugglers_hold")!,
    null,
    [],
  );
  const before = shipyardHtml(g);
  assert(!before.includes("next round"), "no further round");
  assert(
    before.includes("Income tax on departure is 12 Gold"),
    "Hold raises tax",
  );
  assert(
    before.includes("cause a default"),
    "8 Gold left cannot cover the loan",
  );
  g.phase = "module_draft";
  g._draftChoices = [MODULES.find((m) => m.id === "tax_evasion")!];
  handleModuleSelect(g, 0, []);
  finalizeModuleSwap(g, 0, []);
  const after = shipyardHtml(g);
  assert(
    after.includes("Income tax on departure is 5 Gold"),
    "new ledger halves tax",
  );
  assert(!after.includes("cause a default"), "15 Gold covers the loan");
  assert(after.includes("12 Gold in loans"), "outstanding debt");
  skipUpgrade(g, []);
  assertEqual(g.money, 3, "20 less 5 tax and 12 in loans");
  assertEqual(g.outcome, "completed", "loan repaid");
});

test("the Shipyard shows all four slots with Luban's Rule", () => {
  const game = createInitialGameState();
  game.mode = "horizon";
  game.shipLevel = 3;
  game.curios = ["lubans_rule"];
  const html = shipyardHtml(game);
  assertEqual(html.match(/Fill the open slot/g)?.length, 4, "usable slots");
  game.phase = 4;
  for (let i = 0; i < 3; i++) {
    startModuleDrafting(game);
    handleModuleSelect(game, 0, []);
  }
  assertEqual(game.equippedModules.length, 3, "one slot left");
  assertEqual(game._draftChoices?.length, 0, "all three picks used");
  const empty = shipyardHtml(game);
  assert(empty.includes("No module choices remain"), "empty slot explained");
  assert(!empty.includes("Module Draft"), "no action opens an empty hand");
});

test("the Shipyard describes the freight floor on small orders", () => {
  const game = createInitialGameState();
  for (const level of [0, 3]) {
    game.shipLevel = level;
    assertEqual(calcTransportCost(game, 1), 5, "one item still costs 5");
    assert(shipyardHtml(game).includes("minimum"), "freight floor omitted");
  }
  assert(
    shipNotes(game, "en")[0].text.includes("Up to"),
    "ship note overpromises",
  );
  assert(
    shipNotes(game, "zh")[0].text.includes("最多"),
    "ship note overpromises",
  );
});

test("a repeated click cannot fit the next card or reroll the closed draft", () => {
  const s = createInitialGameState();
  s.shipLevel = 2;
  startModuleDrafting(s);
  handleModuleSelect(s, 0, []);
  const before = JSON.stringify(s);
  handleModuleSelect(s, 0, []);
  swapModuleChoices(s, []);
  assert(JSON.stringify(s) === before, "the closed draft changed");
});

test("an invalid slot or withdrawn offer leaves the pending choice untouched", () => {
  const s = createInitialGameState();
  s.shipLevel = 1;
  equipModule(s, MODULES[0], null, []);
  startModuleDrafting(s);
  handleModuleSelect(s, 0, []);
  const before = JSON.stringify(s);
  finalizeModuleSwap(s, -1, []);
  finalizeModuleSwap(s, 1, []);
  assert(JSON.stringify(s) === before, "nonexistent slot accepted");
  s._draftChoices = [];
  finalizeModuleSwap(s, 0, []);
  assertEqual(s.equippedModules[0].id, MODULES[0].id, "withdrawn offer");
});

test("a stale choice cannot bypass tier, Renown or Daily restrictions", () => {
  const s = createInitialGameState();
  s.shipLevel = 1;
  s.mode = "horizon";
  s.phase = "module_draft";
  for (const [level, daily, id] of [
    [1, null, "tax_evasion"],
    [20, null, "family_quarters"],
    [20, "2026-12-26", "tax_evasion"],
  ] as const) {
    s.renownLevel = level;
    s.dailyKey = daily;
    s._draftChoices = [MODULES.find((m) => m.id === id)!];
    const before = JSON.stringify(s);
    handleModuleSelect(s, 0, []);
    assert(JSON.stringify(s) === before, id + " installed while locked");
  }
});

test("a cancelled replacement cannot be confirmed by a delayed click", () => {
  const s = createInitialGameState();
  s.shipLevel = 1;
  equipModule(s, MODULES[0], null, []);
  startModuleDrafting(s);
  handleModuleSelect(s, 0, []);
  s.phase = "module_draft";
  const before = JSON.stringify(s);
  finalizeModuleSwap(s, 0, []);
  assert(JSON.stringify(s) === before, "cancelled replacement accepted");
});

test("all ordered module replacements restore modifiers and lines after reload", () => {
  for (const old of MODULES)
    for (const next of MODULES) {
      if (old.id === next.id) continue;
      const s = createInitialGameState();
      s.mode = "horizon";
      s.difficulty = "monsoon";
      s.currentRound = 13;
      s.renownLevel = 20;
      s.shipLevel = 1;
      equipModule(s, old, null, []);
      s.phase = "module_draft";
      s._draftChoices = [next];
      handleModuleSelect(s, 0, []);
      const loaded: GameState = JSON.parse(JSON.stringify(s));
      finalizeModuleSwap(loaded, 0, []);
      const label = old.id + " to " + next.id;
      assertEqual(loaded.equippedModules[0].id, next.id, label);
      assertEqual(
        loaded.shipUpgradePenalty,
        next.id === "bulk_hauler" ? 15 : 0,
        label,
      );
      assertEqual(
        loaded.maintenancePenalty,
        next.id === "overdrive_engine" ? 10 : 0,
        label,
      );
      assertEqual(
        loaded.intelCost,
        next.id === "brokers_network" ? 2 : 5,
        label,
      );
      for (const [line, count] of Object.entries(lineCounts(loaded)))
        assertEqual(count, line === next.line ? 1 : 0, label);
    }
});

suite("Port Purchase continuity");

test("all open ports sell the chart's specialties below base before the Pulse", () => {
  // Three successive legs, each open port and 64 paired draws per market.
  // Reprice the same stock after the harbor bought only one raw good.
  for (const [leg, round] of [2, 6, 10].entries()) {
    const goods = RESOURCES.slice(0, 3 + 2 * leg);
    const products = PRODUCTS.slice(0, 4 + 2 * leg);
    const s = createInitialGameState(0, 1, 0, "open_waters", {
      mode: "horizon",
    });
    s.currentRound = round;
    for (const port of unlockedPorts(s, round)) {
      s.portOfCall = port;
      const local = portGoods(s, port);
      const seen = new Set<string>();
      for (let i = 0; i < 64; i++) {
        const ctx = { seedBase: `quay:${port}:${i}` };
        s.harborPulse = {};
        startPhase1(s, ctx, []);
        const board = s.resourceCards;
        const favorite = goods[i % goods.length];
        s.harborPulse = computeHarborPulse({ [favorite]: 3 }, goods);
        startPhase1(s, ctx, []);
        assertEqual(board.length, 6 + 2 * leg, port);
        for (const [id, lot] of board.entries()) {
          assertEqual(lot.port, port, "market held at the charted port");
          const pulsed = s.resourceCards[id];
          let total = 0;
          for (const [j, unit] of lot.resources.entries()) {
            const changed = pulsed.resources[j];
            assertEqual(changed.type, unit.type, "stock stable");
            assertEqual(changed.quantity, unit.quantity, "quantity stable");
            seen.add(unit.type);
            let expected = unit.price!;
            if (!lot.isProductCard) {
              const [lo, hi] = COMMODITIES[unit.type].basePrice;
              const roll = unit.price! + (local.includes(unit.type) ? 1 : -1);
              assert(
                roll >= lo && roll <= hi,
                `${port} ${unit.type} port price`,
              );
              const pct =
                unit.type === favorite ? 12 : -Math.min(12, 60 / goods.length);
              expected = Math.round((unit.price! * (100 + pct)) / 100);
            }
            assertEqual(
              changed.price,
              expected,
              "Pulse moves each raw unit only",
            );
            total += expected * changed.quantity!;
          }
          assertEqual(pulsed.totalCost, total, "round before multiplying");
        }
      }
      assertArrayEqual(
        [...seen],
        [...goods, ...products],
        `${port} open goods in round ${round}`,
      );
    }
  }
});

test("paying the Broker removes only unaffordable lots from a pending purchase", () => {
  const s = freshState();
  s.phase = 1;
  s.money = 10;
  s.phase2DemandTags = ["Tea"];
  s.resourceCards = [6, 4].map((price, id) => ({
    id,
    port: id === 0 ? "Yangzhou Port" : "Hangzhou Port",
    isProductCard: false,
    totalCost: price,
    resources: [{ type: "Hemp", quantity: 1, price }],
  }));
  const basket = planPurchases(s, [0, 1]);
  assertEqual(basket.after.money, 0, "enough for both");
  purchaseIntel(s, []);
  assertEqual(s.money, 5, "after the rumor");
  const updated = planPurchases(s, basket.ids);
  assertArrayEqual(updated.ids, [1], "only the cheaper lot still fits");
  for (const id of basket.ids) purchaseCard(s, id, []);
  assertEqual(s.money, 1, "old confirmation cannot overdraw");
  assertEqual(s.materialCosts, 4, "only the affordable lot charged");
  assertEqual(s.inventory.Hemp, 9, "one purchased unit");
  assertEqual(
    s.money,
    updated.after.money,
    "the updated basket predicted the result",
  );
});

test("a Fleet volunteer sees why the market is closed before continuing", () => {
  const s = createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" });
  s.fleetTidings = { round: 1, epoch: 0, skipPurchase: true };
  startPhase1(s, { seedBase: "volunteer" }, []);
  assertEqual(s.resourceCards.length, 0, "no lots");
  const html = tradeHtml(s);
  assert(
    html.includes("volunteer") && html.includes("Fleet Tiding"),
    "reason for skipping",
  );
  assert(!/Press a lot|Mark the lots/.test(html), "no invitation to buy");
});

test("a delayed Fleet Tiding closes a dealt market for this round only", () => {
  const s = createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" });
  startPhase1(s, { seedBase: "volunteer" }, []);
  s.money = 1000;
  const plan = planPurchases(s, [0]);
  assertEqual(plan.ids.length, 1, "originally affordable");
  s.fleetTidings = { round: 1, epoch: 0, skipPurchase: true };
  const before = JSON.stringify(s);
  purchaseCard(s, 0, []);
  assertEqual(s.purchaseCount, 0, "stale lot refused");
  assert(JSON.stringify(s) === before, "purse and goods untouched");
  assertEqual(planPurchases(s, plan.ids).ids.length, 0, "old basket cleared");
  assert(!tradeHtml(s).includes('class="pm-lot"'), "no stale lots");
  s.currentRound++;
  startPhase1(s, { seedBase: "volunteer" }, []);
  purchaseCard(s, 0, []);
  assertEqual(s.purchaseCount, 1, "back in business");
});

test("the Broker cannot take a new request after the captain readies", () => {
  const s = freshState();
  startPhase1(s, { seedBase: "broker" }, []);
  const disabled = /<button[^>]* disabled=""/;
  assert(!disabled.test(tradeHtml(s)), "can ask before ready");
  assert(disabled.test(tradeHtml(s, true)), "closed until unready");
  assert(
    !/Press a lot|Mark the lots/.test(tradeHtml(s, true)),
    "waiting hides buying prompts",
  );
});

test("a captain priced out of the market sees how to continue", () => {
  const s = freshState();
  startPhase1(s, { seedBase: "empty-purse" }, []);
  s.money = Math.min(...s.resourceCards.map((c) => c.totalCost)) - 1;
  const short = tradeHtml(s);
  assert(short.includes("1 Gold short"), "nearest cost");
  assert(!/Press a lot|Mark the lots/.test(short), "all lots are out of reach");
  assert(short.includes("continue without buying"), "an action remains");
  s.money++;
  assert(tradeHtml(s).includes("Mark the lots"), "exactly affordable");
});

test("a free lot goes into an empty or overdrawn purse exactly once", () => {
  for (const gold of [-1, 0]) {
    const s = freshState();
    s.phase = 1;
    s.money = gold;
    s.modifierFlags.hemp_price_reduction = 2;
    s.resourceCards = [
      {
        id: 0,
        port: "Quanzhou Port",
        isProductCard: false,
        totalCost: 6,
        resources: [{ type: "Hemp", quantity: 3, price: 2 }],
      },
    ];
    const before = s.inventory.Hemp;
    const plan = planPurchases(s, [0, 0]);
    assertEqual(plan.costs[0], 0, "free basket");
    purchaseCard(s, 0, []);
    purchaseCard(s, 0, []);
    assertEqual(s.inventory.Hemp, before + 3, "cargo once");
    assertEqual(s.money, gold, "balance unchanged");
    assertEqual(s.roundCosts, 0, "no bill");
    assertEqual(planPurchases(s, [0]).ids.length, 0, "sold out");
    assert(
      !/Press a lot|Mark the lots/.test(tradeHtml(s)),
      "no impossible instructions",
    );
  }
});

test("discounted raw lots compare unit prices before discounts on both sides", () => {
  const s = freshState();
  s.phase = 1;
  s.modifierFlags.hemp_price_reduction = 2;
  s.resourceCards = [
    {
      id: 0,
      port: "Quanzhou Port",
      isProductCard: false,
      totalCost: 6,
      resources: [{ type: "Hemp", quantity: 2, price: 3 }],
    },
  ];
  const html = tradeHtml(s);
  assert(
    html.includes("List price 3 each, base 3 to 6"),
    "base range and list price precede discounts",
  );
  const logs: LogLine[] = [];
  purchaseCard(s, 0, logs);
  assertEqual(s.materialCosts, 2, "charged after discount");
  for (const waiting of [true, false]) {
    const loaded: GameState = JSON.parse(JSON.stringify(s));
    const paid = tradeHtml(loaded, waiting);
    assert(paid.includes("Purchased"), "purchase remains visible");
    assert(
      paid.replace(/<[^>]+>/g, "").includes("2 Gold"),
      "discounted price stays visible",
    );
  }
  assert(
    renderLog(logs[0], "en").includes("list price 3"),
    "list price in the ledger",
  );
  assert(renderLog(logs[0], "zh").includes("原价 3"), "Chinese ledger");
});

test("the cost to make a batch is an average for materials alone", () => {
  const s = freshState();
  s.phase = 1;
  s.workers.master = [{ task: null, producedCount: 2, isSkilled: true }];
  s.modifierFlags.purchase_discount = 0.15;
  s.resourceCards = [
    {
      id: 0,
      port: "Hangzhou Port",
      isProductCard: true,
      totalCost: 60,
      resources: [
        { type: "Linen Clothes", quantity: 2, price: 30, materialCost: 9 },
      ],
    },
  ];
  const html = tradeHtml(s);
  assert(
    html.includes("Materials average 9 per batch"),
    "a skilled master produces two",
  );
  assert(
    html.includes("List price 30 each"),
    "list price precedes the discount",
  );
  const logs: LogLine[] = [];
  purchaseCard(s, 0, logs);
  assertEqual(s.materialCosts, 51, "charged once per lot");
  assert(
    renderLog(logs[0], "en").includes("average 9 Gold per batch"),
    "English ledger",
  );
  assert(renderLog(logs[0], "zh").includes("每批材料均价 9"), "Chinese ledger");
});

suite("Broker and order board continuity");

test("Farsight is safe and leaves the Lantern's free Broker rumor subject to a leak", () => {
  // Both rumor streams for this seed roll below 30% on their first leak check.
  const ctx = { seedBase: "farsight-21" };
  for (const farsight of [false, true]) {
    const s = createInitialGameState(0, 20, 1, "monsoon", {
      mode: "horizon",
      ...ctx,
    });
    s.currentRound = 7;
    s.curios = ["celadon_lantern"];
    startBoonDrafting(s, []);
    const before = s.money;
    selectBoon(s, ctx, farsight ? "farsight" : "favorable_tides", []);
    assertEqual(s.revealedIntel.length, farsight ? 1 : 0, "automatic rumor");
    assertClose(raidChance(s), 0.28, 1e-9, "Farsight never leaks");
    assertEqual(s.rumorsThisRound, 0, "Lantern still available");
    purchaseIntel(s, []);
    assertEqual(s.revealedIntel.length, farsight ? 2 : 1, "Broker's rumor");
    assertEqual(s.money, before, "no fee");
    assertClose(raidChance(s), 0.36, 1e-9, "the free Broker rumor can leak");
    assertEqual(
      rumorQuote(s).cost,
      farsight ? 3 : 5,
      "Lantern spent, Broker line applies",
    );
  }
});

test("late actions cannot buy tips after the market or sell new production after trading", () => {
  for (const phase of [
    0,
    1,
    "barter",
    "worker_mgmt",
    2,
    3,
    4,
    5,
    "chart",
    "module_draft",
    "module_swap",
    "curio_draft",
    "bankruptcy",
    "endgame",
  ] as const) {
    const s = createInitialGameState(0, 5);
    s.phase = phase;
    s.phase2DemandTags = ["Tea"];
    s.inventory.Brocade = 1;
    s.customerCards = [
      {
        id: 0,
        demandPort: "Guangzhou Port",
        resources: [{ type: "Brocade", required: 1 }],
        totalItems: 1,
        reward: 90,
        isProductOrder: true,
      },
    ];
    const before = JSON.stringify(s);
    if (phase !== 1) purchaseIntel(s, []);
    if (phase !== 2) {
      assertEqual(
        planDeliveries(s, [0]).ids.length,
        0,
        "no stale sale preview",
      );
      completeOrder(s, 0, []);
      callBrokersFavor(s, "Brocade", 1, []);
    }
    assert(
      JSON.stringify(s) === before,
      `phase ${phase} accepted a stale action`,
    );
  }
});

test("a small purse buys exactly the rumors on the button, including the Interpreter's", () => {
  for (const interpreter of [false, true])
    for (let left = 1; left <= 5; left++)
      for (let gold = 2; gold <= 5; gold++) {
        const s = freshState("open_waters");
        s.phase = 1;
        s.currentRound = 5;
        s.shipLevel = 3;
        s.money = gold;
        equipModule(
          s,
          MODULES.find((m) => m.id === "brokers_network")!,
          null,
          [],
        );
        if (interpreter)
          equipModule(
            s,
            MODULES.find((m) => m.id === "ocean_relay")!,
            null,
            [],
          );
        s.phase2DemandTags = ["Hemp", "Tea", "Silk", "Brocade", "Sachet"].slice(
          0,
          left,
        );
        const quoted = rumorQuote(s);
        const paid = Math.min(left, 2, Math.floor(gold / 2));
        assertEqual(quoted.cost, 2 * paid, "affordable price");
        assertEqual(
          quoted.free,
          Number(interpreter && left > paid),
          "extra rumor",
        );
        purchaseIntel(s, []);
        assertEqual(gold - s.money, quoted.cost, "charged as quoted");
        assertEqual(
          s.revealedIntel.length,
          paid + quoted.free,
          "all rumors delivered",
        );
        startPhase2(s, { seedBase: "broker" }, []);
        for (const intel of s.revealedIntel) {
          const o = s.customerCards.find((o) => o.id === intel.orderId);
          assert(
            o?.demandPort === intel.port && o.resources[0].type === intel.item,
            "guarantee",
          );
        }
      }
});

test("a Favor takes exactly the selected goods from the hold, even outside the ordinary draw", () => {
  for (const good of [...RESOURCES, ...PRODUCTS]) {
    const s = createInitialGameState(0, 5, 0, "fair_winds");
    s.phase = 2;
    s.inventory[good] = 6;
    callBrokersFavor(s, good, 6, []);
    const order = s.customerCards[0];
    assertEqual(order.resources[0].type, good, "chosen good");
    assertEqual(order.totalItems, 6, "chosen quantity");
    const plan = planDeliveries(s, [order.id, order.id], "broker");
    completeOrder(s, order.id, [], "broker");
    completeOrder(s, order.id, [], "broker");
    assertEqual(s.inventory[good], 0, "sold once");
    assertEqual(s.money, plan.after.money, "quoted earnings");
    assertEqual(s.score, plan.after.score, "quoted Reputation");
    assertEqual(s.orderCount, 1, "no repeat delivery");
  }
});

function tradeHtml(game: GameState, waiting = false) {
  const noop = () => {};
  const common = {
    game,
    members: [],
    marks: {
      purchase: game.phase === 1 && !waiting ? planPurchases(game, []) : null,
      delivery: game.phase === 2 && !waiting ? planDeliveries(game, []) : null,
      after: game,
      toggle: noop,
      settle: undefined,
    },
    phaseSync: {
      waiting,
      ready: null,
      readyCount: 0,
      requiredCount: 0,
      markReady: noop,
      cancelReady: noop,
      restartVoyage: noop,
      startGame: noop,
      startError: null,
    },
  };
  const board =
    game.phase === 1
      ? createElement(Purchase, { ...common, onShowRumors: noop })
      : createElement(Orders, { ...common, act: noop });
  return renderToStaticMarkup(createElement(TooltipProvider, null, board));
}

test("waiting for the harbor cannot spend a Favor or invite a disabled delivery", () => {
  const s = createInitialGameState(0, 5);
  s.phase = 2;
  s.inventory.Tea = 2;
  s.customerCards = [
    {
      id: 0,
      demandPort: "Hakata",
      resources: [{ type: "Tea", required: 2 }],
      totalItems: 2,
      reward: 30,
      isProductOrder: false,
    },
  ];
  const open = tradeHtml(s);
  assert(
    open.includes("Favor") && open.includes("Mark it"),
    "both actions available",
  );
  const waiting = tradeHtml(s, true);
  assert(!waiting.includes("Favor"), "cannot spend the one Favor while ready");
  assert(
    !waiting.includes("Mark it"),
    "cannot mark until the vote is withdrawn",
  );
});

test("a delivered ticket keeps its Gold and Reputation through ready, reload and unready", () => {
  for (const rolls of [false, true]) {
    const s = createInitialGameState(0, 5, 0, "open_waters", {
      mode: "horizon",
      seedBase: "orders6",
    });
    s.phase = 2;
    s.curios = ["quanzhou_abacus", "empty_gourd"];
    if (rolls) {
      s.shipLevel = 2;
      for (const id of ["salvage_crane", "tax_evasion"])
        equipModule(
          s,
          MODULES.find((m) => m.id === id)!,
          null,
          [],
        );
    }
    s.inventory.Tea = 2;
    s.customerCards = [
      {
        id: 0,
        demandPort: "Hakata",
        resources: [{ type: "Tea", required: 2 }],
        totalItems: 2,
        reward: 30,
        isProductOrder: false,
      },
    ];
    // 30 + 3 Abacus + 3 Gourd. Freight is 5. Seed orders6 refunds it
    // and triggers a 20 Gold audit that does not reduce Reputation.
    assert(tradeHtml(s).includes(">+31<"), "before any roll");
    completeOrder(s, 0, []);
    const earned = rolls ? 16 : 31;
    const reputation = rolls ? 36 : 31;
    assertEqual(s.money, 100 + earned, "Gold received");
    assertEqual(s.score, reputation, "Reputation received");
    for (const waiting of [true, false]) {
      const html = tradeHtml(JSON.parse(JSON.stringify(s)), waiting);
      assertEqual(
        html.split(`>+${earned}<`).length - 1,
        2,
        "tab and ticket show actual Gold",
      );
      assert(html.includes(`+${reputation} Reputation`), "actual Reputation");
      if (rolls) assert(html.includes("audit 20"), "actual penalty");
    }
  }
});

test("a fractional quantity cannot consume the voyage's only Favor", () => {
  const s = createInitialGameState(0, 5);
  s.phase = 2;
  s.inventory.Tea = 2;
  const before = JSON.stringify(s);
  callBrokersFavor(s, "Tea", 2.5, []);
  assert(JSON.stringify(s) === before, "whole units only");
});

test("Broker's Favor settles at the rate on the confirmed side of the UTC rollover", () => {
  const boundary = Date.UTC(2026, 1, 2);
  for (const offset of [-1, 0]) {
    const s = createInitialGameState(0, 5, 0, "open_waters", {
      mode: "horizon",
      seedBase: "broker-hand-check",
    });
    s.phase = 2;
    s.inventory.Tea = 2;
    callBrokersFavor(s, "Tea", 2, []);
    const plan = planDeliveries(s, [0], currentAgeId(boundary + offset));
    // The 35 Gold sale pays freight 5, and a cut of 3 before the
    // Broker's Age or 2 during it. No second clock read during dispatch.
    const earned = offset < 0 ? 27 : 28;
    assertEqual(plan.after.money, 100 + earned, "quoted proceeds");
    settleMarks(plan, s, []);
    assertEqual(s.money, 100 + earned, "confirmed proceeds");
    assertEqual(s.score, earned, "confirmed Reputation");
  }
});

test("competing marks apply first and last bonuses to their own sales before commission", () => {
  for (const held of [5, 6, 7])
    for (const favorFirst of [true, false])
      for (const age of [null, "broker"] as const) {
        const s = createInitialGameState(0, 5, 0, "open_waters", {
          mode: "horizon",
          seedBase: "broker-hand-check",
        });
        s.phase = 2;
        s.inventory.Tea = held;
        s.curios = ["quanzhou_abacus", "empty_gourd"];
        s.modifierFlags.top_order_bonus = 0.2;
        s.customerCards = [
          {
            id: 0,
            demandPort: "Guangzhou Port",
            resources: [{ type: "Tea", required: 4 }],
            totalItems: 4,
            reward: 30,
            isProductOrder: false,
          },
        ];
        callBrokersFavor(s, "Tea", 2, []);
        assertEqual(s.customerCards[1].reward, 35, "seeded Favor");
        // The 35 Gold Favor is excluded from the auction. The regular
        // order always gets 6, then the Abacus or Gourd adds 3 if eligible.
        const regular = 36 + (!favorFirst || held === 6 ? 3 : 0);
        // The 35 or 38 Gold sale has a base cut of 3 or 4. Age reduces
        // those to 2 or 3. Freight is 5 for the Favor and 8 otherwise.
        const boosted = favorFirst || held === 6;
        const commission = (boosted ? 4 : 3) - Number(age === "broker");
        const favor = (boosted ? 38 : 35) - commission;
        const ids = favorFirst ? [1, 0] : [0, 1];
        const plan = planDeliveries(s, ids, age);
        const both = held >= 6;
        const revenue =
          (both || favorFirst ? favor : 0) +
          (both || !favorFirst ? regular : 0);
        const freight = both ? 13 : favorFirst ? 5 : 8;
        assertEqual(plan.ids.length, both ? 2 : 1, "competing marks");
        if (both || favorFirst)
          assertEqual(
            plan.quotes[1].commission,
            commission,
            "cut after bonuses",
          );
        assertEqual(plan.after.money, 100 + revenue - freight, "Gold preview");
        assertEqual(plan.after.score, revenue - freight, "Reputation preview");
        for (const id of ids) completeOrder(s, id, [], age);
        assertEqual(s.roundRevenue, revenue, "sale proceeds before freight");
        assertEqual(s.roundCosts, freight, "freight charged");
        assertEqual(s.money, 100 + revenue - freight, "committed Gold");
        assertEqual(s.score, revenue - freight, "committed Reputation");
        assertEqual(
          s.inventory.Tea,
          held - (both ? 6 : favorFirst ? 2 : 4),
          "remaining Tea",
        );
      }
});

test("a Horizon Levy ticket is identified separately from a Classic Mandate", () => {
  const s = createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" });
  s.phase = 2;
  s.customerCards = [
    {
      id: 1,
      demandPort: "Hakata",
      resources: [{ type: "Tea", required: 2 }],
      totalItems: 2,
      reward: 10,
      isProductOrder: false,
      isMandate: true,
      isLevy: true,
    },
  ];
  assert(tradeHtml(s).includes(">Levy<"), "identify the Assessment order");
  s.customerCards[0].isLevy = false;
  assert(tradeHtml(s).includes("Mandate"), "retain Classic badge");
});

test("an exhausted Broker stops advertising a price on the market", () => {
  const s = freshState();
  s.phase = 1;
  s.phase2DemandTags = ["Tea"];
  assert(tradeHtml(s).includes(", 5 Gold"), "rumor on sale");
  assertEqual(
    rumorOffer(s, "en")?.label,
    "Buy a rumor, 5 Gold",
    "English offer",
  );
  assertEqual(
    rumorOffer(s, "zh")?.label,
    "购得1条密语，5金币",
    "Chinese offer",
  );
  purchaseIntel(s, []);
  assert(!tradeHtml(s).includes(", 5 Gold"), "sold out");
  assert(
    !rumorOffer(s, "en") && !rumorOffer(s, "zh"),
    "no phantom offer in the dialog",
  );
});

const ok = summary();
process.exit(ok ? 0 : 1);
