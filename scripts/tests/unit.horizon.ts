import { createElement } from "react";
import { throws } from "node:assert/strict";
import { weightedPick } from "../../src/lib/game/rng";
import { renderToStaticMarkup } from "react-dom/server";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import { Welcome } from "../../src/components/portmasters/game/phases/Welcome";
import {
  asItWillSail,
  boardingState,
} from "../../src/components/portmasters/game/boarding";
import { beginRoomVoyage } from "../../src/lib/usePhaseSync";
import { reducer } from "../../src/lib/useGameSession";
import {
  applyFleetEnsignEffects,
  ensignStartingGoldPenalty,
} from "../../src/lib/game/fleet/ensigns";
import { modulePoolLines } from "../../src/lib/i18n/draftPoolText";
import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import {
  suite,
  test,
  assert,
  assertClose,
  assertEqual,
  assertArrayEqual,
  summary,
  english,
  seedBaseForRoll,
} from "./harness";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  MODULES,
  COMMODITIES,
  RECIPES,
  ORIGINS,
  PRODUCT_PRICES,
  countedGood,
  PORTS_TIER0,
  PORTS_TIER1,
  TRADE_LINES,
  ITEMS,
  normalizeOrigin,
  originById,
  originSummary,
  originUnlocked,
  tradeLineById,
  WORKER_TYPES,
  type EdictId,
  type Module,
  type OriginId,
  type TradeLineId,
} from "../../src/lib/game/constants";
import { guideText, tutorialSteps } from "../../src/lib/game/manual";
import {
  HORIZON_LEGS,
  MANDATE_TEMPLATES,
  difficultyConfig,
  escortRateFor,
  horizonAssessmentRounds,
  marketCountsFor,
  type Difficulty,
} from "../../src/lib/game/difficulty";
import {
  ALMANAC_ENTRIES,
  ALMANAC_TYPE_ORDER,
  ALMANAC_UNLOCK_SCHEDULE,
  ALMANAC_UNLOCK_SCHEDULE_ZH,
  almanacKey,
  curioUnlockLevel,
  discoveriesFromGameState,
  isKnownAlmanacKey,
  mergeAlmanac,
  moduleUnlockLevel,
  parseAlmanac,
  tidingUnlockLevel,
} from "../../src/lib/game/almanac";
import {
  compareDailyResults,
  dailyDateLabel,
  dailyDifficultyFor,
  dailyOriginFor,
  dailyProgressFromSave,
  dailyVoyageFor,
  rankDailyResults,
} from "../../src/lib/game/daily";
import { dailyFirstAssessment } from "../../src/lib/game/dailyPreview";
import { applyFleetRedSailsEffects } from "../../src/lib/game/fleet/redsails";
import { applyFleetRoleEffects } from "../../src/lib/game/fleet/orders";
import { alignFleetAssessments } from "../../src/lib/game/fleet/assessment";
import {
  highestSealFor,
  parseStatsByDifficulty,
  recordVoyageInStats,
  renownStartingGoldBonus,
  sealsUnlockedFor,
  statsKeyFor,
} from "../../src/lib/game/legacy";
import {
  MAX_SEAL,
  SEALS,
  highestSealUnlocked,
  normalizeSeal,
  sealBoonRerollCost,
  sealByLevel,
  sealCurioOfferSize,
  sealDemandMultiplier,
  sealDoubleFinalRaid,
  sealMaintenanceSurcharge,
  sealOrderPenalty,
  sealRaidBonus,
  sealRenownMultiplier,
  sealRoman,
  sealStartingGoldPenalty,
} from "../../src/lib/game/seals";
import {
  describeTidingChoice,
  describeTidingEffect,
  oddsPhrase,
  oddsWord,
  TIDINGS,
  tidingById,
  tidingsFor,
  tidingChoiceCost,
  tidingChoiceLabel,
  tidingTitle,
  tidingText,
  tidingOutcomeZh,
} from "../../src/lib/game/tidings";
import {
  applyBoon,
  activeChartTrait,
  activeEdict,
  applyOrigin,
  beginVoyage,
  boonRerollCost,
  calcIncomeTax,
  calcTransportCost,
  calcVAT,
  chartLeads,
  chartOptions,
  chartPortsForLeg,
  chartNewPortsForLeg,
  assessorPortForLeg,
  portGoods,
  chartPreview,
  canPay,
  chooseCurio,
  choosePortOfCall,
  chooseTerms,
  dragonKingDue,
  pendingTerms,
  phaseLabelFor,
  termsOffered,
  courseLockedThisRound,
  completeOrder,
  completePhase1,
  currentAssessment,
  dealCurioOffer,
  demandScale,
  describeDemand,
  describeDues,
  describeEdict,
  ensureChart,
  escortAvailable,
  escortCost,
  explainCardPrice,
  explainExpectedPrice,
  explainTransportCost,
  explainVAT,
  FINAL_ASSESSMENT_REPUTATION,
  finishSettlement,
  getHireCost,
  hasCurio,
  hireEscort,
  hireWorker,
  IMPERIAL_WRIT_SCALE,
  incomeTaxRate,
  isAssessmentChartRound,
  lacquerLedgerWaives,
  lineCounts,
  lineLit,
  maintenanceDue,
  MARKET_DAY_EXTRA_LOTS,
  minFreight,
  moduleDraftSize,
  moduleSlots,
  equipModule,
  handleModuleSelect,
  finalizeModuleSwap,
  tidingChoicesFor,
  nextAssessment,
  originGoldDelta,
  payMaintenance,
  payWages,
  pendingTiding,
  PILGRIM_CURIO_CHOICES,
  processProduction,
  purchaseIntel,
  planDeliveries,
  quoteOrder,
  raidChance,
  raidRisk,
  raidsTwice,
  resolvePirateAttack,
  resolveTiding,
  restartGame,
  rollHorizonVoyage,
  rumorQuote,
  rumorUnitCost,
  scaledDemand,
  assessmentGoldNeeded,
  assessmentPreview,
  setSail,
  settleAssessment,
  shedBurdenAtTemple,
  showWelcome,
  snapToCheckpoint,
  shipUpgradePrice,
  skipBoon,
  startBoonDrafting,
  startCharting,
  moduleDraftPool,
  startModuleDrafting,
  startPhase1,
  startPhase2,
  swapBoonChoices,
  takeTempleCurio,
  TEMPLE_CURIO_COST,
  TEMPLE_SHED_COST,
  templeCurioCost,
  templeShedCost,
  tidingDoneThisRound,
  tidingDraws,
  UNDER_WATCH_SCALE,
  upgradeShip,
  settleOutstandingDebts,
  skipUpgrade,
} from "../../src/lib/game/engine";
import {
  levyOrderFor,
  rollAssessmentSchedule,
  takeCurio,
} from "../../src/lib/game/engine/horizon";
import {
  countsAsSolvent,
  crownWinner,
  outcomeOf,
} from "../../src/lib/game/conclusion";
import { PULSE_CAP } from "../../src/lib/game/harborPulse";
import { MAX_PLAUSIBLE_GOLD_PER_ROUND } from "../../src/lib/game/integrity";
import {
  CHART_TRAIT_INFO,
  CHART_TRAITS,
  STANDING_TRAITS,
  WANDERING_TRAITS,
  createInitialGameState,
  isAssessmentDemand,
  normalizeHorizonFields,
  type Assessment,
  type AssessmentDemand,
  type ChartTrait,
  type GameContext,
  type GameState,
  type OrderCard,
  type ResourceCard,
} from "../../src/lib/game/types";

const ctx: GameContext = { seedBase: "horizon:tester" };

function horizonState(
  difficulty: Difficulty = "fair_winds",
  round = 1,
  solo = true,
): GameState {
  const s = createInitialGameState(0, 1, 0, difficulty, {
    mode: "horizon",
    solo,
  });
  s.currentRound = round;
  return s;
}

function assessment(
  round: number,
  demand: AssessmentDemand,
  overrides: Partial<Assessment> = {},
): Assessment {
  return {
    leg: 1,
    round,
    final: false,
    demand,
    edict: "ministry_of_rites",
    ...overrides,
  };
}

function withCurio(
  id: string,
  difficulty: Difficulty = "fair_winds",
  round = 1,
) {
  const s = horizonState(difficulty, round);
  s.curios = [id];
  return s;
}

function withEdict(
  edict: EdictId,
  difficulty: Difficulty = "fair_winds",
  round = 1,
) {
  const s = horizonState(difficulty, round);
  s.assessments = [assessment(round, { kind: "tribute", gold: 0 }, { edict })];
  return s;
}

function order(
  overrides: Partial<OrderCard> & { resources: OrderCard["resources"] },
): OrderCard {
  return {
    id: 0,
    demandPort: "Quanzhou Port",
    reward: 100,
    totalItems: overrides.resources.reduce(
      (sum, r) => sum + (r.required ?? 0),
      0,
    ),
    isProductOrder: false,
    ...overrides,
  };
}

// Seeded rolls
suite("voyage rolls are seeded and idempotent");

test("the same seed and epoch roll the same Assessments and curio deck", () => {
  const a = horizonState("open_waters", 1, false);
  const b = horizonState("open_waters", 1, false);
  const logs: LogLine[] = [];
  rollHorizonVoyage(a, ctx);
  rollHorizonVoyage(b, ctx);
  assertEqual(
    JSON.stringify(a.assessments),
    JSON.stringify(b.assessments),
    "assessments match for the same seed",
  );
  assertArrayEqual(a.curioDeck, b.curioDeck, "curio deck matches");
  logs.length = 0;
});

test("rolling a voyage that already has Assessments never rerolls them", () => {
  const s = horizonState("monsoon", 1, false);
  rollHorizonVoyage(s, ctx);
  const first = JSON.stringify(s.assessments);
  const deck = [...s.curioDeck];
  rollHorizonVoyage(s, ctx);
  assertEqual(JSON.stringify(s.assessments), first, "Assessments unchanged");
  assertArrayEqual(s.curioDeck, deck, "deck unchanged");
});

test("a different voyage epoch gets a different roll", () => {
  const a = horizonState("open_waters", 1, false);
  const b = horizonState("open_waters", 1, false);
  b.voyageEpoch = 1;
  rollHorizonVoyage(a, ctx);
  rollHorizonVoyage(b, ctx);
  assert(
    JSON.stringify(a.assessments) !== JSON.stringify(b.assessments),
    "Assessments differ across epochs",
  );
  assert(
    JSON.stringify(a.curioDeck) !== JSON.stringify(b.curioDeck),
    "curio deck differs across epochs",
  );
});

test("a classic voyage rolls no Assessments and no curio deck", () => {
  const s = createInitialGameState(0, 1, 0, "fair_winds");
  rollHorizonVoyage(s, ctx);
  beginVoyage(s, ctx, []);
  assertEqual(s.assessments.length, 0, "no Assessments on a classic voyage");
  assertEqual(s.curioDeck.length, 0, "no curio deck on a classic voyage");
});

test("each tier's Assessments fall on its leg rounds and only the last is final", () => {
  for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const) {
    const s = horizonState(difficulty, 1, false);
    beginVoyage(s, ctx, []);
    const legs = HORIZON_LEGS[difficulty];
    assertEqual(
      s.assessments.length,
      legs.legs.length,
      `${difficulty}: one Assessment per leg`,
    );
    assertArrayEqual(
      s.assessments.map((a) => a.round),
      horizonAssessmentRounds(difficulty),
      `${difficulty}: assessment rounds`,
    );
    assertEqual(
      s.assessments.filter((a) => a.final).length,
      1,
      `${difficulty}: exactly one final Assessment`,
    );
    assert(
      s.assessments[s.assessments.length - 1].final,
      `${difficulty}: the last leg's Assessment is the final one`,
    );
    assertEqual(
      new Set(s.assessments.map((a) => a.edict)).size,
      s.assessments.length,
      `${difficulty}: no edict repeats within a voyage`,
    );
    for (const a of s.assessments) {
      assertEqual(a.leg, s.assessments.indexOf(a) + 1, "leg numbering");
      assert(
        a.demand.kind === "tribute" ||
          a.demand.kind === "levy" ||
          a.demand.kind === "feat",
        "demand kind is known",
      );
    }
  }
});

test("a Fair Winds deck only offers curios its two legs can use", () => {
  const s = horizonState("fair_winds", 1, false);
  rollHorizonVoyage(s, ctx);
  for (const id of s.curioDeck) {
    const c = CURIOS.find((x) => x.id === id);
    assert(!!c, `deck id ${id} exists in CURIOS`);
    assert(c!.tier <= 1, `${id} is a tier 0 or tier 1 curio`);
  }
});

// Assessments
suite("assessment demand and settlement");

test("a ship joining in the Shipyard looks ahead past the missed Assessment", () => {
  const late = horizonState("open_waters", 1, false);
  snapToCheckpoint(late, ctx, 4, "4", []);
  assertEqual(nextAssessment(late)?.round, 8, "the last order board closed");
  assertEqual(late.assessments[0].result, undefined, "no unearned result");
  late.phase = "module_draft";
  assertEqual(
    nextAssessment(late)?.round,
    8,
    "the draft also follows settlement",
  );
  late.phase = "module_swap";
  assertEqual(nextAssessment(late)?.round, 8, "as does a replacement");
  late.currentRound = 12;
  assertEqual(nextAssessment(late), undefined, "no future demand at the end");
});

test("the Fleet Treasury covers the Debtor's share and toll, and Diplomacy halves only numerical Edicts", () => {
  const s = withEdict("customs_censor", "open_waters", 8);
  s.origin = "dragon_debtor";
  s.assessments[0].demand = { kind: "tribute", gold: 160 };
  s.fleetTalents = {
    epoch: 0,
    round: 8,
    extraCargoLots: 0,
    vatScale: 1,
    formationCut: 0,
    freightFloor: 0,
    raidWard: false,
    edictScale: 0.5,
  };
  s.money = 18;
  const share = s.assessments[0].demand;
  for (const lang of ["en", "zh"] as const) {
    const payer = lang === "en" ? "Treasury" : "金库";
    assert(
      describeDemand(share, lang, s).includes(payer),
      "Fleet pays Tribute",
    );
    const toll = describeDues(s, lang).join();
    assert(toll.includes(payer) && toll.includes("50"), "Fleet pays the toll");
  }
  const preview = assessmentPreview(s, 18);
  assertEqual(preview.charge, 0, "captain owes only maintenance");
  assertEqual(preview.verdict, "none", "no personal verdict");
  for (const edict of EDICTS) {
    const expected = {
      salt_commissioner: ["50%", "50%"],
      customs_censor: ["50%", "50%"],
      silk_censor: ["10%", "10%"],
      grain_inspector: ["one fewer", "少一"],
      admiralty_envoy: [edict.desc, edict.descZh!],
      ministry_of_rites: [edict.desc, edict.descZh!],
    }[edict.id];
    for (const [i, lang] of (["en", "zh"] as const).entries()) {
      assert(describeEdict(s, edict, lang).includes(expected[i]), edict.id);
    }
    s.currentRound = 9;
    assertEqual(
      describeEdict(s, edict, "en"),
      edict.desc,
      "a stale hook has no effect",
    );
    s.currentRound = 8;
  }
});

test("seeded Assessments use the stated rounds, demands, prices and draw weights", () => {
  // The guide's eight round numbers and Tribute amounts, independent of the
  // schedule under test. Use a fixed seed set and a wide six-sigma bound on
  // the four long-run frequencies to catch a missing or misweighted branch.
  for (const [tier, legs] of [
    [
      "fair_winds",
      [
        [4, 45],
        [8, 120],
      ],
    ],
    [
      "open_waters",
      [
        [4, 70],
        [8, 160],
        [12, 280],
      ],
    ],
    [
      "monsoon",
      [
        [6, 90],
        [12, 210],
        [16, 360],
      ],
    ],
  ] as const) {
    const seen = new Set<string>();
    const counts = { tribute: 0, levy: 0, orders: 0, hold_gold: 0 };
    for (let seed = 0; seed < 1000; seed++) {
      const schedule = rollAssessmentSchedule(`audit:${tier}:${seed}`, tier);
      assertEqual(schedule.length, legs.length, tier);
      assertEqual(
        new Set(schedule.map((a) => a.edict)).size,
        legs.length,
        "distinct Edicts",
      );
      for (const [i, a] of schedule.entries()) {
        const [round, gold] = legs[i];
        assertEqual(a.round, round, tier);
        assertEqual(a.final, i === legs.length - 1, tier);
        const d = a.demand;
        const kind = d.kind === "feat" ? d.feat : d.kind;
        seen.add(`${round}:${kind}:${a.edict}`);
        counts[kind]++;
        if (d.kind === "tribute") assertEqual(d.gold, gold, tier);
        else if (d.kind === "levy")
          assertEqual(d.reward, [34, 65, 105][i], tier);
        else if (d.feat === "orders") assertEqual(d.count, 3 + i, tier);
        else assertEqual(d.gold, Math.round(gold * 1.5), tier);
      }
    }
    assertEqual(
      seen.size,
      legs.length * 4 * 6,
      "every demand and Edict on each leg",
    );
    const n = legs.length * 1000;
    for (const [kind, weight] of [
      ["tribute", 0.4],
      ["levy", 0.3],
      ["orders", 0.15],
      ["hold_gold", 0.15],
    ] as const)
      assertClose(
        counts[kind],
        n * weight,
        6 * Math.sqrt(n * weight * (1 - weight)),
        kind,
      );
  }
});

test("the Cicada leaves 0 Gold and still faces the Assessment", () => {
  const s = withCurio("jade_cicada", "fair_winds", 4);
  s.phase = 3;
  s.money = 1;
  s.assessments = [assessment(4, { kind: "tribute", gold: 45 })];
  const preview = assessmentPreview(s, 15);
  assert(preview.cicada, "the unpaid bills consume the Cicada");
  assertEqual(preview.balanceAfterBills, 0, "no negative balance");
  assertEqual(preview.verdict, "failed", "the Tribute still falls due");
  assertEqual(preview.charge, 0, "no partial payment");
  assert(hasCurio(s, "jade_cicada"), "forecast keeps the Cicada");
  finishSettlement(s, []);
  assertEqual(s.money, 0, "purse after settlement");
  assertEqual(s.tributeArrears, 45, "the unpaid Tribute carries");
  assert(!hasCurio(s, "jade_cicada"), "the actual bill consumes it");
});

test("nextAssessment skips an earlier unresolved demand a late joiner never saw", () => {
  const s = horizonState("fair_winds", 5, false);
  s.assessments = [
    assessment(4, { kind: "tribute", gold: 45 }),
    assessment(8, { kind: "tribute", gold: 120 }, { leg: 2, final: true }),
  ];
  assertEqual(nextAssessment(s)?.round, 8, "points at the coming Assessment");
  s.currentRound = 4;
  assertEqual(currentAssessment(s)?.round, 4, "current round finds its own");
  s.currentRound = 6;
  assertEqual(currentAssessment(s), undefined, "no Assessment this round");
});

test("Under Watch raises the demand, the Imperial Writ lowers it, and together they cancel", () => {
  const a = assessment(4, { kind: "tribute", gold: 100 });
  const plain = horizonState("fair_winds", 4, false);
  assertEqual(
    scaledDemand(plain, a).kind === "tribute"
      ? (scaledDemand(plain, a) as { gold: number }).gold
      : -1,
    100,
    "plain demand",
  );
  plain.burdens = ["under_watch"];
  const watched = scaledDemand(plain, a) as { gold: number };
  assertEqual(
    watched.gold,
    Math.ceil(100 * UNDER_WATCH_SCALE),
    "Under Watch +25%",
  );
  plain.curios = ["imperial_writ"];
  assertEqual(
    demandScale(plain),
    UNDER_WATCH_SCALE * IMPERIAL_WRIT_SCALE,
    "both apply",
  );
  const canceled = scaledDemand(plain, a) as { gold: number };
  assertEqual(canceled.gold, 100, "the two adjustments cancel out");

  const writOnly = horizonState("fair_winds", 4, false);
  writOnly.curios = ["imperial_writ"];
  assertEqual(
    (scaledDemand(writOnly, a) as { gold: number }).gold,
    Math.ceil(100 * IMPERIAL_WRIT_SCALE),
    "the Writ asks 20% less",
  );
});

test("a demand whose scale is exactly whole Gold asks that Gold, not one more", () => {
  // Imperial Clerk (x0.85) with the Imperial Writ (x0.8): 75 * 0.68 = 51 exactly.
  const clerk = horizonState("fair_winds", 4, false);
  clerk.origin = "imperial_clerk";
  clerk.curios = ["imperial_writ"];
  assertEqual(
    (
      scaledDemand(clerk, assessment(4, { kind: "tribute", gold: 75 })) as {
        gold: number;
      }
    ).gold,
    51,
    "the Clerk and the Writ stack to 68%",
  );
  // Under Watch (x1.25), Owed a Favor (x1.2) and the Writ (x0.8): 5 * 1.2 = 6 exactly.
  const burdened = horizonState("fair_winds", 4, false);
  burdened.burdens = ["under_watch", "owed_favor"];
  burdened.curios = ["imperial_writ"];
  assertEqual(
    (
      scaledDemand(burdened, assessment(4, { kind: "tribute", gold: 5 })) as {
        gold: number;
      }
    ).gold,
    6,
    "two burdens and the Writ stack to 120%",
  );
});

test("a Tribute passes only when the whole sum is on hand, and is deducted when paid", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 60;
  s.fixedCost = 0;
  s.assessments = [assessment(4, { kind: "tribute", gold: 45 })];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "passed", "verdict recorded");
  assertEqual(s.money, 15, "Tribute taken in full");
});

test("a failed Tribute on Fair Winds leaves Under Watch instead of ending the voyage", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 0;
  s.fixedCost = 0;
  s.assessments = [assessment(4, { kind: "tribute", gold: 45 })];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "failed", "verdict recorded");
  assert(s.burdens.includes("under_watch"), "Under Watch laid");
  assertEqual(s.gameOver, false, "voyage continues");
  assertEqual(s.phase, 4, "moves on to the Shipyard");
});

test("a lapsed Tribute on Fair Winds is carried to the next Assessment", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 0;
  s.fixedCost = 0;
  s.assessments = [
    assessment(4, { kind: "tribute", gold: 45 }),
    assessment(8, { kind: "tribute", gold: 120 }, { leg: 2, final: true }),
  ];
  const logs: LogLine[] = [];
  finishSettlement(s, logs);
  assertEqual(s.tributeArrears, 45, "the unpaid Tribute is owed");
  assert(
    english(logs).includes(
      "⚖️ The unpaid 45 Gold is carried to your next Assessment.",
    ),
    "the log says the sum is carried",
  );
});

test("a failed Levy or Feat carries nothing of its own", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 0;
  s.fixedCost = 0;
  s.orderCount = 0;
  s.assessments = [
    assessment(4, { kind: "feat", feat: "orders", count: 3 }),
    assessment(8, { kind: "tribute", gold: 120 }, { leg: 2, final: true }),
  ];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "failed", "setup: the Feat fails");
  assertEqual(s.tributeArrears, 0, "only an unpaid Tribute is owed");
});

test("arrears fall due on top of Under Watch, so a lapse never costs less than paying", () => {
  const finalWith = (money: number) => {
    const s = horizonState("fair_winds", 8, false);
    s.phase = 3;
    s.money = money;
    s.fixedCost = 0;
    s.burdens = ["under_watch"];
    s.tributeArrears = 45;
    s.assessments = [
      assessment(8, { kind: "tribute", gold: 120 }, { leg: 2, final: true }),
    ];
    finishSettlement(s, []);
    return s;
  };
  const due = Math.ceil(120 * UNDER_WATCH_SCALE) + 45;
  assert(due > 45 + 120, "the lapse costs more than paying both on time");
  const short = finalWith(due - 1);
  assertEqual(
    short.assessments[0].result,
    "failed",
    "one Gold short of the demand plus arrears fails",
  );
  assertEqual(short.money, due - 1, "a failed check takes nothing");
  assertEqual(
    short.tributeArrears,
    0,
    "the voyage is done, so nothing is carried",
  );
  const paid = finalWith(due);
  assertEqual(
    paid.assessments[0].result,
    "passed",
    "demand plus arrears passes",
  );
  assertEqual(paid.money, 0, "both sums are taken");
  assertEqual(paid.tributeArrears, 0, "and nothing is owed afterwards");
});

test("a Levy delivered while arrears go unpaid still fails", () => {
  const levyWith = (money: number) => {
    const s = horizonState("fair_winds", 8, false);
    s.tributeArrears = 45;
    s.assessments = [
      assessment(
        8,
        {
          kind: "levy",
          port: "Quanzhou Port",
          resources: [{ type: "Hemp", required: 2 }],
          reward: 30,
        },
        { leg: 2, final: true },
      ),
    ];
    startPhase2(s, ctx, []);
    const levy = s.customerCards.find((o) => o.isLevy)!;
    s.inventory.Hemp = 5;
    s.money = 100;
    completeOrder(s, levy.id, []);
    s.money = money;
    s.phase = 3;
    s.fixedCost = 0;
    const logs: LogLine[] = [];
    finishSettlement(s, logs);
    return { s, logs };
  };
  const short = levyWith(44);
  assertEqual(
    short.s.assessments[0].result,
    "failed",
    "delivery alone is not enough",
  );
  assert(
    english(short.logs).includes("⚖️ You also owe 45 Gold and hold only 44."),
    "the log says the arrears were the problem",
  );
  const paid = levyWith(45);
  assertEqual(
    paid.s.assessments[0].result,
    "passed",
    "delivery and arrears pass",
  );
  assertEqual(paid.s.money, 0, "the arrears are taken");
});

test("assessmentGoldNeeded counts the arrears on top of the demand", () => {
  const s = horizonState("fair_winds", 8, false);
  s.tributeArrears = 45;
  s.assessments = [
    assessment(
      8,
      { kind: "feat", feat: "hold_gold", gold: 180 },
      { leg: 2, final: true },
    ),
  ];
  assertEqual(assessmentGoldNeeded(s), 225, "hold 180 after paying 45");
  s.assessments = [
    assessment(
      8,
      { kind: "feat", feat: "orders", count: 5 },
      { leg: 2, final: true },
    ),
  ];
  assertEqual(
    assessmentGoldNeeded(s),
    45,
    "an orders Feat needs only the arrears",
  );
  s.tributeArrears = 0;
  assertEqual(assessmentGoldNeeded(s), 0, "and nothing once nothing is owed");
});

test("a failed Assessment on Open Waters impounds the ship and ends the voyage", () => {
  const s = horizonState("open_waters", 4, false);
  s.phase = 3;
  s.money = 20;
  s.fixedCost = 18;
  s.assessments = [assessment(4, { kind: "tribute", gold: 999 })];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "failed", "verdict recorded");
  assertEqual(String(s.phase), "endgame", "endgame screen");
  assertEqual(s.outcome, "impounded", "outcome reported to the server");
  assertEqual(s.gameOver, true, "voyage over");
});

test("the final Assessment commends a passing captain with Reputation", () => {
  const s = horizonState("fair_winds", 8, false);
  s.phase = 3;
  s.money = 20;
  s.fixedCost = 0;
  s.assessments = [
    assessment(8, { kind: "tribute", gold: 10 }, { leg: 2, final: true }),
  ];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "passed", "verdict recorded");
  assertEqual(s.score, FINAL_ASSESSMENT_REPUTATION, "final commendation paid");
});

test("a Feat of orders passes on the round's own tally", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 50;
  s.fixedCost = 0;
  s.orderCount = 3;
  s.assessments = [assessment(4, { kind: "feat", feat: "orders", count: 3 })];
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "passed", "three fills meet the Feat");
});

test("a Feat of holding Gold is checked after the bills", () => {
  const s = horizonState("fair_winds", 4, false);
  s.phase = 3;
  s.money = 50;
  s.fixedCost = 10;
  s.assessments = [
    assessment(4, { kind: "feat", feat: "hold_gold", gold: 45 }),
  ];
  finishSettlement(s, []);
  assertEqual(
    s.assessments[0].result,
    "failed",
    "10 Gold of maintenance leaves only 40 against a 45 Gold Feat",
  );
});

test("a Levy appears as an Imperial order and is cleared by delivering it", () => {
  const s = horizonState("fair_winds", 4, false);
  s.currentRound = 4;
  s.assessments = [
    assessment(4, {
      kind: "levy",
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", required: 2 }],
      reward: 30,
    }),
  ];
  startPhase2(s, ctx, []);
  const levy = s.customerCards.find((o) => o.isLevy);
  assert(!!levy, "the Levy is on the board");
  assertEqual(levy!.isProductOrder, false, "no VAT on an Imperial Levy");
  s.inventory.Hemp = 5;
  s.money = 100;
  completeOrder(s, levy!.id, []);
  assert(s.completedOrders.includes(levy!.id), "order marked complete");
  s.phase = 3;
  s.fixedCost = 0;
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "passed", "delivery clears the Levy");
});

// Every Levy a run of seeds rolls, with the leg it fell on.
function levies(
  difficulty: Difficulty,
  seeds: number,
  chartSeed?: (seed: string) => string,
): {
  leg: number;
  seed: string;
  demand: Extract<AssessmentDemand, { kind: "levy" }>;
}[] {
  const out: {
    leg: number;
    seed: string;
    demand: Extract<AssessmentDemand, { kind: "levy" }>;
  }[] = [];
  for (let i = 0; i < seeds; i++) {
    const seed = `levy:${difficulty}:${i}`;
    for (const a of rollAssessmentSchedule(
      seed,
      difficulty,
      0,
      chartSeed?.(seed) ?? seed,
    ))
      if (a.demand.kind === "levy")
        out.push({ leg: a.leg, seed, demand: a.demand });
  }
  return out;
}

test("a Levy waits at the port the chart ends its leg on", () => {
  for (const difficulty of [
    "fair_winds",
    "open_waters",
    "monsoon",
  ] as Difficulty[]) {
    const found = levies(difficulty, 60);
    assert(found.length > 0, `${difficulty}: the seeds roll some Levies`);
    for (const { leg, seed, demand } of found)
      assertEqual(
        demand.port,
        assessorPortForLeg(seed, 0, leg),
        `${difficulty} leg ${leg}: the Levy names the assessor's port`,
      );
  }
  // And the voyage itself charts that same port as the leg's last stop.
  const s = createInitialGameState(0, 1, 0, "open_waters", {
    mode: "horizon",
    solo: true,
  });
  const voyageCtx: GameContext = { seedBase: "levy:voyage" };
  beginVoyage(s, voyageCtx, []);
  const first = s.assessments[0];
  const chart = s.chart!;
  assertEqual(
    chart.columns[chart.columns.length - 1][0].port,
    assessorPortForLeg("levy:voyage", 0, 1),
    "the first leg's chart ends at the assessor's port",
  );
  if (first.demand.kind === "levy")
    assertEqual(
      first.demand.port,
      chart.columns[chart.columns.length - 1][0].port,
      "and a Levy there names it",
    );
});

test("on a shared chart every captain's Levy names the same port", () => {
  const shared = () => "room:shared";
  for (const { leg, demand } of levies("open_waters", 60, shared))
    assertEqual(
      demand.port,
      assessorPortForLeg("room:shared", 0, leg),
      `leg ${leg}: the port comes from the shared chart seed, not the captain's own`,
    );
});

test("Levy goods vary by voyage but keep the template's shape and worth", () => {
  const value = (g: string) =>
    RECIPES[g]?.value ??
    (COMMODITIES[g]
      ? (COMMODITIES[g].basePrice[0] + COMMODITIES[g].basePrice[1]) / 2
      : 0);
  for (const difficulty of [
    "fair_winds",
    "open_waters",
    "monsoon",
  ] as Difficulty[]) {
    const sets = new Map<number, Set<string>>();
    for (const { leg, demand } of levies(difficulty, 120)) {
      const template = MANDATE_TEMPLATES[Math.min(leg, 3) - 1].resources;
      assertArrayEqual(
        demand.resources.map((r) => r.required),
        template.map((r) => r.required),
        `${difficulty} leg ${leg}: the same counts as the template`,
      );
      assertEqual(
        new Set(demand.resources.map((r) => r.type)).size,
        demand.resources.length,
        `${difficulty} leg ${leg}: no good is asked for twice`,
      );
      demand.resources.forEach((r, i) => {
        const was = template[i].type;
        assertEqual(
          !!RECIPES[r.type],
          !!RECIPES[was],
          `${difficulty} leg ${leg}: ${r.type} is the same kind as ${was}`,
        );
        const ratio = value(r.type) / value(was);
        assert(
          ratio >= 0.5 && ratio <= 2,
          `${difficulty} leg ${leg}: ${r.type} is worth between half and double ${was}`,
        );
      });
      const key = demand.resources.map((r) => r.type).join("+");
      if (!sets.has(leg)) sets.set(leg, new Set());
      sets.get(leg)!.add(key);
    }
    for (const [leg, keys] of sets)
      assert(
        keys.size > 1,
        `${difficulty} leg ${leg}: the Levy is not the same list every voyage`,
      );
  }
});

test("describeDemand names each demand plainly", () => {
  assertEqual(
    describeDemand({ kind: "tribute", gold: 45 }),
    "Tribute: pay 45 Gold",
    "tribute",
  );
  assertEqual(
    describeDemand({
      kind: "levy",
      port: "Quanzhou Port",
      resources: [{ type: "Hemp", required: 2 }],
      reward: 30,
    }),
    "Levy: deliver 🧶Hemp×2 to Quanzhou Port",
    "levy",
  );
  const one = { kind: "feat", feat: "orders", count: 1 } as const;
  assertEqual(
    describeDemand(one),
    "Feat: complete 1 trade order in the round",
    "singular",
  );
  assertEqual(
    describeDemand(one, "zh"),
    "功业：本回合完成 1 笔交易订单",
    "one order",
  );
  assertEqual(
    describeDemand({ kind: "feat", feat: "orders", count: 3 }),
    "Feat: complete 3 trade orders in the round",
    "feat orders",
  );
  assertEqual(
    describeDemand({ kind: "feat", feat: "hold_gold", gold: 90 }),
    "Feat: hold 90 Gold after wages and maintenance",
    "feat hold",
  );
});

// Jade Curio offers
suite("curio offers");

test("passing an Assessment on an earlier leg offers three curios, and choosing one moves to the Shipyard", () => {
  const s = horizonState("fair_winds", 4, false);
  rollHorizonVoyage(s, ctx);
  s.phase = 3;
  s.money = 100;
  s.fixedCost = 0;
  s.assessments = [assessment(4, { kind: "tribute", gold: 10 })];
  const deckBefore = s.curioDeck.length;
  const logs: LogLine[] = [];
  finishSettlement(s, logs);
  assertEqual(String(s.phase), "curio_draft", "offer screen");
  assertEqual(s.curioChoices.length, 3, "three offered");
  assertEqual(
    s.curioDeck.length,
    deckBefore - 3,
    "the three offered leave the deck",
  );
  const picked = s.curioChoices[0];
  chooseCurio(s, picked, logs);
  assertEqual(String(s.phase), "4", "choice moves on");
  assert(s.curios.includes(picked), "chosen curio aboard");
  assertEqual(s.curioChoices.length, 0, "offer cleared");
});

test("the Pilgrim and Assessment offers skip spent and held pieces", () => {
  for (const pilgrim of [false, true]) {
    const s = horizonState();
    s.renownLevel = 20;
    s.curios = ["tide_table"];
    s.curiosSpent = ["imperial_writ"];
    s.curioDeck = [
      "imperial_writ",
      "tide_table",
      "lacquer_ledger",
      "jade_cicada",
    ];
    if (pilgrim) {
      s.origin = "pilgrim";
      applyOrigin(s, []);
    } else dealCurioOffer(s, []);
    assertEqual(
      s.curioChoices.join(),
      "lacquer_ledger,jade_cicada",
      "working pieces in deck order",
    );
    assertEqual(s.curioDeck.length, 0, "declined pieces do not return");
  }
});

test("a stale or repeated curio choice changes nothing", () => {
  const s = horizonState("fair_winds", 4, false);
  rollHorizonVoyage(s, ctx);
  s.phase = "curio_draft";
  s.curioChoices = ["tide_table", "jade_cicada", "lacquer_ledger"];
  const logs: LogLine[] = [];
  chooseCurio(s, "tide_table", logs);
  assertEqual(String(s.phase), "4", "first choice accepted");
  const moneyPhase = s.phase;
  chooseCurio(s, "jade_cicada", logs);
  assertEqual(s.phase, moneyPhase, "second click ignored");
  assert(!s.curios.includes("jade_cicada"), "nothing added");
});

test("an empty deck simply skips the offer and goes to the Shipyard", () => {
  const s = horizonState("fair_winds", 4, false);
  s.curioDeck = [];
  s.phase = 3;
  s.money = 100;
  s.fixedCost = 0;
  s.assessments = [assessment(4, { kind: "tribute", gold: 10 })];
  finishSettlement(s, []);
  assertEqual(s.phase, 4, "no offer to make");
});

// Curio effects, each pinned to the function that quotes and the one
// that charges or pays.
suite("curio effects");

test("weavers_thimble: new Weavers and Master Weavers arrive skilled", () => {
  const s = withCurio("weavers_thimble");
  s.phase = "worker_mgmt";
  s.money = 100;
  hireWorker(s, "weaver", []);
  hireWorker(s, "master", []);
  assertEqual(s.workers.weaver[0].isSkilled, true, "weaver skilled");
  assertEqual(s.workers.master[0].isSkilled, true, "master skilled");
  hireWorker(s, "sachet_maker", []);
  assertEqual(
    s.workers.sachet_maker[0].isSkilled,
    false,
    "other artisans unaffected",
  );
});

test("glaziers_seal: new Potters and Coppersmiths arrive skilled", () => {
  const s = withCurio("glaziers_seal", "open_waters", 5);
  s.phase = "worker_mgmt";
  s.money = 100;
  hireWorker(s, "potter", []);
  hireWorker(s, "coppersmith", []);
  assertEqual(s.workers.potter[0].isSkilled, true, "potter skilled");
  assertEqual(s.workers.coppersmith[0].isSkilled, true, "coppersmith skilled");
  hireWorker(s, "weaver", []);
  assertEqual(s.workers.weaver[0].isSkilled, false, "weaver unaffected");
});

test("silkworm_basket: the port card and the price estimate both take 1 Gold off each Silk", () => {
  const s = withCurio("silkworm_basket");
  const card: ResourceCard = {
    id: 0,
    port: "Quanzhou Port",
    resources: [{ type: "Silk", quantity: 3, price: 7 }],
    totalCost: 21,
    isProductCard: false,
  };
  assertEqual(explainCardPrice(s, card).final, 18, "3 Silk, 3 Gold off");
});

test("dragon_kiln_ember: a Kiln good's quoted reward is what the order pays", () => {
  const s = withCurio("dragon_kiln_ember", "open_waters", 5);
  s.inventory["Bronze Mirror"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Bronze Mirror", required: 1 }],
      reward: 100,
      isProductOrder: true,
    }),
  ];
  const q = quoteOrder(s, s.customerCards[0]);
  assert(
    q.bonuses.some((b) => b.name === "Dragon Kiln Ember"),
    "quote names the curio",
  );
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(s.money - before, q.net, "settlement matches the quote");
});

test("spice_scale: a Southern Seas good's quoted reward is what the order pays", () => {
  const s = withCurio("spice_scale", "open_waters", 9);
  s.inventory["Foreign Balm"] = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Foreign Balm", required: 1 }],
      reward: 100,
      isProductOrder: true,
    }),
  ];
  const q = quoteOrder(s, s.customerCards[0]);
  assert(
    q.bonuses.some((b) => b.name === "Spice Merchant's Scale"),
    "quote names the curio",
  );
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(s.money - before, q.net, "settlement matches the quote");
});

test("tide_table: the freight floor drops to 3 Gold, quoted and charged", () => {
  const s = withCurio("tide_table");
  assertEqual(minFreight(s), 3, "floor is 3");
  assertEqual(calcTransportCost(s, 1), 3, "a one item order pays the floor");
  assertEqual(
    explainTransportCost(s, 1).final,
    calcTransportCost(s, 1),
    "quote matches the charge",
  );
});

test("lacquered_hull: maintenance is 4 Gold lower, quoted and charged", () => {
  const s = withCurio("lacquered_hull");
  const due = maintenanceDue(s);
  assertEqual(due, s.fixedCost - 4, "four Gold off the tier fee");
  const before = s.money;
  payMaintenance(s, []);
  assertEqual(before - s.money, due, "the bill charged is the bill quoted");
});

test("celadon_lantern: the round's first rumor is free, the next is not", () => {
  const s = withCurio("celadon_lantern");
  s.phase2DemandTags = ["Hemp", "Silk", "Tea", "Sachet", "Brocade"];
  s.money = 100;
  assertEqual(rumorQuote(s).cost, 0, "first rumor quoted free");
  const before = s.money;
  s.phase = 1;
  purchaseIntel(s, []);
  assertEqual(s.money, before, "charged nothing");
  assertEqual(s.revealedIntel.length, 1, "one rumor revealed");
  assertEqual(rumorQuote(s).cost, s.intelCost, "second rumor costs full price");
});

test("teahouse_token: one extra buyer joins the board", () => {
  const plain = horizonState("fair_winds", 1, false);
  startPhase2(plain, ctx, []);
  const s = withCurio("teahouse_token");
  startPhase2(s, ctx, []);
  assertEqual(
    s.customerCards.length,
    plain.customerCards.length + 1,
    "one more order than the plain board",
  );
});

test("monsoon_pennant: the escort fee is halved, quoted and charged", () => {
  const s = withCurio("monsoon_pennant");
  s.money = 200;
  const fee = escortCost(s);
  assertEqual(
    fee,
    Math.floor(200 * escortRateFor("fair_winds") * 0.5),
    "half the tier's escort rate",
  );
  const before = s.money;
  s.phase = 3;
  hireEscort(s, []);
  assertEqual(before - s.money, fee, "charged the quoted fee");
});

test("rice_wine_cask: each artisan wage is 2 Gold lower, quoted and charged", () => {
  const s = withCurio("rice_wine_cask");
  s.money = 100;
  assertEqual(getHireCost(s, "weaver"), 6, "8 minus 2");
  s.phase = "worker_mgmt";
  hireWorker(s, "weaver", []);
  const before = s.money;
  payWages(s, []);
  assertEqual(before - s.money, 6, "the wage paid is the wage quoted");
});

test("foremans_whistle: promotion lands after the first item, not the second", () => {
  const s = withCurio("foremans_whistle");
  s.workers.weaver.push({
    task: "Linen Clothes",
    producedCount: 0,
    isSkilled: false,
  });
  processProduction(s, []);
  assertEqual(s.workers.weaver[0].producedCount, 1, "one item made");
  assertEqual(s.workers.weaver[0].isSkilled, true, "promoted at one");

  const plain = horizonState();
  plain.workers.weaver.push({
    task: "Linen Clothes",
    producedCount: 0,
    isSkilled: false,
  });
  processProduction(plain, []);
  assertEqual(
    plain.workers.weaver[0].isSkilled,
    false,
    "without the curio, one item is not enough",
  );
});

test("lacquer_ledger: three orders in a round waive the income tax", () => {
  const s = withCurio("lacquer_ledger");
  s.orderCount = 3;
  assertEqual(lacquerLedgerWaives(s), true, "three orders waives");
  assertEqual(calcIncomeTax(s, 100), 0, "no tax charged");
  s.orderCount = 2;
  assertEqual(lacquerLedgerWaives(s), false, "two orders does not");
  assertEqual(calcIncomeTax(s, 100), 10, "tax charged again");
});

test("quanzhou_abacus: the round's first order pays 10% more, quoted and settled", () => {
  const s = withCurio("quanzhou_abacus");
  s.inventory.Hemp = 10;
  const first = order({
    id: 0,
    resources: [{ type: "Hemp", required: 2 }],
    reward: 100,
  });
  s.customerCards = [first];
  const q = quoteOrder(s, first);
  assert(
    q.bonuses.some((b) => b.name === "Quanzhou Abacus"),
    "first order quoted the bonus",
  );
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(s.money - before, q.net, "first order settles at the quote");

  const second = order({
    id: 1,
    resources: [{ type: "Hemp", required: 2 }],
    reward: 100,
  });
  s.customerCards = [second];
  assert(
    !quoteOrder(s, second).bonuses.some((b) => b.name === "Quanzhou Abacus"),
    "second order no longer pays it",
  );
});

test("all six delivery sequences settle first-use, last-stock and commission effects across reloads", () => {
  const sequences = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  for (let mask = 0; mask < 32; mask++) {
    const [abacus, gourd, surplus, wind, broker] = [1, 2, 4, 8, 16].map(
      (bit) => !!(mask & bit),
    );
    const age = broker ? "broker" : null;
    for (const ids of sequences) {
      const label = `kit ${mask}, delivery order ${ids}`;
      let g = horizonState("open_waters", 8);
      g.phase = 2;
      g.renownLevel = 10;
      if (abacus) g.curios.push("quanzhou_abacus");
      if (gourd) g.curios.push("empty_gourd");
      if (wind) {
        g.activeBoonId = "borrowed_east_wind";
        g.modifierFlags.transport_chain_discount = 5;
      }
      let hemp = (g.inventory.Hemp = surplus ? 17 : 16);
      let tea = (g.inventory.Tea = 3);
      const opening = g.money;
      g.customerCards = [
        order({
          id: 0,
          reward: 34,
          isMandate: true,
          isLevy: true,
          resources: [
            { type: "Hemp", required: 4 },
            { type: "Tea", required: 3 },
          ],
        }),
        order({
          id: 1,
          reward: 19,
          resources: [{ type: "Hemp", required: 2 }],
        }),
        order({
          id: 2,
          reward: 100,
          isBrokerFavor: true,
          resources: [{ type: "Hemp", required: 10 }],
        }),
      ];
      g.brokersFavorUsed = true;
      // A stale ID and a double click must not consume the opening bonus.
      const plan = planDeliveries(g, [99, ids[0], ...ids], age);
      assertEqual(plan.ids.join(), ids.join(), label);
      let revenue = 0;
      let freight = 0;
      for (const [position, id] of ids.entries()) {
        hemp -= [4, 2, 10][id];
        if (id === 0) tea -= 3;
        let sale = [34, 19, 100][id];
        if (abacus && position === 0) sale += Math.trunc(sale / 10);
        // Emptying two goods on the same Levy still gives just one bonus.
        if (gourd && (id === 0 || hemp === 0)) sale += Math.trunc(sale / 10);
        // The only two possible Favor totals here are 100 and 110.
        // The 200 Gold saturation curve pays 78 and 84 before Age relief.
        const cut = id === 2 ? (sale === 100 ? 22 : 26) : 0;
        const commission = broker ? Math.trunc((3 * cut) / 4) : cut;
        const cost = Math.max(0, [14, 5, 20][id] - (wind ? 5 * position : 0));
        revenue += sale - commission;
        freight += cost;
        assertEqual(plan.quotes[id].commission, commission, label);
        assertEqual(plan.quotes[id].net, sale - commission - cost, label);
        completeOrder(g, id, [], age);
        g = JSON.parse(JSON.stringify(g));
        normalizeHorizonFields(g, { mode: "horizon", solo: true });
        const receipt = JSON.stringify(g);
        completeOrder(g, id, [], broker ? null : "broker");
        assertEqual(
          JSON.stringify(g) === receipt,
          true,
          "replay changed a paid ticket, " + label,
        );
        assertEqual(g.inventory.Hemp, hemp, label);
        assertEqual(g.inventory.Tea, tea, label);
        assertEqual(g.roundRevenue, revenue, label);
        assertEqual(g.roundCosts, freight, label);
        assertEqual(g.money, opening + revenue - freight, label);
        assertEqual(g.score, revenue - freight, label);
      }
      assertEqual(plan.after.money, g.money, "plan reconciles, " + label);
      assertEqual(plan.after.score, g.score, "Reputation reconciles, " + label);
    }
  }
});

test("jade_cicada: the first bankruptcy becomes a 0 Gold survival, once", () => {
  const s = withCurio("jade_cicada");
  s.phase = 3;
  s.currentRound = 1;
  s.money = 0;
  s.fixedCost = 15;
  finishSettlement(s, []);
  assertEqual(s.gameOver, false, "voyage survives");
  assertEqual(s.phase, 4, "moves on");
  assert(s.curiosSpent.includes("jade_cicada"), "curio spent");
  assertEqual(hasCurio(s, "jade_cicada"), false, "no longer working");

  s.phase = 3;
  s.currentRound = 2;
  s.money = 0;
  finishSettlement(s, []);
  assertEqual(
    String(s.phase),
    "bankruptcy",
    "the second time is a real bankruptcy",
  );
  assertEqual(s.outcome, "bankrupt", "outcome reported");
});

test("jade_cicada: a profitable round's income tax is waived with the rest of its bills", () => {
  for (const wages of [false, true]) {
    const s = withCurio("jade_cicada");
    s.phase = 3;
    s.currentRound = 1;
    // Sold well, then a raid took the purse before the bills came due.
    s.money = 0;
    s.roundRevenue = 300;
    s.roundCosts = 60;
    if (wages)
      s.workers.weaver.push({
        task: null,
        producedCount: 0,
        isSkilled: false,
      });
    finishSettlement(s, []);
    assertEqual(s.money, 0, "saved with 0 Gold");
    const logs: LogLine[] = [];
    skipUpgrade(s, logs);
    assertEqual(s.money, 0, "sails on with 0 Gold, never in debt");
    assertEqual(s.incomeTaxPaid, 0, "no tax booked");
    assert(
      english(logs).some((line) => line.includes("waive this round's income")),
      "the waived tax is named in the log",
    );
    // Only that round: the next profitable one is taxed as usual.
    s.roundRevenue = 100;
    s.money = 100;
    s.phase = 4;
    skipUpgrade(s, []);
    assertEqual(s.money, 90, "the next round is taxed again");
  }
});

test("jade_cicada: a wage rescue never announces the bankruptcy it prevents", () => {
  const s = withCurio("jade_cicada");
  s.phase = 3;
  s.currentRound = 1;
  s.money = 0;
  s.fixedCost = 15;
  s.workers.weaver.push({
    task: null,
    producedCount: 0,
    isSkilled: false,
  });
  const logs: LogLine[] = [];
  finishSettlement(s, logs);
  assertEqual(s.gameOver, false, "voyage survives");
  assertEqual(s.phase, 4, "moves on");
  assert(s.curiosSpent.includes("jade_cicada"), "curio spent");
  assert(
    !english(logs).some(
      (line) =>
        line.includes("forced bankruptcy") ||
        line.includes("Cannot continue sailing"),
    ),
    "no bankruptcy announced when the Curio saves the settlement",
  );
  assert(
    english(logs).some((line) =>
      line.includes("waive this round's ship maintenance"),
    ),
    "the waived maintenance is named in the log",
  );
  assert(
    !english(logs).some((line) => line.includes("No Gold left to pay")),
    "no maintenance line claims an empty purse after the rescue",
  );
});

test("hundred_patch_robe: plain cloth pays 25% more, dearer goods do not", () => {
  const s = withCurio("hundred_patch_robe", "open_waters", 8);
  const plain = horizonState("open_waters", 8);
  for (const good of ["Linen Clothes", "Cotton Clothes", "Brocade"]) {
    const card = order({
      resources: [{ type: good, required: 2 }],
      isProductOrder: true,
    });
    s.inventory[good] = plain.inventory[good] = 3;
    s.customerCards = [card];
    const base = quoteOrder(plain, card);
    const taxed = 100 - calcVAT(plain, good, 50) * 2;
    const extra = good === "Brocade" ? 0 : Math.floor(taxed * 0.25);
    assertEqual(quoteOrder(s, card).net - base.net, extra, `${good} quoted`);
    const before = s.money;
    s.phase = 2;
    completeOrder(s, 0, []);
    assertEqual(s.money - before, base.net + extra, `${good} settled`);
    s.completedOrders = [];
  }
});

test("empty_gourd: 10% more only when an order uses the last of a good", () => {
  const card = order({
    resources: [
      { type: "Hemp", required: 2 },
      { type: "Tea", required: 1 },
    ],
  });
  const names = (hemp: number, tea: number) => {
    const s = withCurio("empty_gourd");
    s.inventory.Hemp = hemp;
    s.inventory.Tea = tea;
    return quoteOrder(s, card).bonuses.map((b) => b.name);
  };
  assertArrayEqual(names(3, 2), [], "goods to spare");
  assertArrayEqual(names(2, 5), ["Empty Gourd"], "the last of one good");
  assertArrayEqual(names(2, 1), ["Empty Gourd"], "of both, counted once");
  assertArrayEqual(names(1, 5), [], "short, so nothing is promised");
});

test("twin_carp_casket: 12 Gold for each Tiding answered, but not for the one that brings it", () => {
  const s = forcedTiding("dragon_messenger", "fair_winds");
  s.curios = ["twin_carp_casket"];
  s.money = 100;
  const story = pendingTiding(s)!;
  // An answer with one certain ending, so its own Gold is known.
  const sure = story.choices.find((c) => c.outcomes.length === 1)!;
  const own = sure.outcomes[0].effects.reduce(
    (sum, e) => sum + (e.kind === "gold" ? e.amount : 0),
    0,
  );
  assert(resolveTiding(s, ctx, sure.id, []), "answered");
  assertEqual(s.money, 100 + own + 12, "the story's Gold and 12 more");
  assert(
    s.tidingHistory[0].result.includes("held 12 Gold") &&
      s.tidingHistory[0].resultZh!.includes("12 金币"),
    "the card says so in both languages",
  );
  const won = forcedTiding("last_heirloom", "monsoon");
  won.origin = "fallen_prince";
  won.renownLevel = 20;
  // Every other curio is aboard already, so the Casket is the one left.
  won.curios = CURIOS.map((c) => c.id).filter(
    (id) => id !== "twin_carp_casket",
  );
  won.money = 100;
  assert(resolveTiding(won, ctx, "show_face", []), "the jade is given");
  assert(won.curios.includes("twin_carp_casket"), "the Casket itself");
  assertEqual(won.money, 100, "it pays from the next story on");
});

test("cricket_cage: 8 Gold for a quiet round without an escort", () => {
  const night = (raid: boolean, escort: boolean) => {
    const s = withCurio("cricket_cage", "monsoon");
    s.money = 100;
    const odds = raidChance(s);
    s.seedBase = seedBaseForRoll(s, "raid", (r) => r < odds === raid);
    s.phase = 3;
    if (escort) hireEscort(s, []);
    const before = s.money;
    resolvePirateAttack(s, []);
    return s.money - before;
  };
  assertEqual(night(false, false), 8, "a quiet round alone");
  assertEqual(night(false, true), 0, "an escort keeps its own watch");
  assertEqual(night(true, false), -100, "a raid takes the purse as ever");
});

test("incense_clock: every draft and every reroll offers four different boons", () => {
  for (const [id, size] of [
    ["incense_clock", 4],
    ["tide_table", 3],
  ] as const) {
    const s = withCurio(id);
    s.money = 500;
    startBoonDrafting(s, []);
    for (const when of ["draft", "reroll"]) {
      assertEqual(s.boonChoices.length, size, `${id} ${when}`);
      assertEqual(
        new Set(s.boonChoices.map((b) => b.id)).size,
        size,
        `${id} ${when} repeats nothing`,
      );
      swapBoonChoices(s, []);
    }
  }
});

test("chicken_cup: 12 Reputation for each kiln or forge order, and no Gold", () => {
  const s = withCurio("chicken_cup", "open_waters", 4);
  const plain = horizonState("open_waters", 4);
  for (const good of ["Celadon Ware", "Bronze Mirror", "Linen Clothes"]) {
    const card = order({
      resources: [{ type: good, required: 1 }],
      isProductOrder: true,
    });
    s.inventory[good] = 3;
    s.customerCards = [card];
    s.completedOrders = [];
    const net = quoteOrder(plain, card).net;
    const before = { money: s.money, score: s.score };
    s.phase = 2;
    completeOrder(s, 0, []);
    assertEqual(s.money - before.money, net, `${good} pays the same Gold`);
    assertEqual(
      s.score - before.score - Math.floor(net),
      good === "Linen Clothes" ? 0 : 12,
      `${good} Reputation`,
    );
  }
});

test("lubans_rule: one module past the ship's level, even at level 0", () => {
  const plain = horizonState();
  const s = withCurio("lubans_rule");
  assertEqual(maintenanceDue(s), maintenanceDue(plain), "no upkeep");
  assertEqual(moduleSlots(plain), 0, "a new ship has no slot");
  assertEqual(moduleSlots(s), 1, "the Rule makes one");
  for (const [i, id] of ["bulk_hauler", "brokers_network"].entries()) {
    equipModule(s, pieceModule(id), null, []);
    assertEqual(s.equippedModules.length, 1, `install ${i + 1}: one aboard`);
  }
  s.shipLevel = 1;
  equipModule(s, pieceModule("brokers_network"), null, []);
  assertEqual(s.equippedModules.length, 2, "level 1 carries two");
  // Handing the Rule over never throws a module overboard, and the next
  // install has to replace one.
  s.origin = "fallen_prince";
  dealCurioOffer(s, []);
  takeCurio(s, "lubans_rule", []);
  assertEqual(s.curios.length, 0, "the Rule is gone");
  assertEqual(s.equippedModules.length, 2, "both modules stay");
  assertEqual(moduleSlots(s), 1, "though the ship has one slot");
  const saved = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(saved, saved);
  assertEqual(saved.equippedModules.length, 2, "and a reload keeps them");
  s.phase = 4;
  startModuleDrafting(s);
  handleModuleSelect(s, 0, []);
  assertEqual(
    String(s.phase),
    "module_swap",
    "a third asks which one to replace",
  );
  finalizeModuleSwap(s, 0, []);
  assertEqual(s.equippedModules.length, 2, "and replaces it");
});

test("imperial_writ: the next Assessment asks 20% less, then the Writ is spent", () => {
  const s = withCurio("imperial_writ");
  s.phase = 3;
  s.currentRound = 4;
  s.money = 80;
  s.fixedCost = 0;
  s.assessments = [assessment(4, { kind: "tribute", gold: 100 })];
  assertEqual(
    (scaledDemand(s, s.assessments[0]) as { gold: number }).gold,
    80,
    "quoted demand is 80",
  );
  finishSettlement(s, []);
  assertEqual(s.assessments[0].result, "passed", "80 Gold clears it");
  assertEqual(s.money, 0, "exactly the quoted sum taken");
  assert(s.curiosSpent.includes("imperial_writ"), "Writ spent");
});

// Edicts, each held to the function it changes.
suite("edicts");

test("salt_commissioner: freight doubles, quoted and charged", () => {
  const plain = horizonState("fair_winds", 1, false);
  const s = withEdict("salt_commissioner");
  assertEqual(
    calcTransportCost(s, 10),
    calcTransportCost(plain, 10) * 2,
    "freight doubled",
  );
  assertEqual(
    explainTransportCost(s, 10).final,
    calcTransportCost(s, 10),
    "quote matches the charge",
  );
});

test("customs_censor: VAT doubles, quoted and charged", () => {
  const plain = horizonState("fair_winds", 1, false);
  const s = withEdict("customs_censor");
  assertEqual(
    calcVAT(s, "Sachet", 400),
    calcVAT(plain, "Sachet", 400) * 2,
    "VAT doubled",
  );
  assertEqual(
    explainVAT(s, "Sachet", 400).final,
    calcVAT(s, "Sachet", 400),
    "quote matches the charge",
  );
});

test("grain_inspector: two fewer cargo lots reach the market", () => {
  const plain = horizonState("fair_winds", 1, false);
  startPhase1(plain, ctx, []);
  const s = withEdict("grain_inspector");
  startPhase1(s, ctx, []);
  assertEqual(
    s.resourceCards.length,
    plain.resourceCards.length - 2,
    "two fewer lots",
  );
});

test("admiralty_envoy: no escort can be hired this round", () => {
  const s = withEdict("admiralty_envoy");
  s.money = 200;
  assertEqual(escortAvailable(s), false, "escorts forbidden");
  const before = s.money;
  s.phase = 3;
  hireEscort(s, []);
  assertEqual(s.money, before, "no fee charged");
  assertEqual(s.escortHired, false, "no escort hired");
});

test("silk_censor: Silk goods pay 20% less, quoted and settled", () => {
  const s = withEdict("silk_censor");
  s.inventory.Silk = 5;
  s.customerCards = [
    order({
      id: 0,
      resources: [{ type: "Silk", required: 1 }],
      reward: 100,
      isProductOrder: false,
    }),
  ];
  const q = quoteOrder(s, s.customerCards[0]);
  assert(
    q.bonuses.some((b) => b.name.includes("Silk Censor")),
    "quote names the edict",
  );
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 0, []);
  assertEqual(s.money - before, q.net, "settlement matches the quote");
});

test("ministry_of_rites: no boons are offered, and skipBoon sails on", () => {
  const s = withEdict("ministry_of_rites");
  assertEqual(activeEdict(s), "ministry_of_rites", "edict in force");
  startBoonDrafting(s, []);
  assertEqual(s.phase, 5, "draft screen");
  assertEqual(s.boonChoices.length, 0, "no boons offered");
  skipBoon(s, ctx, []);
  assertEqual(s.phase, 1, "sails on to Phase 1");
});

// Coverage
// The Sea Chart
suite("the Sea Chart");

function charted(round = 1, epoch = 0): GameState {
  const s = createInitialGameState(0, 1, epoch, "fair_winds", {
    mode: "horizon",
    solo: true,
  });
  s.currentRound = round;
  startCharting(s, [], ctx);
  return s;
}

test("the chart is seeded per leg, shaped by the leg, and never rerolled", () => {
  const a = charted();
  const b = charted();
  assertEqual(
    JSON.stringify(a.chart),
    JSON.stringify(b.chart),
    "the same seed and epoch draw the same chart",
  );
  const chart = a.chart!;
  assertEqual(chart.leg, 1, "round one charts the first leg");
  assertArrayEqual(chart.rounds, [1, 2, 3, 4], "one column per leg round");
  chart.columns.forEach((col, i) => {
    if (i === chart.columns.length - 1)
      assertEqual(
        col.length,
        1,
        "the final column holds the Assessor's port alone",
      );
    else
      assert(
        col.length >= 2 && col.length <= 3,
        "every earlier column offers two or three ports",
      );
  });
  for (let i = 0; i < chart.columns.length - 1; i++) {
    const next = chart.columns[i + 1].map((c) => c.port);
    const prior = chart.columns[i];
    for (const card of prior) {
      assert(
        card.leads.length >= 1 && card.leads.length <= 2,
        "every card leads to at least one port, at most two, next round",
      );
      for (const lead of card.leads)
        assert(
          next.includes(lead),
          "every lead names a port in the next column",
        );
    }
    for (const port of next)
      assert(
        prior.some((c) => c.leads.includes(port)),
        "every port next round is reachable from a card this round",
      );
  }
  const saved = JSON.stringify(a.chart);
  a.currentRound = 3;
  ensureChart(a, { seedBase: "someone:else" });
  assertEqual(JSON.stringify(a.chart), saved, "a charted leg is kept as is");
  const later = charted(1, 7);
  assert(
    JSON.stringify(later.chart) !== saved,
    "a later voyage epoch draws a different leg",
  );
});

test("every chart trait can be rolled", () => {
  const seen = new Set<string>();
  for (let epoch = 0; epoch < 60; epoch++) {
    const s = charted(1, epoch);
    for (const trait of Object.values(s.chart!.traits)) seen.add(trait);
  }
  for (const trait of WANDERING_TRAITS)
    assert(seen.has(trait), `the ${trait} trait is reachable on a chart`);
});

test("three ports always carry their own trait, and no other port ever does", () => {
  assertEqual(CHART_TRAITS.length, 9, "six that wander and three that stand");
  const charts = new Map<string, number>();
  for (const renown of [1, 20])
    for (const round of [1, 7, 13])
      for (let epoch = 0; epoch < 80; epoch++) {
        const s = createInitialGameState(0, renown, epoch, "monsoon", {
          mode: "horizon",
          solo: true,
        });
        s.currentRound = round;
        startCharting(s, [], ctx);
        const { traits, columns } = s.chart!;
        for (const card of columns.flat()) {
          const own = STANDING_TRAITS[card.port];
          if (own) {
            assertEqual(traits[card.port], own, `${card.port} keeps its trait`);
            charts.set(card.port, (charts.get(card.port) ?? 0) + 1);
            if (own === "mirage")
              assert(
                card.tiding !== undefined,
                `a Tiding waits under the Mirage, leg ${s.chart!.leg}`,
              );
          } else if (traits[card.port])
            assert(
              WANDERING_TRAITS.includes(traits[card.port]),
              `${card.port} carries a trait that belongs elsewhere`,
            );
        }
      }
  for (const port of Object.keys(STANDING_TRAITS))
    assert((charts.get(port) ?? 0) > 20, `${port} is charted often enough`);
});

test("Divine Wind: no raid reaches the bay, whatever else would send one", () => {
  const s = atTrait("divine_wind", "monsoon");
  s.burdens = ["ill_repute", "under_watch"];
  s.money = 100;
  assertEqual(raidChance(s), 0, "the screen promises it");
  s.seedBase = seedBaseForRoll(s, "raid", (r) => r < 0.001);
  s.phase = 3;
  resolvePirateAttack(s, []);
  assertEqual(s.money, 100, "and the lowest roll keeps it");
});

test("Dry Island: orders pay 10% more and maintenance costs 5 Gold more", () => {
  const plain = horizonState("monsoon");
  const s = atTrait("dry_island", "monsoon");
  assertEqual(maintenanceDue(s) - maintenanceDue(plain), 5, "the water bill");
  const card = order({ resources: [{ type: "Hemp", required: 2 }] });
  assertEqual(
    quoteOrder(s, card).net - quoteOrder(plain, card).net,
    10,
    "a tenth of 100 Gold",
  );
});

// A captain in port under one trait.
function atTrait(trait: ChartTrait, difficulty: Difficulty): GameState {
  const s = horizonState(difficulty);
  startCharting(s, [], ctx);
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = trait;
  choosePortOfCall(s, port, []);
  return s;
}

test("a new leg charts fresh waters and opens on its whole first column", () => {
  const s = charted(5);
  const chart = s.chart!;
  assertEqual(chart.leg, 2, "round five opens the second leg");
  assertArrayEqual(chart.rounds, [5, 6, 7, 8], "columns line up with the leg");
  assertArrayEqual(
    chartOptions(s).map((c) => c.port),
    chart.columns[0].map((c) => c.port),
    "the new leg opens on its whole first column",
  );
  assert(
    chart.columns[0].some((c) =>
      (PORTS_TIER1 as readonly string[]).includes(c.port),
    ),
    "the second leg opens on a column that shows its new waters",
  );
});

test("a port card names the open goods its market leans toward", () => {
  const leg1 = charted(1);
  assertArrayEqual(
    portGoods(leg1, "Quanzhou Port"),
    ["Hemp", "Tea"],
    "the home coast before any charter",
  );
  const leg2 = charted(5);
  assertArrayEqual(
    portGoods(leg2, "Quanzhou Port"),
    ["Hemp", "Tea", "Porcelain Clay"],
    "a later leg's goods join a home port's list",
  );
  assertArrayEqual(
    portGoods(leg2, "Fuzhou Port"),
    ["Porcelain Clay"],
    "a new port is known for its own good",
  );
});

test("a later leg keeps every port already opened and features its new waters", () => {
  assertArrayEqual(
    [...chartPortsForLeg(2)],
    [...PORTS_TIER0, ...PORTS_TIER1],
    "the second leg adds the tier one ports to the home coast",
  );
  assertArrayEqual(
    [...chartNewPortsForLeg(2)],
    [...PORTS_TIER1],
    "and names only those as new",
  );
  for (let epoch = 0; epoch < 40; epoch++) {
    const first = charted(5, epoch).chart!.columns[0].map((c) => c.port);
    assert(
      first.some((p) => (PORTS_TIER1 as readonly string[]).includes(p)),
      `epoch ${epoch}: the leg's first round shows a port it just opened`,
    );
  }
});

// Charts every leg of every tier, a few epochs each, for the rules below.
function everyLegChart(): {
  label: string;
  s: GameState;
  leg: number;
  epoch: number;
}[] {
  const out: { label: string; s: GameState; leg: number; epoch: number }[] = [];
  for (const difficulty of [
    "fair_winds",
    "open_waters",
    "monsoon",
  ] as Difficulty[]) {
    const legs = HORIZON_LEGS[difficulty].legs;
    legs.forEach((_, i) => {
      const first = legs.slice(0, i).reduce((t, n) => t + n, 0) + 1;
      for (let epoch = 0; epoch < 25; epoch++) {
        const s = createInitialGameState(0, 1, epoch, difficulty, {
          mode: "horizon",
          solo: true,
        });
        s.currentRound = first;
        startCharting(s, [], ctx);
        out.push({
          label: `${difficulty} leg ${i + 1} epoch ${epoch}`,
          s,
          leg: i + 1,
          epoch,
        });
      }
    });
  }
  return out;
}

test("a port is not offered two rounds running unless the pool is too thin", () => {
  for (const { label, s, leg, epoch } of everyLegChart()) {
    const cols = s.chart!.columns.map((col) => col.map((c) => c.port));
    const assessor = cols[cols.length - 1][0];
    for (let i = 1; i < cols.length - 1; i++) {
      const beforeAssessor = i === cols.length - 2;
      const repeats = cols[i].filter((p) => cols[i - 1].includes(p));
      if (repeats.length === 0) continue;
      const open = chartPortsForLeg(leg).filter(
        (p) => !cols[i - 1].includes(p) && !(beforeAssessor && p === assessor),
      );
      assert(
        open.length < 2,
        `${label}: column ${i} repeats ${repeats} with ${open.length} fresh ports open`,
      );
    }
    if (leg > 1) {
      for (let i = 1; i < cols.length; i++)
        assert(
          !cols[i].some((p) => cols[i - 1].includes(p)),
          `${label}: a pool this wide never repeats a port between rounds`,
        );
      assert(
        !cols[0].includes(assessorPortForLeg(ctx.seedBase, epoch, leg - 1)),
        `${label}: the leg does not open on the port the last leg ended at`,
      );
    }
  }
});

test("the assessor's port closes the leg and is never the stop before it", () => {
  for (const { label, s, leg, epoch } of everyLegChart()) {
    const cols = s.chart!.columns.map((col) => col.map((c) => c.port));
    const assessor = cols[cols.length - 1];
    assertArrayEqual(
      assessor,
      [assessorPortForLeg(ctx.seedBase, epoch, leg)],
      `${label}: the last column is the leg's assessor port alone`,
    );
    if (cols.length > 1)
      assert(
        !cols[cols.length - 2].includes(assessor[0]),
        `${label}: the round before the Assessment sails somewhere else`,
      );
  }
});

test("every chart card leads into the next column and every stop is reachable", () => {
  for (const { label, s } of everyLegChart()) {
    const cols = s.chart!.columns;
    for (let i = 0; i < cols.length - 1; i++) {
      const next = cols[i + 1].map((c) => c.port);
      for (const card of cols[i]) {
        assert(card.leads.length > 0, `${label}: ${card.port} leads somewhere`);
        assert(
          card.leads.every((p) => next.includes(p)),
          `${label}: ${card.port} leads only into the next column`,
        );
      }
      for (const port of next)
        assert(
          cols[i].some((c) => c.leads.includes(port)),
          `${label}: ${port} can be reached`,
        );
    }
  }
});

test("the chart offers the first column, then only the chosen card's leads", () => {
  const s = charted();
  const chart = s.chart!;
  assertArrayEqual(
    chartOptions(s).map((c) => c.port),
    chart.columns[0].map((c) => c.port),
    "round one offers the whole first column",
  );
  const pick = chartOptions(s).find((c) => c.leads.length >= 2);
  assert(pick !== undefined, "the fixture has a card with two leads");
  choosePortOfCall(s, pick.port, []);
  assertEqual(s.portOfCall, pick.port, "the port of call is set");
  assertEqual(s.route.length, 1, "the route records the choice");
  assertEqual(s.route[0].round, 1, "against this round");
  assertEqual(s.route[0].port, pick.port, "and the chosen port");

  s.currentRound = chart.rounds[1];
  assertArrayEqual(
    chartOptions(s).map((c) => c.port),
    pick.leads,
    "only the last card's leads are on offer",
  );
  const offered = new Set(pick.leads);
  const offLead = chart.columns
    .flat()
    .map((c) => c.port)
    .find((p) => p !== pick.port && !offered.has(p));
  assert(offLead !== undefined, "the fixture has a port off the last lead");
  choosePortOfCall(s, offLead, []);
  assertEqual(
    s.portOfCall,
    pick.port,
    "a port the last card does not lead to is refused",
  );
  const other = chartOptions(s).find((c) => c.port !== pick.port);
  assert(other !== undefined, "the fixture offers another lead");
  choosePortOfCall(s, other.port, []);
  assertEqual(s.portOfCall, other.port, "a different lead can be chosen");
  assertEqual(s.route.length, 2, "one route step per round sailed");
  assertEqual(s.route[1].port, other.port, "and the round's step is replaced");
  assertEqual(
    chartPreview(s).length,
    chart.columns.length - 2,
    "the preview lists the columns still to come",
  );
});

test("the chosen port's trait is in force only on a Horizon Voyage", () => {
  const s = charted();
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "pirate_waters";
  choosePortOfCall(s, port, []);
  assertEqual(activeChartTrait(s), "pirate_waters", "the port's trait is read");
  const clean = charted();
  choosePortOfCall(clean, chartOptions(clean)[0].port, []);
  assertEqual(
    activeChartTrait(clean),
    clean.chart!.traits[clean.portOfCall!] ?? null,
    "a traitless port reads null",
  );
  const classic = createInitialGameState();
  classic.chart = s.chart;
  classic.portOfCall = port;
  assertEqual(activeChartTrait(classic), null, "a classic voyage holds none");
});

test("the port of call sets the market, and Market Day adds two cargo lots", () => {
  const plain = horizonState();
  startPhase1(plain, ctx, []);
  const market = charted();
  const port = chartOptions(market)[0].port;
  market.chart!.traits[port] = "market_day";
  choosePortOfCall(market, port, []);
  startPhase1(market, ctx, []);
  assertEqual(
    market.resourceCards.length,
    plain.resourceCards.length + MARKET_DAY_EXTRA_LOTS,
    "two extra cargo lots crowd the quay",
  );
  assert(
    market.resourceCards.every((c) => c.port === port),
    "every card is held at the port of call",
  );
});

test("Shipyard: upgrades cost a quarter less and the draft offers four choices", () => {
  const plain = horizonState();
  const base = shipUpgradePrice(plain);
  assert(base > 0, "there is an upgrade to price");
  const s = charted();
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "shipyard";
  choosePortOfCall(s, port, []);
  assertEqual(
    shipUpgradePrice(s),
    Math.round(base * 0.75),
    "a quarter off the quoted price",
  );
  s.money = shipUpgradePrice(s);
  s.phase = 4;
  upgradeShip(s, []);
  assertEqual(s.shipLevel, 1, "the upgrade landed");
  assertEqual(s.money, 0, "the charge is the quote");
  assertEqual(moduleDraftSize(s), 4, "four modules on the draft");
});

test("Guild Hall: a hire at the guild port arrives skilled", () => {
  const s = charted();
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "guild_hall";
  choosePortOfCall(s, port, []);
  s.money = 1000;
  s.phase = "worker_mgmt";
  hireWorker(s, "weaver", []);
  assertEqual(s.workers.weaver[0].isSkilled, true, "skilled at the guild");
  const plain = horizonState();
  plain.money = 1000;
  plain.phase = "worker_mgmt";
  hireWorker(plain, "weaver", []);
  assertEqual(plain.workers.weaver[0].isSkilled, false, "unskilled elsewhere");
});

test("Customs House: rumors are free and income tax is five points higher", () => {
  const s = charted();
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "customs_house";
  choosePortOfCall(s, port, []);
  assertEqual(rumorUnitCost(s), 0, "a rumor costs nothing here");
  s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
  s.money = 10;
  assertEqual(rumorQuote(s).cost, 0, "the rumor button quotes nothing");
  s.phase = 1;
  purchaseIntel(s, []);
  assertEqual(s.money, 10, "nothing was charged");
  assertEqual(s.revealedIntel.length, 1, "the rumor still arrived");
  const plain = horizonState();
  assertEqual(
    Math.round(incomeTaxRate(s) * 100),
    15,
    "fifteen percent at the Customs House",
  );
  assertEqual(
    Math.round(incomeTaxRate(plain) * 100),
    10,
    "ten percent elsewhere",
  );
  assertEqual(calcIncomeTax(s, 100), 15, "the charge reads the trait");
  assertEqual(calcIncomeTax(plain, 100), 10, "the same profit elsewhere");
});

test("Pirate Waters: the raid roll rises ten points and orders pay twenty percent more", () => {
  const s = charted();
  const calm = raidChance(s);
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "pirate_waters";
  choosePortOfCall(s, port, []);
  const rough = raidChance(s);
  assert(
    Math.abs(rough - Math.min(1, calm + 0.1)) < 1e-9,
    "ten points onto the raid roll",
  );
  s.inventory["Hemp"] = 3;
  s.customerCards = [
    order({ id: 4, resources: [{ type: "Hemp", required: 1 }], reward: 100 }),
  ];
  const q = quoteOrder(s, s.customerCards[0]);
  const bonus = q.bonuses.find((b) => b.name === "Pirate Waters");
  assert(!!bonus && bonus.amount === 20, "the quote pays the twenty percent");
  assertEqual(q.payout, 120, "one hundred becomes one hundred twenty");
  const before = s.money;
  s.phase = 2;
  completeOrder(s, 4, []);
  assertEqual(s.money - before, q.net, "settlement matches the quote");
});

test("the Temple sells a curio from two and lifts a Burden at the leg's price", () => {
  const s = charted();
  s.curioDeck = CURIOS.map((c) => c.id).slice(0, 5);
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "temple";
  choosePortOfCall(s, port, []);
  assertEqual(s.templeCurioChoices.length, 2, "two jade pieces on the tray");
  assertEqual(templeCurioCost(s), TEMPLE_CURIO_COST[0], "leg one price");
  const id = s.templeCurioChoices[0];
  s.money = templeCurioCost(s);
  takeTempleCurio(s, id, []);
  assert(s.curios.includes(id), "the curio is kept");
  assertEqual(s.money, 0, "the curio was charged at the quoted price");
  assertEqual(
    s.roundCosts,
    TEMPLE_CURIO_COST[0],
    "and logged to the round's costs",
  );
  assert(!s.curioDeck.includes(id), "the deck no longer holds it");

  const rite = charted();
  rite.burdens = ["under_watch"];
  const ritePort = chartOptions(rite)[0].port;
  rite.chart!.traits[ritePort] = "temple";
  choosePortOfCall(rite, ritePort, []);
  rite.money = templeShedCost(rite);
  shedBurdenAtTemple(rite, "under_watch", []);
  assertEqual(rite.burdens.length, 0, "the Burden is lifted");
  assertEqual(rite.money, 0, "the rite was charged at the quoted price");

  rite.chart = { ...rite.chart!, leg: 2 };
  assertEqual(templeShedCost(rite), TEMPLE_SHED_COST[1], "leg two asks more");
  assertEqual(templeCurioCost(rite), TEMPLE_CURIO_COST[1], "for a curio too");
});

test("using a Temple action locks the port of call for the round while keeping other Temple services open", () => {
  const s = charted();
  s.curioDeck = CURIOS.map((c) => c.id).slice(0, 5);
  s.burdens = ["under_watch"];
  const options = chartOptions(s);
  assert(options.length >= 2, "setup: at least two ports offered");
  const templePort = options[0].port;
  const otherPort = options[1].port;
  s.chart!.traits[templePort] = "temple";
  s.chart!.traits[otherPort] = "market_day";
  s.money = templeCurioCost(s) + templeShedCost(s);

  choosePortOfCall(s, templePort, []);
  assertEqual(
    courseLockedThisRound(s),
    false,
    "merely browsing a Temple still allows switching ports",
  );
  choosePortOfCall(s, otherPort, []);
  assertEqual(s.portOfCall, otherPort, "can switch before committing");
  choosePortOfCall(s, templePort, []);
  const firstCurio = s.templeCurioChoices[0];
  takeTempleCurio(s, firstCurio, []);
  assertEqual(
    courseLockedThisRound(s),
    true,
    "buying a curio locks the port of call for the round",
  );

  // Switching away to reopen the Temple tray or claim another port is refused.
  choosePortOfCall(s, otherPort, []);
  assertEqual(s.portOfCall, templePort, "cannot switch ports after curio buy");
  assertEqual(s.templeCurioChoices.length, 0, "the curio tray stays closed");

  // Staying at the same Temple still allows shedding a Burden.
  shedBurdenAtTemple(s, "under_watch", []);
  assertEqual(s.burdens.length, 0, "Temple rite still works at the same stop");

  // Reloading keeps the lock for the round; advancing rounds clears it.
  const reloaded = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(reloaded, { mode: "horizon", solo: true });
  assertEqual(courseLockedThisRound(reloaded), true, "lock survives reload");
  reloaded.currentRound += 1;
  assertEqual(
    courseLockedThisRound(reloaded),
    false,
    "a later round clears the prior round's Temple lock",
  );

  // Shedding a Burden first also locks the port of call for that round.
  const rite = charted();
  rite.burdens = ["ill_repute"];
  const rOpts = chartOptions(rite);
  rite.chart!.traits[rOpts[0].port] = "temple";
  rite.money = templeShedCost(rite);
  choosePortOfCall(rite, rOpts[0].port, []);
  shedBurdenAtTemple(rite, "ill_repute", []);
  choosePortOfCall(rite, rOpts[1].port, []);
  assertEqual(rite.portOfCall, rOpts[0].port, "rite locks the port too");
});

test("a Temple allows one rite and one purchase per visit, in either order, even after reloading", () => {
  for (const origin of ["free_trader", "pilgrim", "exiled_minister"] as const) {
    for (const buyFirst of [false, true]) {
      const s = charted();
      s.origin = origin;
      s.renownLevel = 20;
      s.burdens = ["under_watch", "ill_repute", "owed_favor"];
      s.money = 200;
      s.curioDeck = CURIOS.slice(0, 4).map((c) => c.id);
      const card = chartOptions(s)[0];
      delete card.tiding;
      s.chart!.traits[card.port] = "temple";
      choosePortOfCall(s, card.port, []);
      const id = s.templeCurioChoices[0];
      if (buyFirst) takeTempleCurio(s, id, []);
      shedBurdenAtTemple(s, "ill_repute", []);
      const saved = JSON.parse(JSON.stringify(s)) as GameState;
      normalizeHorizonFields(saved, { mode: "horizon", solo: true });
      if (!buyFirst) takeTempleCurio(saved, id, []);
      assert(saved.curios.includes(id), "the purchase and rite coexist");
      assertEqual(
        saved.money,
        origin === "pilgrim" ? 160 : 135,
        "price for both",
      );
      const before = JSON.stringify(saved);
      shedBurdenAtTemple(saved, "owed_favor", []);
      takeTempleCurio(saved, id, []);
      assertEqual(
        JSON.stringify(saved),
        before,
        `${origin}: no second rite or purchase`,
      );
      saved.currentRound++;
      startCharting(saved, [], ctx);
      const next = chartOptions(saved)[0];
      delete next.tiding;
      saved.chart!.traits[next.port] = "temple";
      choosePortOfCall(saved, next.port, []);
      shedBurdenAtTemple(saved, "owed_favor", []);
      assertArrayEqual(
        saved.burdens,
        ["under_watch"],
        "a new visit allows another rite",
      );
    }
  }
});

test("a late Blockade permits one new course without repeating a Tiding or a Temple service", () => {
  for (const commitment of ["tiding", "curio", "rite", "all"]) {
    const g = charted();
    g.solo = false;
    g.money = 300;
    g.curioDeck = CURIOS.slice(0, 5).map((c) => c.id);
    g.burdens = ["under_watch", "ill_repute"];
    const [before, after, other] = chartOptions(g);
    assert(!!other, "three cards on this seeded chart");
    const story = commitment === "tiding" || commitment === "all";
    const buy = commitment === "curio" || commitment === "all";
    const rite = commitment === "rite" || commitment === "all";
    g.chart!.traits[before.port] = "temple";
    g.chart!.traits[after.port] = "temple";
    if (story) before.tiding = "censor_offer";
    after.tiding = "temple_skiff";
    choosePortOfCall(g, before.port, []);
    if (story)
      assert(
        resolveTiding(g, ctx, "accept", []),
        "accepted the censor's offer",
      );
    if (buy) takeTempleCurio(g, g.templeCurioChoices[0], []);
    if (rite) shedBurdenAtTemple(g, "ill_repute", []);
    assert(courseLockedThisRound(g), "the original choice is binding");
    const effects = {
      round: g.currentRound,
      raids: true,
      closedPort: before.port,
      escortCover: false,
      escortNear: false,
    };
    applyFleetRedSailsEffects(g, effects);
    assert(
      !courseLockedThisRound(g),
      "the Blockade clears the course lock along with the port",
    );
    const saved = JSON.parse(JSON.stringify(g)) as GameState;
    normalizeHorizonFields(saved, { mode: "horizon" });
    ensureChart(saved, ctx);
    assertEqual(
      saved.portOfCall,
      null,
      "the closed port stays closed on reload",
    );
    assert(!courseLockedThisRound(saved), "a replacement course is possible");
    choosePortOfCall(saved, before.port, []);
    assertEqual(saved.portOfCall, null, "cannot choose a closed port");
    choosePortOfCall(saved, after.port, []);
    assertEqual(saved.portOfCall, after.port, "can choose an open port");
    applyFleetRedSailsEffects(saved, effects);
    choosePortOfCall(saved, other.port, []);
    assertEqual(
      saved.portOfCall,
      after.port,
      "the replacement course is binding",
    );
    assertEqual(saved.route.length, 1, "one sailed course only");
    assertEqual(
      resolveTiding(saved, ctx, "pass_by", []),
      !story,
      "one answer only",
    );
    assertEqual(saved.tidingHistory.length, 1, "one story only");
    assertEqual(
      saved.templeCurioChoices.length,
      buy ? 0 : 2,
      "only an unused tray can open",
    );
    if (!buy) takeTempleCurio(saved, saved.templeCurioChoices[0], []);
    shedBurdenAtTemple(saved, "under_watch", []);
    assertEqual(
      saved.money,
      300 - 40 - 25 + (story ? 25 : 0),
      "each effect happens once",
    );
    setSail(saved, []);
    assertEqual(saved.phase, 5, "the Fleet can advance");
  }
});

test("out-of-round Blockades cannot clear a course or replace the current Red Sails", () => {
  const g = charted(2);
  g.solo = false;
  const port = chartOptions(g)[0].port;
  choosePortOfCall(g, port, []);
  const effects = {
    round: 2,
    raids: false,
    closedPort: null,
    escortCover: false,
    escortNear: false,
  };
  applyFleetRedSailsEffects(g, effects);
  const current = JSON.stringify(g);
  for (const round of [1, 3]) {
    applyFleetRedSailsEffects(g, { ...effects, round, closedPort: port });
    assert(
      JSON.stringify(g) === current,
      `round ${round} cannot disrupt this round`,
    );
  }
});

test("a Star Reader's map previews all future chart columns, including the assessor", () => {
  const g = charted();
  g.origin = "star_reader";
  const chart = g.chart!;
  for (let i = 0; i < chart.columns.length; i++) {
    for (const card of chart.columns[i]) {
      const ports = (chart.columns[i + 1] ?? []).map((c) => c.port);
      assertArrayEqual(
        chartLeads(g, card, chart.rounds[i]),
        ports,
        `routes from ${card.port} in round ${i + 1}`,
      );
    }
  }
});

test("the leg's last round is the lone Assessment port", () => {
  const s = charted();
  const chart = s.chart!;
  assertEqual(isAssessmentChartRound(s), false, "round one is not that round");
  s.currentRound = chart.rounds[chart.rounds.length - 1];
  assertEqual(isAssessmentChartRound(s), true, "the last round is");
  assertEqual(chartOptions(s).length, 1, "one port, the Assessor's");
});

test("a Horizon voyage opens on the chart, and Set Sail falls back to the first port", () => {
  const s = horizonState();
  beginVoyage(s, ctx, []);
  assertEqual(s.phase, "chart", "the chart is the first screen");
  const first = chartOptions(s)[0].port;
  setSail(s, []);
  assertEqual(s.portOfCall, first, "the first offered port stands in");
  assertEqual(s.phase, 5, "the boon draft follows");
  const classic = createInitialGameState();
  beginVoyage(classic, ctx, []);
  assertEqual(classic.phase, 5, "a classic voyage still opens on the boons");
});

test("a damaged save keeps a sound chart and drops a broken one", () => {
  const s = charted();
  choosePortOfCall(s, chartOptions(s)[0].port, []);
  const sound = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(sound, { mode: "horizon", solo: true });
  assert(!!sound.chart, "the chart survives");
  assertEqual(sound.portOfCall, s.portOfCall, "the port of call survives");
  assertEqual(sound.route.length, 1, "the route survives");
  const broken = JSON.parse(JSON.stringify(s)) as GameState;
  (broken.chart as unknown as { columns: unknown }).columns = "nope";
  normalizeHorizonFields(broken, { mode: "horizon", solo: true });
  assertEqual(broken.chart, null, "a broken chart is dropped for a redraw");
  const classic = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(classic, { mode: "classic", solo: false });
  assertEqual(classic.chart, null, "a classic save holds no chart");
  assertEqual(classic.portOfCall, null, "and no port of call");
});

test("a damaged chart restores the shared seed and the course already committed", () => {
  const shared = { seedBase: "personal", chartSeedBase: "whole-room" };
  const s = horizonState("monsoon");
  startCharting(s, [], shared);
  const chart = JSON.stringify(s.chart);
  const card = chartOptions(s).find((c) => c.tiding);
  assert(!!card, "the seeded chart has a marked stop");
  choosePortOfCall(s, card.port, []);
  assert(
    resolveTiding(s, shared, pendingTiding(s)!.choices[0].id, []),
    "answer committed",
  );
  const saved = JSON.parse(JSON.stringify(s)) as GameState;
  saved.chart!.rounds = [];
  saved.portOfCall = null;
  normalizeHorizonFields(saved, { mode: "horizon" });
  ensureChart(saved, shared);
  assertEqual(
    JSON.stringify(saved.chart),
    chart,
    "recovered the original shared chart",
  );
  assertEqual(
    saved.portOfCall,
    card.port,
    "recovered the course from the route",
  );
  assertEqual(
    JSON.stringify(saved.tidingHistory),
    JSON.stringify(s.tidingHistory),
    "preserved the resolved story",
  );
  assertEqual(saved.money, s.money, "no second payout");
  setSail(saved, []);
  assertEqual(saved.phase, 5, "the captain can continue");
});

test("a Scout's chart survives a Fleet switch-off and a redraw keeps the same Tiding", () => {
  const shared = { seedBase: "a13:0", chartSeedBase: "a13:0:shared" };
  const game = createInitialGameState(0, 10, 0, "open_waters", {
    mode: "horizon",
    seedBase: shared.seedBase,
  });
  beginVoyage(game, shared, []);
  const initial = JSON.stringify(game.chart);
  const effects = {
    round: 1,
    role: "scout" as const,
    extraCargoLots: 0,
    freeReroll: false,
    escortScale: 1,
    shoalsRound: 1,
  };
  applyFleetRoleEffects(game, effects);
  const chart = JSON.stringify(game.chart);
  assert(initial !== chart, "the Scout replaced a port");
  const reload = (value: GameState, fleetActive: boolean, solo = false) => {
    const saved = JSON.parse(JSON.stringify(value)) as GameState;
    normalizeHorizonFields(saved, { mode: "horizon", solo, fleetActive });
    ensureChart(saved, shared);
    return saved;
  };
  const disabled = reload(game, false);
  assert(!disabled.fleetRole, "the switch-off removes active Fleet benefits");
  const enabled = reload(disabled, true);
  applyFleetRoleEffects(enabled, effects);
  assertEqual(
    JSON.stringify(enabled.chart),
    chart,
    "the same order cannot change the port twice",
  );

  choosePortOfCall(game, "Dengzhou Port", []);
  assertEqual(
    pendingTiding(game)?.id,
    "temple_skiff",
    "the replacement carries its story",
  );
  game.renownLevel = 21;
  game.chart = null;
  const recovered = reload(game, true);
  assertEqual(
    JSON.stringify(recovered.chart),
    chart,
    "redraw restores the Scout's route",
  );
  setSail(recovered, []);
  assertEqual(
    recovered.phase,
    "chart",
    "a missing chart cannot bypass the Tiding",
  );
  assert(
    resolveTiding(recovered, shared, "give_alms", []),
    "the same choice can be made",
  );
  recovered.chart = null;
  const answered = reload(recovered, true);
  assert(
    !resolveTiding(answered, shared, "give_alms", []),
    "a committed answer stays spent",
  );
  assertEqual(answered.money, recovered.money, "the donation was charged once");
  setSail(answered, []);
  assertEqual(answered.phase, 5, "the voyage can proceed");
  game.renownLevel = 10;
  assertEqual(
    JSON.stringify(reload(game, false, true).chart),
    initial,
    "a solo chart has no Fleet change",
  );
});

suite("Tidings");

function chartedOn(difficulty: Difficulty, epoch = 0): GameState {
  const s = createInitialGameState(0, 1, epoch, difficulty, {
    mode: "horizon",
    solo: true,
  });
  s.currentRound = 1;
  startCharting(s, [], ctx);
  return s;
}

// Forces one story onto the first stop of a chart, so a resolution test
// never depends on which marker the seeded roll happened to place.
function forcedTiding(storyId: string, difficulty: Difficulty): GameState {
  const s = chartedOn(difficulty);
  const card = s.chart!.columns[0][0];
  card.tiding = storyId;
  choosePortOfCall(s, card.port, []);
  assertEqual(s.portOfCall, card.port, "the forced stop is the port of call");
  return s;
}

test("Tiding draws without a context reproduce the saved voyage's personal seed", () => {
  const results = new Set<number>();
  for (let i = 0; i < 32; i++) {
    const s = forcedTiding("drifted_junk", "fair_winds");
    s.seedBase = `voyage:${i}`;
    const saved = JSON.parse(JSON.stringify(s)) as GameState;
    resolveTiding(
      s,
      { seedBase: s.seedBase, chartSeedBase: "shared" },
      "board_her",
      [],
    );
    resolveTiding(saved, undefined, "board_her", []);
    assertEqual(
      JSON.stringify(saved.tidingHistory),
      JSON.stringify(s.tidingHistory),
      s.seedBase,
    );
    results.add(saved.tidingHistory[0].outcome);
  }
  assertEqual(results.size, 2, "both the haul and the trap occurred");
});

test("Tiding previews warn every captain about exhausted rewards, duplicate burdens and current wages", () => {
  const captain = horizonState("monsoon");
  captain.curios = CURIOS.map((c) => c.id).filter(
    (id) => id !== "twin_carp_casket",
  );
  captain.burdens = ["owed_favor"];
  const read = (story: string, choice: string, locale: "en" | "zh") =>
    describeTidingChoice(
      tidingById(story)!.choices.find((c) => c.id === choice)!,
      false,
      locale,
      tidingDraws(captain),
    );
  for (const [story, choice, en, zh] of [
    ["jade_broker", "buy", "none left to win", "已无可得"],
    ["censor_offer", "accept", "already carried", "已有此负担"],
    ["shipwrecked_weaver", "take_aboard", "this Settlement", "本回合结算"],
    ["blind_potter", "take_aboard", "this Settlement", "本回合结算"],
  ]) {
    assert(read(story, choice, "en").includes(en), `${story}: English stakes`);
    assert(read(story, choice, "zh").includes(zh), `${story}: Chinese stakes`);
  }
  for (const [story, wage] of [
    ["shipwrecked_weaver", 8],
    ["blind_potter", 14],
  ] as const) {
    const g = forcedTiding(story, "open_waters");
    assert(resolveTiding(g, ctx, "take_aboard", []), "skilled worker joined");
    payWages(g, []);
    assertEqual(g.workerWages, wage, `${story}: billed this Settlement`);
  }
});

test("Tiding stakes show the available loss before a Twin Carp Casket payment", () => {
  for (const money of [-5, 3, 5]) {
    const g = forcedTiding("squall_line", "fair_winds");
    g.money = money;
    g.curios = ["twin_carp_casket"];
    const shelter = pendingTiding(g)!.choices[0];
    const loss = Math.max(0, money);
    const en = describeTidingChoice(shelter, false, "en", tidingDraws(g));
    const zh = describeTidingChoice(shelter, false, "zh", tidingDraws(g));
    assert(
      en.includes(loss ? `lose ${loss} Gold` : "no Gold to lose"),
      "available Gold only",
    );
    assert(
      zh.includes(loss ? `失去 ${loss} 金币` : "无金币可失"),
      "available Gold in Chinese",
    );
    assert(
      en.includes("12 Gold") && zh.includes("12 金币"),
      "Casket income included",
    );
    assert(resolveTiding(g, ctx, "shelter", []), "the loss resolves");
    assertEqual(g.money, money - loss + 12, "loss precedes payment");
  }
  const g = forcedTiding("drifted_junk", "fair_winds");
  g.curios = ["twin_carp_casket"];
  const pass = pendingTiding(g)!.choices[1];
  const en = describeTidingChoice(pass, false, "en", tidingDraws(g));
  assert(
    en.includes("12 Gold") && !en.includes("no change"),
    "passing still pays",
  );
});

test("the sixteen priced answers require their full cost even with Casket income", () => {
  const priced = [
    ["shipwrecked_weaver", "pay_passage", 10],
    ["grounded_rival", "tow_her_off", 10],
    ["temple_skiff", "give_alms", 5],
    ["dragon_messenger", "settle", 10],
    ["blind_potter", "buy_wares", 20],
    ["customs_launch", "submit", 10],
    ["reaver_offer", "pay", 20],
    ["storm_courier", "help", 5],
    ["old_friend", "lend", 20],
    ["paper_kite_fleet", "buy_all", 12],
    ["spice_caravan", "escort", 15],
    ["jade_broker", "buy", 40],
    ["temple_procession", "give", 25],
    ["the_qilin", "carry", 25],
    ["last_heirloom", "buy_it", 60],
    ["last_heirloom", "pay_passage", 10],
  ] as const;
  for (const [id, choice, cost] of priced) {
    const g = forcedTiding(id, "monsoon");
    g.curios = ["twin_carp_casket"];
    g.money = cost - 1;
    const before = JSON.stringify(g);
    assert(!resolveTiding(g, ctx, choice, []), `${id}: one short`);
    assert(JSON.stringify(g) === before, `${id}: refused without changes`);
    g.money = cost;
    assert(resolveTiding(g, ctx, choice, []), `${id}: exact funds`);
    assertEqual(g.money, 12, `${id}: cost then Casket`);
    assertEqual(g.otherCosts, cost, `${id}: charged to the ledger`);
    assert(!resolveTiding(g, ctx, choice, []), `${id}: no replay`);
  }
  const all = TIDINGS.flatMap((s) => s.choices).filter(
    (c) => tidingChoiceCost(c) > 0,
  );
  assertEqual(all.length, priced.length, "all paid choices represented");
});

test("all fourteen uncertain Tiding choices follow their displayed odds on the live draw", () => {
  const firstOutcomePercent: Record<string, number> = {
    drifted_junk: 70,
    fishers_chest: 65,
    squall_line: 60,
    falling_star: 50,
    dragon_messenger: 75,
    customs_launch: 60,
    drowned_scholar: 60,
    tea_wager: 45,
    paper_kite_fleet: 55,
    pearl_wreck: 60,
    jade_broker: 55,
    the_leak: 50,
    rival_challenge: 55,
    the_qilin: 60,
  };
  const draws = 2048;
  let sampled = 0;
  for (const story of TIDINGS) {
    for (const c of story.choices) {
      if (c.outcomes.length < 2) continue;
      sampled++;
      const hits = c.outcomes.map(() => 0);
      const source = forcedTiding(story.id, "monsoon");
      for (let i = 0; i < draws; i++) {
        const g = structuredClone(source);
        assert(
          resolveTiding(g, { seedBase: `stakes:${i}` }, c.id, []),
          story.id,
        );
        hits[g.tidingHistory[0].outcome]++;
      }
      const first = firstOutcomePercent[story.id];
      const expected = [first, 100 - first];
      for (const locale of ["en", "zh"] as const) {
        const percentages = describeTidingChoice(c, true, locale).match(
          /\d+%/g,
        );
        assertEqual(
          percentages?.join(),
          expected.map((n) => `${n}%`).join(),
          story.id,
        );
      }
      for (const [idx, percent] of expected.entries()) {
        const p = percent / 100;
        // Six binomial standard deviations over a fixed seed set, wide
        // enough for normal sampling noise across all 28 branches.
        const sigma = Math.sqrt(draws * p * (1 - p));
        assert(
          hits[idx] > 0 && Math.abs(hits[idx] - draws * p) <= 6 * sigma,
          `${story.id}/${c.id}: outcome ${idx} seen ${hits[idx]}/${draws}, expected ${p}`,
        );
      }
    }
  }
  assertEqual(sampled, 14, "all uncertain answers sampled");
});

test("weighted draws own the lower boundary and exclude empty intervals", () => {
  const pool = [
    ["locked", 0],
    ["A", 1],
    ["hidden", 0],
    ["B", 1],
  ] as const;
  for (const [roll, expected] of [
    [0, "A"],
    [0.5 - 2 ** -32, "A"],
    [0.5, "B"],
    [1 - 2 ** -32, "B"],
  ] as const) {
    assertEqual(
      weightedPick(() => roll, pool),
      expected,
      `roll ${roll}`,
    );
  }
  for (const weights of [[], [0], [0, 0], [-1, 2], [NaN, 1], [Infinity]]) {
    throws(
      () =>
        weightedPick(
          () => 0,
          weights.map((w, i) => [i, w] as const),
        ),
      RangeError,
    );
  }
});

test("the Tiding table is complete, unique, and gated by leg and tier", () => {
  assertEqual(TIDINGS.length, 30, "thirty stories");
  const ids = new Set<string>();
  const perLeg = new Map<number, number>();
  for (const story of TIDINGS) {
    assert(!ids.has(story.id), `the id ${story.id} is unique`);
    ids.add(story.id);
    assert(story.legs.length >= 1, "every story names its leg");
    for (const leg of story.legs) {
      perLeg.set(leg, (perLeg.get(leg) ?? 0) + 1);
      assertEqual(
        story.tier,
        Math.max(0, leg - 1),
        `${story.id} names goods its leg has opened`,
      );
    }
    assert(story.title.length > 0, "every story has a title");
    assert(story.text.length > 0, "every story has text");
    assert(story.choices.length >= 2, "every story offers a real choice");
    const choiceIds = new Set<string>();
    for (const c of story.choices) {
      assert(!choiceIds.has(c.id), `${story.id}/${c.id} is unique`);
      choiceIds.add(c.id);
      assert(c.outcomes.length >= 1, "every choice has an outcome");
      for (const o of c.outcomes) {
        assert(o.weight > 0, "every outcome has a real weight");
        assert(o.text.length > 0, "every outcome has a line");
        for (const effect of o.effects) {
          if (effect.kind === "burden")
            assert(
              BURDENS.some((b) => b.id === effect.burden),
              `${effect.burden} is a real Burden`,
            );
          if (effect.kind === "skilled_worker")
            assert(
              WORKER_TYPES.some((w) => w.id === effect.worker),
              `${effect.worker} is a real artisan`,
            );
          if (effect.kind === "goods" || effect.kind === "lose_goods") {
            assert(effect.pool.length > 0, "a goods effect names a pool");
            for (const good of effect.pool)
              assert(
                (ITEMS as readonly string[]).includes(good),
                `${good} is a real good`,
              );
            assert(effect.qty > 0, "a goods effect moves real stock");
          }
          if (effect.kind === "gold" || effect.kind === "reputation")
            assert(
              Number.isFinite(effect.amount) && effect.amount !== 0,
              "a gold or reputation effect moves a real amount",
            );
        }
      }
      if (c.outcomes.length === 1) {
        const line = describeTidingChoice(c);
        for (const effect of c.outcomes[0].effects)
          assert(
            line.includes(describeTidingEffect(effect)),
            `${story.id}/${c.id} names its effect: ${describeTidingEffect(effect)}`,
          );
      }
    }
  }
  assertEqual(perLeg.get(1), 10, "ten stories on the home coast");
  assertEqual(perLeg.get(2), 10, "ten on the kiln coast");
  assertEqual(perLeg.get(3), 10, "ten on the far waters");

  assertEqual(oddsWord(70, 100), "likely", "better than even reads as likely");
  assertEqual(oddsWord(30, 100), "possibly", "a real chance reads as possibly");
  assertEqual(oddsWord(10, 100), "rarely", "a long shot reads as rarely");

  const legOne = tidingsFor(1, 0);
  assert(
    legOne.every((t) => t.tier === 0 && t.legs.includes(1)),
    "a first leg chart only draws first leg stories on opened goods",
  );
  assert(
    tidingsFor(2, 0).length === 0,
    "a voyage that never opens tier one never draws its stories",
  );
});

test("each authored Tiding resolves with localized text and applies the stated effects", () => {
  const difficulties: Difficulty[] = ["fair_winds", "open_waters", "monsoon"];
  let audited = 0;
  for (const story of TIDINGS) {
    for (const authored of story.choices) {
      const source = forcedTiding(story.id, difficulties[story.tier]);
      source.origin = authored.origin ?? "pilgrim";
      source.money = source.score = 100;
      for (const good of ITEMS) source.inventory[good] = 10;
      if (
        authored.outcomes.some((o) =>
          o.effects.some((e) => e.kind === "lift_one_burden"),
        )
      )
        source.burdens = ["under_watch"];
      for (const locale of ["en", "zh"] as const) {
        const text = [
          tidingTitle(story, locale),
          tidingText(story, locale),
          tidingChoiceLabel(story, authored, locale),
          describeTidingChoice(authored, true, locale, tidingDraws(source)),
        ].join(" ");
        assert(
          !(locale === "zh" ? /[a-z]/i : /\p{Script=Han}/u).test(text),
          text,
        );
      }
      const before = {
        ...source,
        workers: Object.fromEntries(
          WORKER_TYPES.map((w) => [w.id, source.workers[w.id].length]),
        ),
      };
      const seen = new Set<number>();
      for (let n = 0; n < 128 && seen.size < authored.outcomes.length; n++) {
        const s = structuredClone(source);
        const seed = { seedBase: `bilingual:${n}` };
        assert(resolveTiding(s, seed, authored.id, []), story.id);
        assertEqual(s.tidingHistory.length, 1, "one recorded outcome");
        const { outcome: index, result, resultZh } = s.tidingHistory[0];
        if (seen.has(index)) continue;
        seen.add(index);
        const outcome = authored.outcomes[index];
        const translated = tidingOutcomeZh(story.id, authored.id, index);
        assert(
          !!translated && !!resultZh?.startsWith(translated),
          `${story.id}: translation`,
        );
        assert(result.startsWith(outcome.text), result);
        assert(
          !/\p{Script=Han}/u.test(result) && !/[a-z]/i.test(resultZh!),
          story.id,
        );

        let gold = 0;
        let reputation = 0;
        let goodsUnits = 0;
        let lossUnits = 0;
        let skillUps = 0;
        let curioWins = 0;
        const goodsPools = new Set<string>();
        const expectedBurdens = [...before.burdens];
        for (const effect of outcome.effects) {
          if (effect.kind === "gold") gold += effect.amount;
          else if (effect.kind === "reputation") reputation += effect.amount;
          else if (effect.kind === "goods" || effect.kind === "lose_goods") {
            if (effect.kind === "goods") goodsUnits += effect.qty;
            else lossUnits += effect.qty;
            for (const good of effect.pool) goodsPools.add(good);
          } else if (effect.kind === "skilled_worker") skillUps += 1;
          else if (effect.kind === "curio") curioWins += 1;
          else if (effect.kind === "burden") {
            if (!expectedBurdens.includes(effect.burden))
              expectedBurdens.push(effect.burden);
          } else if (effect.kind === "lift_one_burden") {
            if (expectedBurdens.length > 0) expectedBurdens.shift();
          }
        }
        assertEqual(
          s.money - before.money,
          gold,
          `${story.id}/${authored.id} moves exactly the stated Gold`,
        );
        assertEqual(
          s.score - before.score,
          reputation,
          `${story.id}/${authored.id} moves exactly the stated Reputation`,
        );
        for (const good of ITEMS) {
          if (!goodsPools.has(good))
            assertEqual(
              s.inventory[good],
              before.inventory[good],
              `${story.id}/${authored.id} leaves untouched cargo alone`,
            );
        }
        let gained = 0;
        let lost = 0;
        for (const good of goodsPools) {
          const diff = (s.inventory[good] ?? 0) - (before.inventory[good] ?? 0);
          if (diff > 0) gained += diff;
          if (diff < 0) lost += -diff;
        }
        assertEqual(
          gained,
          goodsUnits,
          `${story.id}/${authored.id} lands exactly the stated cargo`,
        );
        assertEqual(
          lost,
          lossUnits,
          `${story.id}/${authored.id} loses exactly the stated cargo`,
        );
        const workerDelta = WORKER_TYPES.reduce(
          (sum, w) =>
            sum + (s.workers[w.id] ?? []).length - before.workers[w.id],
          0,
        );
        assertEqual(
          workerDelta,
          skillUps,
          `${story.id}/${authored.id} hires exactly the stated artisan`,
        );
        for (const w of WORKER_TYPES) {
          for (
            let i = before.workers[w.id];
            i < (s.workers[w.id] ?? []).length;
            i++
          )
            assert(
              s.workers[w.id][i].isSkilled,
              "a Tiding hires only skilled artisans",
            );
        }
        assertEqual(
          s.curios.length - before.curios.length,
          curioWins,
          `${story.id}/${authored.id} grants exactly the stated curios`,
        );
        for (const id of s.curios) {
          if (before.curios.includes(id)) continue;
          assert(
            !s.curioDeck.includes(id),
            "a Tiding's curio leaves the assessment offer deck",
          );
        }
        assertArrayEqual(
          s.burdens,
          expectedBurdens,
          `${story.id}/${authored.id} applies exactly the stated Burdens`,
        );
        audited += 1;
      }
      assertEqual(
        seen.size,
        authored.outcomes.length,
        `${story.id}: ${authored.id}`,
      );
    }
  }
  assertEqual(audited, 82, "all outcomes reached with real choices");
});

test("every captain has a free answer to every story", () => {
  // Set Sail waits for the answer, so a captain with an empty purse, or one
  // in debt, must always have one.
  for (const story of TIDINGS)
    for (const origin of [null, ...ORIGINS.map((o) => o.id)]) {
      const s = horizonState("monsoon");
      s.origin = origin;
      s.money = -50;
      const open = tidingChoicesFor(s, story).filter((c) =>
        canPay(s, tidingChoiceCost(c)),
      );
      assert(open.length > 0, `${story.id}: ${origin ?? "no origin"} is stuck`);
    }
});

test("an origin's own answer is shown to that captain alone, and refused from anyone else", () => {
  const owned = TIDINGS.flatMap((story) =>
    story.choices.flatMap((c) => (c.origin ? [{ story, choice: c }] : [])),
  );
  assertEqual(owned.length, 6, "six stories know a captain");
  assertEqual(new Set(owned.map((o) => o.choice.origin)).size, 6, "each once");
  const waters: Difficulty[] = ["fair_winds", "open_waters", "monsoon"];
  for (const { story, choice } of owned) {
    assert(
      tidingUnlockLevel(story.id) >= 10,
      `${story.id} waits for the higher Renown`,
    );
    for (const origin of [null, ...ORIGINS.map((o) => o.id)]) {
      const s = forcedTiding(story.id, waters[story.tier]);
      s.origin = origin;
      s.money = 500;
      const mine = origin === choice.origin;
      const shown = tidingChoicesFor(s, story);
      const where = `${story.id} for ${origin ?? "no origin"}`;
      assertEqual(shown.includes(choice), mine, `${where}: shown`);
      assertEqual(
        shown.length,
        story.choices.length - (mine ? 0 : 1),
        `${where}: nothing else changes`,
      );
      const before = JSON.stringify(s);
      const taken = resolveTiding(s, ctx, choice.id, []);
      assertEqual(taken, mine, `${where}: accepted`);
      if (!mine) assertEqual(JSON.stringify(s), before, `${where}: untouched`);
      else assertEqual(s.tidingHistory[0].choice, choice.id, `${where}: kept`);
    }
  }
});

test("chart stops carry seeded Tidings from their own leg and tier only", () => {
  let marked: { state: GameState; port: string; story: string } | undefined;
  for (let epoch = 0; epoch < 80 && !marked; epoch++) {
    const s = charted(1, epoch);
    for (const card of s.chart!.columns[0]) {
      if (card.tiding) {
        marked = { state: s, port: card.port, story: card.tiding };
        break;
      }
    }
  }
  assert(marked !== undefined, "some first leg chart carries a Tiding marker");
  const story = tidingById(marked.story);
  assert(story !== undefined, "the marker names a real story");
  assert(story.legs.includes(1), "a first leg chart draws first leg stories");
  assertEqual(story.tier, 0, "and only stories whose goods are open");

  // The same seed draws the same marker, and no story repeats in one chart.
  const again = charted(1, 0);
  assertEqual(
    JSON.stringify(again.chart),
    JSON.stringify(charted(1, 0).chart),
    "the marker rides the chart stream and never rerolls",
  );
  const seen = new Set<string>();
  for (const col of marked.state.chart!.columns) {
    for (const card of col) {
      if (!card.tiding) continue;
      assert(!seen.has(card.tiding), "a story appears at most once per chart");
      seen.add(card.tiding);
      assert(
        tidingsFor(1, 0).some((t) => t.id === card.tiding),
        "every marker is an eligible story",
      );
    }
  }
});

test("a Tiding is answered once, locks the port, and holds Set Sail until then", () => {
  const s = forcedTiding("drifted_junk", "fair_winds");
  const storyPort = s.portOfCall!;
  assert(pendingTiding(s) !== undefined, "the stop's story is pending");
  assertEqual(s.phase, "chart", "the chart is still open");
  setSail(s, []);
  assertEqual(
    s.phase,
    "chart",
    "Set Sail refuses while the story is unanswered",
  );

  const other = chartOptions(s).find((c) => c.port !== s.portOfCall);
  assert(other !== undefined, "a first leg column offers another port");
  choosePortOfCall(s, other!.port, []);
  assertEqual(
    s.portOfCall,
    other!.port,
    "the port can change before answering",
  );
  assert(!pendingTiding(s), "the story waits at its own stop and nowhere else");
  choosePortOfCall(s, storyPort, []);
  assertEqual(s.portOfCall, storyPort, "and it is still waiting there");

  const story = pendingTiding(s)!;
  const pick = story.choices[0];
  assert(resolveTiding(s, ctx, pick.id, []), "the first answer resolves");
  assert(!pendingTiding(s), "the story is no longer pending");
  assert(tidingDoneThisRound(s), "the round holds its record");
  assertEqual(s.tidingHistory[0].choice, pick.id, "the choice is recorded");
  assertEqual(s.tidingHistory[0].port, s.portOfCall, "at the chosen port");

  choosePortOfCall(s, other!.port, []);
  assertEqual(s.portOfCall, storyPort, "the course is locked once answered");
  assert(!resolveTiding(s, ctx, pick.id, []), "the story cannot resolve twice");
  assertEqual(s.tidingHistory.length, 1, "still one record");

  setSail(s, []);
  assertEqual(s.phase, 5, "Set Sail opens the Boon draft once answered");
});

// A raid can empty the purse and the round's income tax then push it below
// zero. A free answer must still be taken, or the voyage could never leave
// the chart: Set Sail waits on the story.
test("a captain in debt still takes a Tiding's free answer and sets sail", () => {
  const s = forcedTiding("shipwrecked_weaver", "monsoon");
  s.money = -4;
  const story = pendingTiding(s)!;
  const free = story.choices.find((c) => tidingChoiceCost(c) === 0)!;
  const priced = story.choices.find((c) => tidingChoiceCost(c) > 0)!;
  assert(
    !resolveTiding(s, ctx, priced.id, []),
    "a priced answer is still refused",
  );
  assert(resolveTiding(s, ctx, free.id, []), "the free answer resolves");
  setSail(s, []);
  assertEqual(s.phase, 5, "and the voyage sails on");
});

test("a price of nothing is covered by any purse, even one in debt", () => {
  const s = chartedOn("fair_winds");
  s.money = -4;
  assert(canPay(s, 0), "a free choice is never refused");
  assert(!canPay(s, 1), "a priced one still is");
  s.money = 10;
  assert(canPay(s, 10), "a purse covers its own size");
  assert(!canPay(s, 11), "and nothing above it");
});

test("a reload keeps the resolved story and drops a damaged record", () => {
  const s = forcedTiding("censor_offer", "fair_winds");
  const story = pendingTiding(s)!;
  resolveTiding(s, ctx, story.choices[0].id, []);
  const saved = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(saved, { mode: "horizon", solo: true });
  assertEqual(
    JSON.stringify(saved.tidingHistory),
    JSON.stringify(s.tidingHistory),
    "a reload keeps the resolved story exactly",
  );
  assert(!pendingTiding(saved), "and never offers it again");
  setSail(saved, []);
  assertEqual(saved.phase, 5, "the saved voyage can still set sail");

  const damaged = JSON.parse(JSON.stringify(s)) as GameState;
  (damaged.tidingHistory as unknown[]).push({ round: 0, port: "Nowhere" });
  normalizeHorizonFields(damaged, { mode: "horizon", solo: true });
  assertEqual(
    damaged.tidingHistory.length,
    1,
    "a malformed record is dropped, and the good one stays",
  );
});

test("a random outcome rolls from the tiding stream, identical across reloads", () => {
  const resolveBuy = () => {
    const s = forcedTiding("jade_broker", "monsoon");
    const story = pendingTiding(s)!;
    const buy = story.choices.find((c) => c.id === "buy")!;
    resolveTiding(s, { seedBase: "tiding:reload:test" }, buy.id, []);
    return s;
  };
  const a = resolveBuy();
  const b = resolveBuy();
  assertEqual(
    JSON.stringify(a.tidingHistory),
    JSON.stringify(b.tidingHistory),
    "the same seed lands the same outcome",
  );
  assertEqual(a.money, b.money, "and the same purse");
  assertEqual(a.curios.length, b.curios.length, "and the same curios");
});

test("Owed a Favor raises the next Assessment by twenty percent, then lifts", () => {
  const s = horizonState();
  s.burdens = ["owed_favor"];
  const a = assessment(1, { kind: "tribute", gold: 100 });
  s.assessments = [a];
  assertEqual(
    Math.round(demandScale(s) * 100),
    120,
    "the burden scales the demand by 1.2",
  );
  const d = scaledDemand(s, a);
  assertEqual(d.kind === "tribute" ? d.gold : -1, 120, "the assessor asks 120");
  s.money = 120;
  assertEqual(settleAssessment(s, []), "passed", "the demand can be met");
  assertEqual(s.money, 0, "the scaled Tribute is what is charged");
  assert(
    !s.burdens.includes("owed_favor"),
    "the favor is lifted when its Assessment ends",
  );
});

test("Ill Repute cuts every order by five percent, quoted and charged", () => {
  const plain = horizonState();
  plain.inventory["Hemp"] = 10;
  plain.customerCards = [
    order({ id: 0, resources: [{ type: "Hemp", required: 2 }], reward: 100 }),
  ];
  const clean = quoteOrder(plain, plain.customerCards[0]);

  const burdened = horizonState();
  burdened.inventory["Hemp"] = 10;
  burdened.customerCards = [
    order({ id: 0, resources: [{ type: "Hemp", required: 2 }], reward: 100 }),
  ];
  burdened.burdens = ["ill_repute"];
  const cut = quoteOrder(burdened, burdened.customerCards[0]);
  const rep = cut.bonuses.find((b) => b.name === "Ill Repute");
  assert(rep !== undefined, "the quote names the Burden");
  assertEqual(rep!.amount, -5, "five percent of the reward");
  assertEqual(
    clean.payout - cut.payout,
    5,
    "the payout is five Gold smaller than the same order without it",
  );
  const before = burdened.money;
  burdened.phase = 2;
  completeOrder(burdened, 0, []);
  assertEqual(
    burdened.money - before,
    cut.net,
    "settlement pays exactly the burdened quote",
  );
});

test("a Temple rite lifts Ill Repute like any other Burden", () => {
  const s = charted();
  s.burdens = ["ill_repute"];
  const port = chartOptions(s)[0].port;
  s.chart!.traits[port] = "temple";
  choosePortOfCall(s, port, []);
  s.money = templeShedCost(s);
  shedBurdenAtTemple(s, "ill_repute", []);
  assertEqual(s.burdens.length, 0, "the Burden is lifted");
  assertEqual(s.money, 0, "at the quoted rite price");
});

test("a classic voyage never rolls a Tiding", () => {
  const s = createInitialGameState();
  assertEqual(s.tidingHistory.length, 0, "a classic voyage starts with none");
  assertEqual(ensureChart(s), null, "and never charts");
  assert(!pendingTiding(s), "so nothing is ever pending");
});

test("every CURIOS id has a dedicated audit test above", () => {
  const audited = [
    "weavers_thimble",
    "silkworm_basket",
    "dragon_kiln_ember",
    "glaziers_seal",
    "tide_table",
    "lacquered_hull",
    "celadon_lantern",
    "teahouse_token",
    "monsoon_pennant",
    "spice_scale",
    "rice_wine_cask",
    "foremans_whistle",
    "lacquer_ledger",
    "quanzhou_abacus",
    "jade_cicada",
    "imperial_writ",
    "hundred_patch_robe",
    "empty_gourd",
    "twin_carp_casket",
    "cricket_cage",
    "incense_clock",
    "chicken_cup",
    "lubans_rule",
  ];
  const actual = CURIOS.map((c) => c.id);
  const missing = actual.filter((id) => !audited.includes(id));
  const stale = audited.filter((id) => !actual.includes(id));
  assert(missing.length === 0, `Curios with no audit: ${missing.join(", ")}`);
  assert(
    stale.length === 0,
    `Audited ids no longer in CURIOS: ${stale.join(", ")}`,
  );
});

test("every EDICTS id has a dedicated audit test above", () => {
  const audited: EdictId[] = [
    "salt_commissioner",
    "customs_censor",
    "grain_inspector",
    "admiralty_envoy",
    "silk_censor",
    "ministry_of_rites",
  ];
  const actual = EDICTS.map((e) => e.id);
  const missing = actual.filter((id) => !audited.includes(id));
  const stale = audited.filter((id) => !actual.includes(id));
  assert(missing.length === 0, `Edicts with no audit: ${missing.join(", ")}`);
  assert(
    stale.length === 0,
    `Audited ids no longer in EDICTS: ${stale.join(", ")}`,
  );
});

// Trade Lines
suite("Trade Lines");

function pieceModule(id: string) {
  const m = MODULES.find((x) => x.id === id);
  assert(m !== undefined, `missing module ${id}`);
  return m!;
}

function pieceBoon(id: string) {
  const b = BOONS.find((x) => x.id === id);
  assert(b !== undefined, `missing boon ${id}`);
  return b!;
}

function lineCard(
  resources: ResourceCard["resources"],
  totalCost: number,
): ResourceCard {
  return {
    id: 1,
    port: "Quanzhou Port",
    resources,
    totalCost,
    isProductCard: false,
  };
}

function settled(
  s: GameState,
  o: OrderCard,
): { delta: number; quote: ReturnType<typeof quoteOrder>; logs: LogLine[] } {
  s.customerCards = [o];
  s.orderCount = 0;
  s.completedOrders = [];
  const before = s.money;
  const quote = quoteOrder(s, o);
  const logs: LogLine[] = [];
  s.phase = 2;
  completeOrder(s, o.id, logs);
  return { delta: s.money - before, quote, logs };
}

test("the seven Trade Lines are complete and every boon, module, and curio names one", () => {
  const expected: TradeLineId[] = [
    "loom",
    "kiln",
    "freight",
    "broker",
    "southern_seas",
    "crew",
    "ledger",
  ];
  assertArrayEqual(
    TRADE_LINES.map((l) => l.id),
    expected,
    "the seven lines are declared once, in order",
  );
  for (const l of TRADE_LINES) {
    assert(l.name.length > 0, `${l.id} has a name`);
    assert(l.icon.length > 0, `${l.id} has an icon`);
    assert(l.light.length > 0, `${l.id} names its two piece bonus`);
    assert(l.capstone.length > 0, `${l.id} names its capstone`);
    assert(tradeLineById(l.id).name === l.name, `${l.id} looks up by id`);
    const pieces =
      BOONS.filter((b) => b.line === l.id).length +
      MODULES.filter((m) => m.line === l.id).length +
      CURIOS.filter((c) => c.line === l.id).length;
    assert(pieces >= 2, `${l.id} has at least two pieces to light it`);
  }
  const ids = new Set<string>(TRADE_LINES.map((l) => l.id));
  for (const b of BOONS)
    assert(!b.line || ids.has(b.line), `boon ${b.id} names a real line`);
  for (const m of MODULES)
    assert(!m.line || ids.has(m.line), `module ${m.id} names a real line`);
  for (const c of CURIOS)
    assert(!c.line || ids.has(c.line), `curio ${c.id} names a real line`);
});

test("line counts read modules, curios, and the round's boon, and light at two and three", () => {
  const s = horizonState();
  assert(
    TRADE_LINES.every((l) => lineCounts(s)[l.id] === 0),
    "starts empty",
  );
  s.equippedModules = [pieceModule("silk_monopoly")];
  assertEqual(lineCounts(s).loom, 1, "one module is one piece");
  s.curios = ["weavers_thimble"];
  assertEqual(lineCounts(s).loom, 2, "a curio adds a second piece");
  assert(lineLit(s, "loom", 2), "two pieces light the line");
  assert(!lineLit(s, "loom", 3), "two pieces are not a capstone");
  s.activeBoonId = "silk_wind";
  assertEqual(lineCounts(s).loom, 3, "the round's boon is the third piece");
  assert(lineLit(s, "loom", 3), "three pieces light the capstone");
  s.activeBoonId = null;
  assertEqual(lineCounts(s).loom, 2, "the boon stops counting with the round");
  // A spent curio still sits in the collection and still counts as a piece.
  s.curiosSpent = ["weavers_thimble"];
  assertEqual(lineCounts(s).loom, 2, "a spent curio still holds its place");
});

test("a classic voyage never counts a piece or lights a line", () => {
  const c = createInitialGameState();
  c.equippedModules = [pieceModule("silk_monopoly")];
  c.curios = ["weavers_thimble", "silkworm_basket"];
  c.activeBoonId = "silk_wind";
  const counts = lineCounts(c);
  assert(
    TRADE_LINES.every((l) => counts[l.id] === 0),
    "every count is zero",
  );
  assert(!lineLit(c, "loom", 2), "no first bonus");
  assert(!lineLit(c, "loom", 3), "no capstone");
});

test("Loom at two pieces takes one Gold off Hemp and Silk", () => {
  const s = horizonState();
  s.equippedModules = [pieceModule("silk_monopoly")];
  s.curios = ["weavers_thimble"];
  const card = lineCard(
    [
      { type: "Hemp", quantity: 2 },
      { type: "Silk", quantity: 1 },
    ],
    30,
  );
  const lit = explainCardPrice(s, card);
  assertEqual(lit.final, 27, "one Gold off each of three units");
  const base = explainCardPrice(horizonState(), card);
  assertEqual(base.final, 30, "the same card is full price without the line");
  const est = explainExpectedPrice(s, "Hemp");
  const bare = explainExpectedPrice(horizonState(), "Hemp");
  assertEqual(est.min, bare.min - 1, "the Hemp estimate drops by one");
  assertEqual(est.max, bare.max - 1, "both ends of the range drop");
  assert(
    explainExpectedPrice(s, "Silk").modifiers.some((m) =>
      m.includes("Loom line"),
    ),
    "the estimate names the line",
  );
});

test("Kiln at two pieces takes one Gold off Porcelain Clay and Copper Ore", () => {
  const s = horizonState();
  s.equippedModules = [pieceModule("bureau_token")];
  s.curios = ["dragon_kiln_ember"];
  const card = lineCard(
    [
      { type: "Porcelain Clay", quantity: 2 },
      { type: "Copper Ore", quantity: 1 },
    ],
    40,
  );
  assertEqual(explainCardPrice(s, card).final, 37, "one Gold off each unit");
  assertEqual(
    explainCardPrice(horizonState(), card).final,
    40,
    "full price without the line",
  );
  const est = explainExpectedPrice(s, "Copper Ore");
  const bare = explainExpectedPrice(horizonState(), "Copper Ore");
  assertEqual(est.min, bare.min - 1, "the ore estimate drops by one");
  assertEqual(est.max, bare.max - 1, "both ends of the range drop");
});

test("Freight at two pieces is two Gold cheaper and at three is capped at ten", () => {
  const two = horizonState();
  two.equippedModules = [
    pieceModule("overdrive_engine"),
    pieceModule("salvage_crane"),
  ];
  const twoClassic = { ...two, mode: "classic" as const };
  assertEqual(calcTransportCost(two, 10), 13, "20 minus the engine and line");
  assertEqual(
    calcTransportCost(twoClassic, 10),
    15,
    "classic keeps the engine only",
  );
  assertEqual(
    explainTransportCost(two, 10).final,
    calcTransportCost(two, 10),
    "the quote matches the charge",
  );

  const three = horizonState();
  three.equippedModules = [
    pieceModule("overdrive_engine"),
    pieceModule("salvage_crane"),
  ];
  three.curios = ["lacquered_hull"];
  assertEqual(
    calcTransportCost(three, 20),
    5,
    "40, less 2, capped at 10, less 5",
  );
  assertEqual(
    explainTransportCost(three, 20).final,
    calcTransportCost(three, 20),
    "the capstone quote matches the charge",
  );

  const floor = horizonState();
  floor.shipLevel = 3;
  floor.equippedModules = [pieceModule("salvage_crane")];
  floor.curios = ["lacquered_hull"];
  assertEqual(
    calcTransportCost(floor, 4),
    minFreight(floor),
    "never below the floor",
  );
});

test("Crew at two pieces cuts wages and at three adds an item to every artisan", () => {
  const s = horizonState();
  s.equippedModules = [pieceModule("artisans_workshop")];
  s.curios = ["foremans_whistle"];
  const classic = { ...s, mode: "classic" as const };
  assertEqual(
    getHireCost(s, "weaver"),
    Math.floor(getHireCost(classic, "weaver") * 0.9),
    "the wage is a tenth lower",
  );
  s.money = 500;
  s.workers.weaver = [
    { task: "Linen Clothes", producedCount: 0, isSkilled: false },
  ];
  const paid = s.money;
  payWages(s, []);
  assertEqual(
    s.money,
    paid - getHireCost(s, "weaver"),
    "payroll charges the quote",
  );

  // The capstone adds a third item on top of the base and the workshop.
  const three = horizonState();
  three.equippedModules = [pieceModule("artisans_workshop")];
  three.curios = ["foremans_whistle", "rice_wine_cask"];
  three.workers.weaver = [
    { task: "Linen Clothes", producedCount: 0, isSkilled: false },
  ];
  processProduction(three, []);
  assertEqual(
    three.inventory["Linen Clothes"],
    3,
    "base 1, workshop 1, line 1",
  );

  const threeClassic = { ...three, mode: "classic" as const };
  threeClassic.workers = {
    ...three.workers,
    weaver: [
      {
        task: "Linen Clothes",
        producedCount: 0,
        isSkilled: false,
      },
    ],
  };
  threeClassic.inventory = { ...three.inventory, "Linen Clothes": 0 };
  processProduction(threeClassic, []);
  assertEqual(
    threeClassic.inventory["Linen Clothes"],
    2,
    "classic gets no extra item",
  );
});

test("Broker at two pieces cuts rumor prices and at three pays tipped orders more", () => {
  const s = horizonState();
  s.equippedModules = [
    pieceModule("brokers_network"),
    pieceModule("ocean_relay"),
  ];
  s.intelCost = 2;
  assertEqual(rumorUnitCost(s), 0, "two off the network's two");
  const classic = { ...s, mode: "classic" as const };
  assertEqual(rumorUnitCost(classic), 2, "classic keeps the network price");

  s.curios = ["celadon_lantern"];
  const o = order({
    id: 9,
    resources: [{ type: "Silk", required: 2 }],
    reward: 100,
  });
  s.revealedIntel = [{ item: "Silk", port: "Quanzhou Port", orderId: 9 }];
  s.inventory["Silk"] = 4;
  const { delta, quote } = settled(s, o);
  const broker = quote.bonuses.find((b) => b.name === "Broker line");
  assert(broker !== undefined, "the tipped order carries the line bonus");
  assertEqual(broker!.amount, 15, "fifteen percent of the reward");
  assertEqual(delta, quote.net, "settlement pays exactly the quote");

  const untipped = horizonState();
  untipped.equippedModules = [...s.equippedModules];
  untipped.curios = ["celadon_lantern"];
  untipped.inventory["Silk"] = 4;
  const plain = quoteOrder(
    untipped,
    order({ id: 10, resources: [{ type: "Silk", required: 2 }], reward: 100 }),
  );
  assert(
    !plain.bonuses.some((b) => b.name === "Broker line"),
    "an ordinary order pays no line bonus",
  );
});

test("the three order capstones pay their own goods and settle at the quote", () => {
  const loom = horizonState();
  loom.equippedModules = [pieceModule("silk_monopoly")];
  loom.curios = ["weavers_thimble", "silkworm_basket"];
  loom.inventory["Brocade"] = 4;
  const loomOrder = order({
    id: 11,
    resources: [{ type: "Brocade", required: 2 }],
    reward: 100,
  });
  const loomSettled = settled(loom, loomOrder);
  const loomBonus = loomSettled.quote.bonuses.find(
    (b) => b.name === "Loom line",
  );
  assert(loomBonus !== undefined, "Brocade carries the Loom capstone");
  assertEqual(
    loomSettled.quote.payout,
    loomSettled.quote.bonuses.reduce((sum, b) => sum + b.amount, 100),
    "every bonus is already in the payout",
  );
  assertEqual(
    loomSettled.delta,
    loomSettled.quote.net,
    "settlement matches quote",
  );

  const kiln = horizonState();
  kiln.equippedModules = [
    pieceModule("bureau_token"),
    pieceModule("kiln_cellar"),
  ];
  kiln.curios = ["dragon_kiln_ember"];
  kiln.inventory["Celadon Ware"] = 4;
  const kilnSettled = settled(
    kiln,
    order({
      id: 12,
      resources: [{ type: "Celadon Ware", required: 2 }],
      reward: 100,
    }),
  );
  assert(
    kilnSettled.quote.bonuses.some((b) => b.name === "Kiln line"),
    "Celadon Ware carries the Kiln capstone",
  );
  assertEqual(
    kilnSettled.delta,
    kilnSettled.quote.net,
    "settlement matches quote",
  );

  const south = horizonState();
  south.equippedModules = [
    pieceModule("foreign_quarter_pass"),
    pieceModule("fleet_of_treasures"),
  ];
  south.curios = ["spice_scale"];
  south.inventory["Foreign Balm"] = 4;
  const southSettled = settled(
    south,
    order({
      id: 13,
      resources: [{ type: "Foreign Balm", required: 2 }],
      reward: 100,
    }),
  );
  assert(
    southSettled.quote.bonuses.some((b) => b.name === "Southern Seas line"),
    "Foreign Balm carries the Southern Seas capstone",
  );
  assertEqual(
    southSettled.delta,
    southSettled.quote.net,
    "settlement matches quote",
  );
});

test("Southern Seas at two pieces trims raid risk by a tenth", () => {
  const s = horizonState("monsoon", 3);
  s.equippedModules = [pieceModule("foreign_quarter_pass")];
  s.curios = ["monsoon_pennant"];
  const classic = { ...s, mode: "classic" as const };
  const lit = raidChance(s);
  assert(
    Math.abs(lit - raidChance(classic) * 0.9) < 1e-12,
    "the lit chance is nine tenths of the classic chance",
  );
});

test("Ledger at two pieces lowers income tax and at three halves VAT", () => {
  const s = horizonState();
  s.curios = ["lacquer_ledger", "quanzhou_abacus"];
  assert(Math.abs(incomeTaxRate(s) - 0.08) < 1e-12, "ten points become eight");
  assertEqual(calcIncomeTax(s, 100), 8, "the charge follows the rate");
  const classic = { ...s, mode: "classic" as const };
  assertEqual(incomeTaxRate(classic), 0.1, "classic keeps ten percent");

  // A third piece, the Tax Shelter boon, lights the VAT capstone.
  const three = horizonState();
  three.curios = ["lacquer_ledger", "quanzhou_abacus"];
  three.activeBoonId = "tax_shelter";
  const base = calcVAT(horizonState(), "Brocade", 100);
  const halved = calcVAT(three, "Brocade", 100);
  assertEqual(halved, Math.floor(base * 0.5), "VAT is halved");
  assertEqual(
    explainVAT(three, "Brocade", 100).final,
    halved,
    "the quote matches the charge",
  );
});

// Each loop seed reaches the state itself, so the drafts differ from one
// iteration to the next.
function boonDraftIds(
  seed: number,
  horizon: boolean,
  equipped: string[] = [],
): string[] {
  const s = horizon ? horizonState() : createInitialGameState();
  s.seedBase = `draft-test:${seed}`;
  s.equippedModules = equipped.map(pieceModule);
  startBoonDrafting(s, []);
  return s.boonChoices.map((b) => b.id);
}

function moduleDraftIds(seed: number, equipped: string[] = []): string[] {
  const s = horizonState();
  s.seedBase = `draft-test:${seed}`;
  s.equippedModules = equipped.map(pieceModule);
  startModuleDrafting(s);
  return (s._draftChoices ?? []).map((m) => m.id);
}

test("a Horizon boon draft leans toward a line one piece short", () => {
  let bare = 0;
  let short = 0;
  for (let seed = 1; seed <= 400; seed++) {
    if (boonDraftIds(seed, true).some((id) => pieceBoon(id).line === "loom"))
      bare++;
    if (
      boonDraftIds(seed, true, ["silk_monopoly"]).some(
        (id) => pieceBoon(id).line === "loom",
      )
    )
      short++;
  }
  assert(
    short > bare,
    `a captain one Loom piece short sees Loom boons more often (${short} vs ${bare})`,
  );
});

test("the Silk Heiress's Loom draws its lean where her own bonuses light", () => {
  // Her Loom lights at one piece and again at two, so a bare hull is already
  // one piece short, and the second bonus is not leaned toward a piece late.
  const loomDrafts = (origin: OriginId | null, equipped: string[]) => {
    let seen = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const s = horizonState();
      s.origin = origin;
      s.seedBase = `draft-test:${seed}`;
      s.equippedModules = equipped.map(pieceModule);
      startBoonDrafting(s, []);
      if (s.boonChoices.some((b) => b.line === "loom")) seen++;
    }
    return seen;
  };
  const others = loomDrafts("free_trader", []);
  const hers = loomDrafts("silk_heiress", []);
  assert(
    hers > others,
    `a bare Heiress sees Loom boons more often (${hers} vs ${others})`,
  );
  assertEqual(
    loomDrafts("silk_heiress", ["silk_monopoly"]),
    loomDrafts("free_trader", ["silk_monopoly"]),
    "with one Loom piece both captains are one short, so both draws lean",
  );
});

test("the save guard's ceiling clears the richest order the game can pay", () => {
  const s = horizonState("monsoon", 13);
  applyBoon(s, pieceBoon("kiln_and_forge_guild"), []);
  s.equippedModules = ["bureau_token", "brokers_network", "ocean_relay"].map(
    pieceModule,
  );
  s.curios = ["dragon_kiln_ember", "quanzhou_abacus", "celadon_lantern"];
  s.inventory["Celadon Ware"] = 4;
  startCharting(s, [], ctx);
  s.portOfCall = s.chart!.columns[0][0].port;
  s.chart!.traits[s.portOfCall] = "pirate_waters";
  s.revealedIntel = [
    { item: "Celadon Ware", port: "Quanzhou Port", orderId: 12 },
  ];
  const stacked = quoteOrder(
    s,
    order({
      id: 12,
      resources: [{ type: "Celadon Ware", required: 2 }],
      reward: 100,
      isProductOrder: true,
    }),
  );
  assert(
    stacked.payout > 230,
    `these bonuses more than double an order (${stacked.payout})`,
  );
  const dearest = Math.max(
    ...Object.values(PRODUCT_PRICES).map(([, high]) => high),
  );
  // Merchants Converge and the Teahouse Token bring one more buyer each.
  const board = marketCountsFor(s, s.currentRound).order + 2;
  const richest = ((dearest * 3 * stacked.payout) / 100) * board;
  assert(
    richest < MAX_PLAUSIBLE_GOLD_PER_ROUND,
    `a full board of them (${richest}) stays under ${MAX_PLAUSIBLE_GOLD_PER_ROUND}`,
  );
});

test("a Horizon module draft leans toward a line one piece short", () => {
  let bare = 0;
  let short = 0;
  for (let seed = 1; seed <= 400; seed++) {
    if (moduleDraftIds(seed).includes("overdrive_engine")) bare++;
    if (moduleDraftIds(seed, ["bulk_hauler"]).includes("overdrive_engine"))
      short++;
  }
  assert(
    short > bare,
    `a captain one Freight piece short sees Freight modules more often (${short} vs ${bare})`,
  );
});

test("a classic boon draft ignores Trade Lines entirely", () => {
  for (let seed = 1; seed <= 40; seed++) {
    assertArrayEqual(
      boonDraftIds(seed, false, ["silk_monopoly"]),
      boonDraftIds(seed, false),
      `seed ${seed}: the equipped line piece changes nothing`,
    );
  }
});

test("every ending maps to a reported outcome, including an older save's phase only status", () => {
  assertEqual(outcomeOf({ phase: "bankruptcy" }), "bankrupt", "bankruptcy");
  assertEqual(outcomeOf({ phase: "endgame" }), "completed", "plain endgame");
  assertEqual(
    outcomeOf({ phase: "endgame", outcome: "defaulted" }),
    "defaulted",
    "reported default wins",
  );
  assertEqual(
    outcomeOf({ phase: "endgame", outcome: "impounded" }),
    "impounded",
    "reported impound wins",
  );
});

test("only a completed voyage counts as solvent", () => {
  assertEqual(countsAsSolvent("completed"), true, "completed");
  assertEqual(countsAsSolvent("bankrupt"), false, "bankrupt");
  assertEqual(countsAsSolvent("defaulted"), false, "defaulted");
  assertEqual(countsAsSolvent("impounded"), false, "impounded");
});

test("a defaulter with the highest Reputation is never crowned Sea Master", () => {
  const winner = crownWinner(
    [
      { userId: "defaulter", reputation: 900, outcome: "defaulted" },
      { userId: "clean", reputation: 400, outcome: "completed" },
      { userId: "wreck", reputation: 800, outcome: "bankrupt" },
    ],
    { solo: false, isForged: () => false },
  );
  assertEqual(winner, "clean", "the highest solvent, honest captain wins");
});

test("nobody is crowned on a solo voyage, and a forged ledger is never crowned", () => {
  assertEqual(
    crownWinner([{ userId: "solo", reputation: 500, outcome: "completed" }], {
      solo: true,
      isForged: () => false,
    }),
    null,
    "solo crown is withheld",
  );
  assertEqual(
    crownWinner([{ userId: "forger", reputation: 500, outcome: "completed" }], {
      solo: false,
      isForged: (id) => id === "forger",
    }),
    null,
    "forged ledger is excluded",
  );
});

test("all voyage phases have a localized label", () => {
  const phases: GameState["phase"][] = [
    0,
    "chart",
    5,
    1,
    "barter",
    "worker_mgmt",
    2,
    3,
    4,
    "module_draft",
    "module_swap",
    "curio_draft",
    "bankruptcy",
    "endgame",
  ];
  for (const phase of phases) {
    const status = { phase, currentRound: 3 };
    const en = phaseLabelFor(status, "en");
    const zh = phaseLabelFor(status, "zh");
    assertEqual(
      phaseLabelFor({ ...status, phase: String(phase) }, "zh"),
      zh,
      "shared phase",
    );
    assert(!/\p{Script=Han}/u.test(en) && en !== "Sailing", en);
    assert(!/[a-z]/i.test(zh) && zh !== "航行中", zh);
  }
});

test("a partial restart override retains the voyage settings and can clear a Daily key", () => {
  const g = createInitialGameState(0, 20, 3, "monsoon", {
    mode: "horizon",
    solo: true,
    origin: "pilgrim",
    dailyKey: "2027-02-01",
  });
  restartGame(g, [], undefined, undefined, 4, undefined, {
    dailyKey: null,
    seedBase: "new",
  });
  assertEqual(g.mode, "horizon", "mode");
  assertEqual(g.solo, true, "solo");
  assertEqual(g.dailyKey, null, "daily cleared");
  assertEqual(g.difficulty, "monsoon", "tier");
  assertEqual(g.renownLevel, 20, "level");
  beginVoyage(g, { seedBase: "new" }, []);
  assertEqual(g.origin, "pilgrim", "origin remains unlocked");
  assertEqual(g.money, 60, "Gold after the Pilgrim's payment");
});

test("restartGame keeps a voyage's mode and solo setting when no override is given", () => {
  const s = horizonState("fair_winds", 1, true);
  restartGame(s, []);
  assertEqual(s.mode, "horizon", "mode survives a restart");
  assertEqual(s.solo, true, "solo survives a restart");
  assertEqual(
    s.assessments.length,
    0,
    "fresh voyage, no rolled Assessments yet",
  );
});

// The Harbor Pulse on a solo voyage
suite("a solo voyage keeps the Harbor Pulse");

function phaseOneWithTea(solo: boolean): GameState {
  const s = horizonState("fair_winds", 1, solo);
  s.phase = 1;
  s.resourceCards = [
    {
      id: 1,
      port: "Quanzhou Port",
      resources: [{ type: "Tea", quantity: 6 }],
      totalCost: 60,
      isProductCard: false,
    },
  ];
  s.purchasedCards = [1];
  s.purchaseCount = 1;
  return s;
}

test("a solo voyage computes the pulse from its own buying as Phase 1 ends", () => {
  const s = phaseOneWithTea(true);
  completePhase1(s, []);
  assertEqual(s.phase, "worker_mgmt", "solo still skips barter");
  assertEqual(s.harborPulse.Tea, PULSE_CAP, "the good bought hardest rises");
  assertEqual(s.harborPulse.Hemp, -PULSE_CAP, "an untouched good softens");
  assertEqual(s.harborPulse.Silk, -PULSE_CAP, "an untouched good softens");
});

test("a shared room leaves the pulse to the server when Phase 1 ends", () => {
  const s = phaseOneWithTea(false);
  s.harborPulse = { Tea: 0.05 };
  completePhase1(s, []);
  assertEqual(s.phase, "barter", "a shared room still opens barter");
  assertEqual(
    s.harborPulse.Tea,
    0.05,
    "the server's pulse is never overwritten locally",
  );
});

// Save normalization and voyage copy
suite("a damaged save cannot break the Assessment screens");

test("invalid saved demands cannot pay out negative Tribute or double count stock", () => {
  const silk = { type: "Silk", required: 2 };
  const levy = {
    kind: "levy",
    port: "Quanzhou Port",
    resources: [silk],
    reward: 10,
  } as const;
  for (const demand of [
    { kind: "tribute", gold: -10 },
    { kind: "feat", feat: "orders", count: 1.5 },
    { kind: "feat", feat: "hold_gold", gold: -1 },
    { kind: "feat", feat: "missing", gold: 1 },
    { ...levy, reward: -1 },
    { ...levy, port: "unknown" },
    { ...levy, resources: [] },
    { ...levy, resources: [silk, silk] },
    { ...levy, resources: [null] },
    { ...levy, resources: [{ ...silk, type: "unknown" }] },
    { ...levy, resources: [{ ...silk, required: 0 }] },
    { ...levy, resources: [{ ...silk, required: -1 }] },
    { ...levy, resources: [{ ...silk, required: 1e20 }] },
  ]) {
    assert(!isAssessmentDemand(demand), JSON.stringify(demand));
  }
  const g = horizonState("open_waters", 4);
  g.assessments = [assessment(4, { kind: "tribute", gold: -1000 })];
  normalizeHorizonFields(g, { mode: "horizon" });
  const before = g.money;
  assertEqual(settleAssessment(g, []), "none", "invalid Assessment dropped");
  assertEqual(g.money, before, "the assessor cannot pay the captain");
});

test("a damaged save keeps every complete Assessment and drops the rest", () => {
  const s = horizonState("open_waters", 4, false);
  const validTribute = assessment(4, { kind: "tribute", gold: 50 });
  const validLevy = assessment(8, {
    kind: "levy",
    port: "Quanzhou Port",
    resources: [{ type: "Silk", required: 3 }],
    reward: 60,
  });
  const damaged = [
    // A Tribute with no figure: the status panel would print undefined.
    {
      leg: 2,
      round: 8,
      final: false,
      demand: { kind: "tribute" },
      edict: "ministry_of_rites",
    },
    // A Levy with no resources: scaledDemand and describeDemand both map it.
    {
      leg: 2,
      round: 8,
      final: false,
      demand: { kind: "levy", port: "Quanzhou Port", reward: 40 },
      edict: "ministry_of_rites",
    },
    // A final flag that is not a boolean, so the commendation would misfire.
    {
      leg: 2,
      round: 8,
      final: "no",
      demand: { kind: "tribute", gold: 10 },
      edict: "ministry_of_rites",
    },
    // A Feat whose count is not a number.
    {
      leg: 2,
      round: 8,
      final: false,
      demand: { kind: "feat", feat: "orders", count: Number.NaN },
      edict: "ministry_of_rites",
    },
    // A demand naming no known Edict.
    {
      leg: 2,
      round: 12,
      final: true,
      demand: { kind: "feat", feat: "hold_gold", gold: 90 },
      edict: "not_an_edict",
    },
    // Not an object at all.
    "garbage",
  ];
  (s as unknown as Record<string, unknown>).assessments = [
    validTribute,
    validLevy,
    ...damaged,
  ];
  normalizeHorizonFields(s, { mode: "horizon", solo: false });
  assertEqual(s.assessments.length, 2, "the two complete Assessments survive");
  assertEqual(s.assessments[0].demand.kind, "tribute", "Tribute kept");
  assertEqual(s.assessments[1].demand.kind, "levy", "Levy kept");
});

test("a solo guide leaves out every harbor only system", () => {
  const solo = guideText("fair_winds", "horizon", true);
  assert(!solo.includes("Word on the Docks"), "no Docks race on solo");
  assert(!solo.includes("Tidewatch"), "no Tidewatch on solo");
  assert(!solo.includes("Convoy Ventures"), "no Convoy Ventures on solo");
  assert(!solo.includes("Financial Aid"), "no aid on solo");
  assert(!solo.includes("Backing"), "no backing on solo");
  assert(!solo.includes("Barter"), "no bartering on solo");
  assert(solo.includes("Imperial Assessments"), "Assessments still explained");
  assert(solo.includes("Jade Curios"), "curios still explained");
  // Fair Winds has two legs, so its second leg opens tier 1 on round 5 even
  // on the gentlest waters. The charter copy must say so.
  assert(solo.includes("Round 5:"), "the second leg's goods are announced");
});

test("the manual draws every trait, boon, module, curio and Edict with its own icon", () => {
  // The Guild Hall once wore the icon of the Ministry of Rites here.
  const icons = new Map<string, string>();
  for (const x of [
    ...BOONS,
    ...MODULES,
    ...CURIOS,
    ...EDICTS,
    ...ORIGINS,
    ...Object.values(CHART_TRAIT_INFO),
  ]) {
    icons.set(x.name, x.icon);
    if (x.nameZh) icons.set(x.nameZh, x.icon);
  }
  let checked = 0;
  for (const locale of ["en", "zh"] as const)
    for (const mode of ["classic", "horizon"] as const)
      for (const step of tutorialSteps("open_waters", mode, false, locale))
        for (const [, icon, name] of step.content.matchAll(
          /<li>(\S+) <strong>([^<]+)<\/strong>/g,
        )) {
          const own = icons.get(name);
          if (!own) continue;
          checked++;
          assertEqual(icon, own, `${name} in the manual`);
        }
  assert(checked >= 12, `only ${checked} icons were compared`);
});

test("a shared Horizon room still documents the harbor systems", () => {
  const shared = guideText("open_waters", "horizon", false);
  assert(shared.includes("Word on the Docks"), "Docks race stays in a harbor");
  assert(shared.includes("Tidewatch Alerts"), "Tidewatch stays in a harbor");
  assert(shared.includes("Convoy Ventures"), "Convoy Ventures stay");
  assert(shared.includes("Financial Aid"), "aid stays");
  assert(shared.includes("Backing"), "backing stays");
  assert(shared.includes("Barter"), "bartering stays");
});

// Captain Origins
suite("Captain Origins");

function originState(
  id: OriginId,
  renown = 20,
  difficulty: Difficulty = "fair_winds",
): GameState {
  return createInitialGameState(0, renown, 0, difficulty, {
    mode: "horizon",
    solo: true,
    origin: id,
  });
}

test("the twelve origins are complete, unique, and gated by Renown", () => {
  assertEqual(ORIGINS.length, 12, "twelve origins ship");
  assertEqual(
    new Set(ORIGINS.map((o) => o.id)).size,
    12,
    "every origin id is unique",
  );
  for (const o of ORIGINS) {
    assert(o.name.length > 0, `${o.id} has a name`);
    assert(o.icon.length > 0, `${o.id} has an icon`);
    assert(o.loadout.length > 0, `${o.id} names its loadout`);
    assert(o.rule.length > 0, `${o.id} names its lasting rule`);
    assert(o.unlockLevel >= 1, `${o.id} unlocks at a real Renown level`);
    assertEqual(originById(o.id).name, o.name, `${o.id} looks up by id`);
  }
  const levels = ORIGINS.map((o) => o.unlockLevel);
  assertArrayEqual(
    levels,
    [1, 1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
    "the gates rise by origin",
  );
  assertEqual(
    originUnlocked("shipwrights_daughter", 1),
    false,
    "a locked origin stays locked",
  );
  assertEqual(
    originUnlocked("shipwrights_daughter", 2),
    true,
    "and opens at its level",
  );
  assertEqual(
    originUnlocked("pilgrim", 8),
    true,
    "the Pilgrim opens at Renown 8",
  );
  assertEqual(
    normalizeOrigin("silk_heiress"),
    "silk_heiress",
    "a real id is kept",
  );
  assertEqual(
    normalizeOrigin("nonsense"),
    "free_trader",
    "anything else is the Free Trader",
  );
  assertEqual(normalizeOrigin(undefined), "free_trader", "a missing id too");
});

// Renown and the Gold adjustment promised by the Origin cards.
const starts: Record<OriginId, [number, number]> = {
  free_trader: [1, 0],
  silk_heiress: [1, -30],
  shipwrights_daughter: [2, -25],
  smuggler: [4, 0],
  imperial_clerk: [6, -20],
  pilgrim: [8, -30],
  star_reader: [10, 20],
  dragon_debtor: [12, 100],
  wind_keeper: [14, -20],
  exiled_minister: [16, 0],
  fallen_prince: [18, 0],
  uncrowned_emperor: [20, 30],
};

test("every origin opens at its own gate and keeps the advertised purse on restart", () => {
  for (const { id } of ORIGINS) {
    const [level, change] = starts[id];
    if (level > 1) {
      const locked = originState(id, level - 1);
      beginVoyage(locked, ctx, []);
      assertEqual(locked.origin, "free_trader", `${id}: below the gate`);
      assertEqual(locked.money, 100, `${id}: no locked adjustment`);
    }
    for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const)
      for (let seal = 0; seal <= MAX_SEAL; seal++) {
        const s = createInitialGameState(60, level, 0, difficulty, {
          mode: "horizon",
          origin: id,
          seal,
          seedBase: ctx.seedBase,
        });
        const expected =
          (difficulty === "monsoon" ? 90 : 100) + change - (seal >= 6 ? 20 : 0);
        for (const epoch of [0, 1]) {
          if (epoch) restartGame(s, [], 60, level, epoch, difficulty);
          beginVoyage(s, ctx, []);
          assertEqual(s.origin, id, `${id}: opens at ${level}`);
          assertEqual(
            s.money,
            expected,
            `${id} ${difficulty} seal ${seal} epoch ${epoch}`,
          );
          const saved = JSON.stringify(s);
          const restored: GameState = JSON.parse(saved);
          normalizeHorizonFields(restored, { mode: "horizon", seal });
          applyOrigin(restored, [], ctx);
          assertEqual(
            JSON.stringify(restored),
            saved,
            `${id}: no second loadout`,
          );
        }
      }
  }
});

test("each origin applies its loadout once, as the voyage sets sail", () => {
  for (const o of ORIGINS) {
    const s = originState(o.id);
    const funds = s.money;
    beginVoyage(s, ctx, []);
    assertEqual(s.origin, o.id, `${o.id}: the origin stays aboard`);
    assertEqual(
      s.originApplied,
      true,
      `${o.id}: the loadout is marked applied`,
    );
    assertEqual(
      s.money,
      funds + originGoldDelta(o.id),
      `${o.id}: the purse matches the origin's card`,
    );
    switch (o.id) {
      case "free_trader":
        assertEqual(s.phase, "chart", "the Free Trader starts on the chart");
        break;
      case "silk_heiress":
        assertEqual(s.inventory["Silk"], 11, "six extra Silk fill the hold");
        assert(
          (s.workers.master ?? []).some((w) => w.isSkilled),
          "a skilled Master Weaver joins the roster",
        );
        break;
      case "shipwrights_daughter":
        assertEqual(s.shipLevel, 1, "the yard opens at ship level 1");
        break;
      case "smuggler":
        assertEqual(s.shipLevel, 1, "the smuggler opens with one slot");
        assert(
          s.equippedModules.some((m) => m.id === "smugglers_hold"),
          "and a Smuggler's Hold already installed",
        );
        break;
      case "imperial_clerk":
      case "star_reader":
      case "dragon_debtor":
      case "wind_keeper":
        break;
      case "exiled_minister":
        assertEqual(s.burdens.length, 3, "the Minister carries all three");
        break;
      case "fallen_prince":
        assertEqual(s.curios.length, 4, "the Prince carries four curios");
        break;
      case "uncrowned_emperor":
        assert(
          s.assessments.every((a) => a.terms?.other),
          "the Emperor is offered two demands every time",
        );
        break;
      case "pilgrim":
        assertEqual(s.phase, "curio_draft", "the Pilgrim opens on jade");
        assertEqual(
          s.originCurioDraft,
          true,
          "the opening draft is the origin's",
        );
        assertEqual(
          s.curioChoices.length,
          PILGRIM_CURIO_CHOICES,
          "two pieces are offered",
        );
        break;
    }
    // Opening the voyage a second time (a reload, a duplicate start
    // broadcast) must not pay the loadout twice.
    const money = s.money;
    const phase = s.phase;
    beginVoyage(s, ctx, []);
    assertEqual(s.money, money, `${o.id}: a second opening spends nothing`);
    assertEqual(s.phase, phase, `${o.id}: and lands on the same screen`);
  }
});

test("the boarding purse includes Thin Purses alongside the Origin and Seal, without charging early", () => {
  for (const { id } of ORIGINS) {
    const g = createInitialGameState(0, 20, 0, "monsoon", {
      mode: "horizon",
      origin: id,
      seal: 6,
    });
    const opening = 90 - 20 + starts[id][1];
    for (const level of [0, 5, 6, 8, 0, 6]) {
      const penalty = ensignStartingGoldPenalty(level);
      const expected = opening - (level >= 6 ? 20 : 0);
      const base = boardingState(g, penalty);
      assertEqual(
        base.money,
        expected - starts[id][1],
        "picker before the Origin",
      );
      const preview = asItWillSail(base, ctx);
      assertEqual(preview.money, expected, `${id} Ensign ${level}: dock`);
      assertEqual(g.money, 70, "the preview leaves the saved purse alone");
    }
    beginVoyage(g, ctx, []);
    applyFleetEnsignEffects(g, { startPenalty: 20 });
    assertEqual(g.money, opening - 20, "launch matches VI");
    assertEqual(
      boardingState(g, 20),
      g,
      "the preview ends immediately on launch",
    );
    restartGame(g, [], 0, 20, 1, "monsoon");
    assertEqual(
      asItWillSail(g, ctx).money,
      opening,
      "no old penalty after restart",
    );
  }
});

test("Thin Purses is charged before the first Temple opens, even with no Fleet subscription", () => {
  const roomId = "orig-check14";
  const ctx = { seedBase: roomId + ":a", chartSeedBase: roomId + ":shared" };
  const voyage = { mode: "horizon", origin: "silk_heiress", seal: 6 } as const;
  for (const penalty of [0, 20]) {
    const g = createInitialGameState(0, 1, 0, "monsoon", {
      ...voyage,
      seedBase: ctx.seedBase,
    });
    beginRoomVoyage(g, ctx, [], roomId, {
      fleetChartered: true,
      fleetStartPenalty: penalty,
    });
    const fresh = reducer(
      {
        game: createInitialGameState(),
        logs: [],
        newLines: [],
        loaded: false,
        saving: false,
        lastSavedAt: null,
      },
      {
        type: "START_FRESH",
        ...voyage,
        difficulty: "monsoon",
        ctx,
        checkpoint: {
          round: 1,
          phase: "chart",
          fleet: { roomId, startPenalty: penalty },
        },
      },
    );
    for (const game of [g, fresh.game]) {
      assertEqual(
        game.money,
        40 - penalty,
        "Monsoon 90 less Seal 20, Heiress 30 and Ensign",
      );
      choosePortOfCall(game, "Ningbo Port", []);
      assertEqual(templeCurioCost(game), 40, "first Temple price");
      assert(
        game.templeCurioChoices.includes("weavers_thimble"),
        "the offer is present",
      );
      takeTempleCurio(game, "weavers_thimble", []);
      assertEqual(
        game.curios.includes("weavers_thimble"),
        penalty === 0,
        "only if affordable",
      );
      if (penalty) applyFleetEnsignEffects(game, { startPenalty: penalty });
      assertEqual(
        game.money,
        penalty ? 20 : 0,
        "the delayed Fleet reply cannot charge twice",
      );
    }
  }
});

test("the Pilgrim's boarding instructions lead to the opening curio before the chart", () => {
  const game = createInitialGameState(0, 8, 0, "open_waters", {
    mode: "horizon",
    origin: "pilgrim",
  });
  const noop = () => {};
  const phaseSync = {
    waiting: false,
    ready: null,
    readyCount: 0,
    requiredCount: 0,
    markReady: noop,
    cancelReady: noop,
    startGame: noop,
    restartVoyage: noop,
    startError: null,
  };
  for (const isHost of [false, true]) {
    const board = createElement(Welcome, {
      game,
      phaseSync,
      isHost,
      members: [],
      hostName: "Host",
      fleet: false,
      act: noop,
      onShowTutorial: noop,
    });
    const html = renderToStaticMarkup(
      createElement(TooltipProvider, null, board),
    );
    assert(
      /choose a Jade Curio before/i.test(html),
      "the opening choice is explained",
    );
  }
  beginVoyage(game, ctx, []);
  assertEqual(game.phase, "curio_draft", "the promised choice opens");
});

test("the Fleet launch names the Emperor's and Debtor's actual obligations", () => {
  for (const id of ["uncrowned_emperor", "dragon_debtor"] as const) {
    const g = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "horizon",
      origin: id,
    });
    const logs: LogLine[] = [];
    beginVoyage(g, ctx, logs);
    const personal = [...logs];
    alignFleetAssessments(g, "origin:fleet", logs);
    for (const locale of ["en", "zh"] as const) {
      const before = personal.map((l) => renderLog(l, locale)).join(" ");
      const after = logs.map((l) => renderLog(l, locale)).join(" ");
      const origin = originById(id);
      const rule = locale === "en" ? origin.rule : origin.ruleZh!;
      const inFleet = locale === "en" ? origin.fleetRule! : origin.fleetRuleZh!;
      assert(before.includes(rule), `${id} personal rule in ${locale}`);
      assert(after.includes(inFleet), `${id} Fleet rule in ${locale}`);
      assert(
        !after.includes(rule),
        `${id} personal rule replaced in ${locale}`,
      );
      assert(
        !/Choose them on the Sea Chart|在海图上作出选择/.test(after),
        "no instruction to choose a personal demand",
      );
      assert(
        after.includes(id === "uncrowned_emperor" ? "30" : "100"),
        "the captain's starting Gold is still explained",
      );
    }
  }
});

test("the books leave Fleet Voyages to the Fleet guide", () => {
  // A server may have Fleet switched off, and then nothing may mention it.
  for (const o of ORIGINS)
    for (const locale of ["en", "zh"] as const) {
      const card = originSummary(o, locale);
      assert(!/Fleet|船队|同舟/.test(card), `${o.id}: ${card}`);
      const guide = guideText("open_waters", "horizon", false, locale);
      assert(
        guide.includes(locale === "zh" ? o.ruleZh! : o.rule),
        `${o.id}: the guide states the rule`,
      );
      assert(!/Fleet Voyage|同舟航程/.test(guide), "and no Fleet Voyage");
    }
});

test("a locked origin falls back to the Free Trader rather than paying out", () => {
  const s = originState("shipwrights_daughter", 1);
  const logs: LogLine[] = [];
  const funds = s.money;
  applyOrigin(s, logs);
  assertEqual(s.origin, "free_trader", "the locked origin is replaced");
  assertEqual(s.originApplied, true, "the fallback still counts as applied");
  assertEqual(s.money, funds, "its Gold cost is never charged");
  assertEqual(s.shipLevel, 0, "and its ship never arrives");
  assert(
    english(logs).some((l) => l.includes("Free Trader")),
    "the ledger explains the fallback",
  );
});

test("the Free Trader's first boon reroll each leg costs nothing", () => {
  const s = originState("free_trader");
  s.phase = 5;
  s.money = 100;
  assertEqual(boonRerollCost(s), 0, "the first reroll of leg one is free");
  swapBoonChoices(s, []);
  assertEqual(s.money, 100, "and costs no Gold");
  assertEqual(s.originRerollLeg, 1, "the free reroll is remembered by leg");

  s.boonSwapUsed = false;
  s.boonChoices = [];
  assertEqual(boonRerollCost(s), 10, "the rest of leg one costs ten");
  swapBoonChoices(s, []);
  assertEqual(s.money, 90, "the second reroll is charged");

  s.boonSwapUsed = false;
  s.boonChoices = [];
  s.currentRound = horizonAssessmentRounds("fair_winds")[0] + 1;
  assertEqual(boonRerollCost(s), 0, "leg two opens free again");
  swapBoonChoices(s, []);
  assertEqual(s.money, 90, "and stays uncharged");

  const heiress = originState("silk_heiress");
  assertEqual(boonRerollCost(heiress), 10, "only the Free Trader rerolls free");
});

test("the Silk Heiress lights the Loom one piece early", () => {
  const piece = (id: string): Module => ({
    id,
    name: "Loom Test Piece",
    icon: "🧵",
    desc: "",
    line: "loom",
  });
  const heiress = originState("silk_heiress");
  const plain = originState("free_trader");
  heiress.equippedModules = [piece("loom_a")];
  plain.equippedModules = [piece("loom_a")];
  assertEqual(lineLit(plain, "loom", 2), false, "one piece is not enough");
  assertEqual(
    lineLit(heiress, "loom", 2),
    true,
    "unless the captain is the Heiress",
  );
  assertEqual(
    lineLit(heiress, "loom", 3),
    false,
    "the capstone still needs two",
  );
  heiress.equippedModules.push(piece("loom_b"));
  assertEqual(
    lineLit(heiress, "loom", 3),
    true,
    "two pieces light the capstone",
  );
  heiress.equippedModules = [
    {
      id: "kiln_a",
      name: "Kiln Test Piece",
      icon: "🔥",
      desc: "",
      line: "kiln",
    },
  ];
  assertEqual(
    lineLit(heiress, "kiln", 2),
    false,
    "other lines keep their threshold",
  );
});

test("the Shipwright's Daughter upgrades cheaper and drafts four modules", () => {
  const yard = originState("shipwrights_daughter");
  const plain = originState("free_trader");
  assertEqual(
    shipUpgradePrice(yard),
    shipUpgradePrice(plain) - 10,
    "the yard takes ten Gold off the upgrade",
  );
  yard.shipUpgradeCost = [5, 5, 5];
  assertEqual(shipUpgradePrice(yard), 0, "the discount never goes below free");
  assertEqual(moduleDraftSize(yard), 4, "four modules every round");
  assertEqual(moduleDraftSize(plain), 3, "three for everyone else");
  yard.chart = {
    leg: 1,
    rounds: [1],
    columns: [],
    traits: {},
    tidings: {},
  } as unknown as GameState["chart"];
  yard.portOfCall = chartPortsForLeg(1)[0];
  yard.chart!.traits[yard.portOfCall] = "shipyard";
  assertEqual(moduleDraftSize(yard), 4, "never more than four in a shipyard");
});

test("the Smuggler draws more raiders and buys rumors for one Gold", () => {
  const plain = originState("free_trader");
  const smuggler = originState("smuggler");
  assertClose(
    raidChance(smuggler) - raidChance(plain),
    0.05,
    1e-9,
    "the Smuggler adds five points of raid risk",
  );
  assertEqual(rumorUnitCost(smuggler), 1, "a rumor costs one Gold");
  assertEqual(
    rumorUnitCost(plain),
    plain.intelCost,
    "everyone else pays the going rate",
  );
  smuggler.intelCost = 2;
  assertEqual(rumorUnitCost(smuggler), 1, "even under a Broker's Network");
  smuggler.equippedModules = [
    pieceModule("brokers_network"),
    pieceModule("ocean_relay"),
  ];
  assertEqual(
    rumorUnitCost(smuggler),
    0,
    "the Broker line takes its two Gold off the Smuggler price too",
  );
});

test("the Imperial Clerk pays fifteen percent less on Assessments", () => {
  const clerk = originState("imperial_clerk");
  const plain = originState("free_trader");
  assertEqual(demandScale(plain), 1, "the plain demand is unscaled");
  assertClose(
    demandScale(clerk),
    0.85,
    1e-9,
    "the Clerk trims fifteen percent",
  );
  const tribute = scaledDemand(
    clerk,
    assessment(1, { kind: "tribute", gold: 100 }),
  );
  assertEqual(tribute.kind, "tribute", "a tribute stays a tribute");
  assertEqual(
    tribute.kind === "tribute" ? tribute.gold : -1,
    85,
    "a hundred Gold demand becomes eighty five",
  );
});

test("the Pilgrim opens on two curios, reads exact odds, and sheds Burdens free", () => {
  const s = originState("pilgrim");
  beginVoyage(s, ctx, []);
  assertEqual(s.phase, "curio_draft", "the voyage opens on the Pilgrim's jade");
  const offered = [...s.curioChoices];
  assertEqual(offered.length, 2, "exactly two pieces are laid out");
  const chosen = offered[0];
  chooseCurio(s, chosen, [], ctx);
  assertEqual(s.phase, "chart", "the choice sails straight into the chart");
  assertEqual(s.originCurioDraft, false, "the opening draft is over");
  assert(s.curios.includes(chosen), "the chosen piece is kept");
  assert(
    !s.curioDeck.includes(chosen) && !s.curioDeck.includes(offered[1]),
    "both offered pieces leave the deck",
  );

  const choice = TIDINGS[0].choices[0];
  assert(
    describeTidingChoice(choice).includes("likely"),
    "the plain card reads words",
  );
  assert(
    !describeTidingChoice(choice).includes("%"),
    "and hides the exact share",
  );
  assert(
    describeTidingChoice(choice, true).includes("70%"),
    "the Pilgrim sees 70%",
  );
  assertEqual(oddsPhrase(70, 100, true), "70%", "exact shares round cleanly");
  assertEqual(
    oddsPhrase(70, 100, false),
    "likely",
    "and the word stays for everyone else",
  );

  const temple = originState("pilgrim");
  temple.burdens = ["under_watch"];
  startCharting(temple, [], ctx);
  const port = chartOptions(temple)[0].port;
  temple.chart!.traits[port] = "temple";
  choosePortOfCall(temple, port, []);
  assertEqual(templeShedCost(temple), 0, "the temple rite is free");
  const funds = temple.money;
  const logs: LogLine[] = [];
  shedBurdenAtTemple(temple, "under_watch", logs);
  assertEqual(temple.burdens.length, 0, "the Burden is lifted");
  assertEqual(temple.money, funds, "with no Gold paid");
  assert(
    english(logs).some((l) => l.includes("Pilgrim")),
    "the ledger names the Pilgrim's grace",
  );
});

// The origins past Renown 8

// Sets sail and plays to the chart of the first round, answering whatever an
// origin asks on the way.
function sailedState(id: OriginId, difficulty: Difficulty = "fair_winds") {
  const s = originState(id, 20, difficulty);
  beginVoyage(s, ctx, []);
  return s;
}

// Puts a save at the Settlement of its next Assessment, with the raid behind
// it and nothing else to pay.
function atReckoning(s: GameState, demand: AssessmentDemand, money: number) {
  const a = nextAssessment(s)!;
  a.demand = demand;
  s.currentRound = a.round;
  s.phase = 3;
  s.fixedCost = 0;
  s.maintenancePenalty = 0;
  s.pirateAttackResolved = true;
  s.money = money;
  return a;
}

const HUNDRED: AssessmentDemand = { kind: "tribute", gold: 100 };

test("the opening ledger quotes the captain's adjusted demands in both languages", () => {
  // This seed deals two Tributes of 45 and 120 and gives the Prince a Writ.
  // Only his first assessment takes its 20% reduction.
  const start = { seedBase: "prince-writ:65" };
  for (const [id, seal, first, last] of [
    ["imperial_clerk", 0, 39, 102],
    ["imperial_clerk", 2, 44, 118],
    ["exiled_minister", 0, 68, 180],
    ["fallen_prince", 0, 36, 120],
  ] as const) {
    const s = originState(id);
    s.seal = seal;
    const logs: LogLine[] = [];
    beginVoyage(s, start, logs);
    const lines = logs.filter((l) => l.key === "assessments.line");
    assertEqual(lines.length, 2, "both legs announced");
    for (const [i, gold] of [first, last].entries()) {
      const label = `${id} seal ${seal} leg ${i + 1}`;
      assert(renderLog(lines[i], "en").includes(`pay ${gold} Gold`), label);
      assert(renderLog(lines[i], "zh").includes(`缴纳 ${gold} 金币`), label);
      const a = s.assessments[i];
      s.currentRound = a.round;
      s.money = gold;
      assertEqual(settleAssessment(s, []), "passed", label);
      assertEqual(s.money, 0, `${label}: exactly as quoted`);
    }
  }
});

test("the Prince surrenders a Curio only before the final leg", () => {
  const s = sailedState("fallen_prince");
  atReckoning(s, HUNDRED, 100);
  finishSettlement(s, []);
  assert(s.curioTribute, "first pass requires a surrender");
  chooseCurio(s, s.curioChoices[0], [], ctx);
  atReckoning(s, HUNDRED, 100);
  finishSettlement(s, []);
  assert(!s.curioTribute, "final pass pays Reputation instead");
  assertEqual(s.score, 25, "commendation");
  const prince = originById("fallen_prince");
  assert(
    prince.rule.includes("before the final"),
    "English rule names the exception",
  );
  assert(prince.ruleZh!.includes("非终局"), "Chinese rule names the exception");
});

test("the Star Reader sails to any port in the next column", () => {
  let wider = 0;
  for (let n = 0; n < 60; n++) {
    const difficulty = (["fair_winds", "open_waters", "monsoon"] as const)[
      n % 3
    ];
    const star = originState("star_reader", 20, difficulty);
    const plain = originState("free_trader", 20, difficulty);
    for (const s of [star, plain])
      beginVoyage(s, { seedBase: `stars:${n}` }, []);
    assertEqual(
      JSON.stringify(star.chart),
      JSON.stringify(plain.chart),
      "both captains read the same chart",
    );
    for (const s of [star, plain]) {
      choosePortOfCall(s, chartOptions(s)[0].port, []);
      s.currentRound = 2;
      s.portOfCall = null;
    }
    const column = star.chart!.columns[1].map((c) => c.port);
    assertArrayEqual(
      chartOptions(star).map((c) => c.port),
      column,
      "every port of the column is open",
    );
    const routed = chartOptions(plain).map((c) => c.port);
    if (routed.length === column.length) continue;
    wider++;
    const off = column.find((p) => !routed.includes(p))!;
    choosePortOfCall(star, off, []);
    choosePortOfCall(plain, off, []);
    assertEqual(star.portOfCall, off, "the ship calls where no route leads");
    assertEqual(plain.portOfCall, null, "and no other captain's can");
  }
  assert(wider > 5, "many a chart has a port off the route");
});

test("the Dragon King collects 50 Gold on top of every demand", () => {
  const plain = sailedState("free_trader");
  atReckoning(plain, HUNDRED, 149);
  assertEqual(dragonKingDue(plain), 0, "nobody else owes him");

  const paid = sailedState("dragon_debtor");
  const a = atReckoning(paid, HUNDRED, 150);
  assertEqual(assessmentGoldNeeded(paid), 150, "both sums are quoted as one");
  assertEqual(settleAssessment(paid, []), "passed", "150 Gold covers both");
  assertEqual(a.result, "passed", "the Assessment is passed");
  assertEqual(paid.money, 0, "and both are taken");
  assertEqual(paid.tributeArrears, 0, "nothing is left owing");

  const short = sailedState("dragon_debtor");
  atReckoning(short, HUNDRED, 149);
  assertEqual(settleAssessment(short, []), "failed", "one Gold short fails");
  assertEqual(short.money, 149, "and nothing is taken");
  assertEqual(short.tributeArrears, 150, "both fall due next time");
  atReckoning(short, HUNDRED, 1000);
  assertEqual(
    assessmentGoldNeeded(short),
    325,
    "100 raised by Under Watch, the 150 left unpaid and his next 50",
  );
  assertEqual(settleAssessment(short, []), "passed", "a full purse passes");
  assertEqual(short.money, 675, "and pays all three");
  assertEqual(dragonKingDue(short), 0, "he is owed nothing after the last");

  const feat = sailedState("dragon_debtor");
  atReckoning(feat, { kind: "feat", feat: "orders", count: 2 }, 49);
  feat.orderCount = 2;
  assertEqual(
    settleAssessment(feat, []),
    "failed",
    "a deed done does not settle the debt",
  );
});

test("the Wind Keeper's boons last two rounds, and the ship stops at level 2", () => {
  const boon = (id: string) => BOONS.find((b) => b.id === id)!;
  const endOfRound = (s: GameState) => {
    s.phase = 4;
    skipUpgrade(s, [], ctx);
  };
  const s = sailedState("wind_keeper");
  s.money = 500;
  applyBoon(s, boon("merchant_charm"), []);
  endOfRound(s);
  assertEqual(s.currentRound, 2, "the next round begins");
  assertEqual(s.windBoonId, "merchant_charm", "the boon is still blowing");
  assertEqual(s.activeBoonId, null, "and the round's own is still to draft");
  startBoonDrafting(s, []);
  for (let i = 0; i < 40; i++) {
    assert(
      s.boonChoices.every((b) => b.id !== "merchant_charm"),
      "a blowing boon is never offered again",
    );
    s.boonSwapUsed = false;
    swapBoonChoices(s, []);
  }
  applyBoon(s, boon("silk_wind"), []);
  assert(
    Object.keys({
      ...boon("merchant_charm").modifiers,
      ...boon("silk_wind").modifiers,
    }).every((k) => k in s.modifierFlags),
    "both boons are in force at once",
  );
  const lines = lineCounts(s);
  for (const id of ["merchant_charm", "silk_wind"])
    assert(lines[boon(id).line!] > 0, `${id} counts toward its line`);
  endOfRound(s);
  assertEqual(s.windBoonId, "silk_wind", "only the newer one goes on");
  assertEqual(
    JSON.stringify(s.modifierFlags),
    JSON.stringify(boon("silk_wind").modifiers),
    "and the older one is spent",
  );

  const loan = BOONS.find((b) => b.modifiers.instant_gold)!;
  const lender = sailedState("wind_keeper");
  lender.money = 100;
  applyBoon(lender, loan, []);
  const paid = lender.money;
  assert(paid > 100, "a boon that pays at once pays when drafted");
  endOfRound(lender);
  assert(lender.money <= paid, "and never pays again");

  const rites = sailedState("wind_keeper");
  applyBoon(rites, boon("silk_wind"), []);
  rites.assessments[0].edict = "ministry_of_rites";
  rites.currentRound = rites.assessments[0].round - 1;
  endOfRound(rites);
  assertEqual(rites.windBoonId, null, "no boon blows on a round of Rites");

  const plain = sailedState("free_trader");
  applyBoon(plain, boon("merchant_charm"), []);
  endOfRound(plain);
  assertEqual(plain.windBoonId, null, "nobody else holds a wind");
  assertEqual(Object.keys(plain.modifierFlags).length, 0, "or its effect");

  const yard = sailedState("wind_keeper");
  Object.assign(yard, { phase: 4, shipLevel: 2, money: 500 });
  upgradeShip(yard, []);
  assertEqual(yard.shipLevel, 2, "the yard refuses a third level");
  assertEqual(yard.money, 500, "and takes no Gold for it");
});

test("the Exiled Minister earns by Burdens no Assessment can lift", () => {
  const all = ["under_watch", "owed_favor", "ill_repute"];
  const s = sailedState("exiled_minister");
  assertArrayEqual([...s.burdens].sort(), [...all].sort(), "all three weigh");
  const hemp = order({ resources: [{ type: "Hemp", required: 1 }] });
  const pays = (burdens: string[]) => {
    s.burdens = burdens;
    return quoteOrder(s, hemp).payout;
  };
  assertEqual(pays([]), 100, "with none an order pays its price");
  assertEqual(pays(["under_watch"]), 110, "one adds a tenth");
  assertEqual(pays(["under_watch", "owed_favor"]), 120, "two add a fifth");
  assertEqual(pays(all), 124, "three add 30%, less Ill Repute's 5% of it");

  s.burdens = [...all];
  atReckoning(s, HUNDRED, 1000);
  assertEqual(settleAssessment(s, []), "passed", "a full purse passes");
  assertEqual(s.money, 850, "at a quarter more, then a fifth more");
  assertEqual(s.burdens.length, 3, "and every Burden stays");
  atReckoning(s, HUNDRED, 0);
  settleAssessment(s, []);
  assertEqual(s.burdens.length, 3, "a failure lays Under Watch only once");

  const temple = sailedState("exiled_minister");
  temple.money = 500;
  const port = chartOptions(temple)[0].port;
  temple.chart!.traits[port] = "temple";
  choosePortOfCall(temple, port, []);
  shedBurdenAtTemple(temple, "ill_repute", []);
  assertEqual(temple.burdens.length, 2, "a Temple still lifts one");
});

test("the Fallen Prince starts with four curios and gives one up for each pass", () => {
  const s = createInitialGameState(0, 20, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
    origin: "fallen_prince",
    seal: 7,
  });
  beginVoyage(s, ctx, []);
  assertEqual(new Set(s.curios).size, 4, "four different curios are aboard");
  assert(
    s.curios.every((c) => !s.curioDeck.includes(c)),
    "and none is left in the deck",
  );
  s.curiosSpent = [s.curios[3]];
  const held = s.curios.slice(0, 3);
  const deck = [...s.curioDeck];
  assertEqual(dealCurioOffer(s, []), true, "the court asks for one");
  assertEqual(s.phase, "curio_draft", "on the curio screen");
  assertArrayEqual(s.curioChoices, held, "from every working curio he holds");
  assertArrayEqual(s.curioDeck, deck, "and deals none from the deck");

  const saved = JSON.stringify(s);
  const reloaded = JSON.parse(saved) as GameState;
  normalizeHorizonFields(reloaded, { mode: "horizon", solo: true });
  assertEqual(JSON.stringify(reloaded), saved, "a reload asks the same");

  chooseCurio(s, deck[0], [], ctx);
  assertEqual(s.phase, "curio_draft", "nothing else will do");
  chooseCurio(s, held[1], [], ctx);
  assert(!s.curios.includes(held[1]), "the chosen one goes ashore");
  assertEqual(s.curios.length, 3, "and only that one");
  assertEqual(s.curioTribute, false, "the court is satisfied");
  assert(s.phase !== "curio_draft", "and the voyage goes on");

  const bare = sailedState("fallen_prince");
  bare.curios = [];
  assertEqual(dealCurioOffer(bare, []), false, "an empty hold gives nothing");
  assertEqual(bare.phase, "chart", "and is asked for nothing");

  const failed = sailedState("fallen_prince");
  atReckoning(failed, HUNDRED, 60);
  finishSettlement(failed, []);
  assertEqual(failed.curios.length, 4, "a failed Assessment takes no curio");
  assert(failed.phase !== "curio_draft", "and opens no tray");
});

test("the Fallen Prince finds four curios at any Renown a Daily Voyage meets", () => {
  for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const)
    for (let day = 0; day < 40; day++) {
      const hands = [1, 4, 20].map((renown) => {
        const s = createInitialGameState(0, renown, 0, difficulty, {
          mode: "horizon",
          solo: true,
          origin: "fallen_prince",
          dailyKey: "2027-01-01",
          seedBase: `prince:${day}`,
        });
        beginVoyage(s, { seedBase: `prince:${day}` }, []);
        assertEqual(s.curios.length, 4, `four at Renown ${renown}`);
        return s.curios.join();
      });
      assertEqual(new Set(hands).size, 1, "the same four for every captain");
    }
});

test("the Uncrowned Emperor chooses every demand, at a quarter more", () => {
  for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const) {
    const s = sailedState("uncrowned_emperor", difficulty);
    const plain = sailedState("free_trader", difficulty);
    assertEqual(
      JSON.stringify(s.assessments.map((a) => a.demand)),
      JSON.stringify(plain.assessments.map((a) => a.demand)),
      "the first demand is the one every captain would meet",
    );
    for (const a of s.assessments) {
      const other = a.terms?.other;
      assert(!!other, "a second is offered beside it");
      assert(other.kind !== a.demand.kind, "of another kind");
    }
    for (const choice of [0, 1] as const) {
      const g = structuredClone(s);
      const wanted = [g.assessments[0].demand, g.assessments[0].terms!.other!][
        choice
      ];
      const offered = termsOffered(g, g.assessments[0])[choice];
      choosePortOfCall(g, chartOptions(g)[0].port, []);
      const tiding = pendingTiding(g);
      if (tiding) {
        const free = tiding.choices.find((c) => canPay(g, tidingChoiceCost(c)));
        resolveTiding(g, ctx, free!.id, []);
      }
      setSail(g, []);
      assertEqual(g.phase, "chart", "the ship waits until one is chosen");
      assertEqual(chooseTerms(g, choice, []), true, "the choice is taken");
      assertEqual(chooseTerms(g, choice, []), false, "and only once");
      const a = g.assessments[0];
      assertEqual(
        JSON.stringify(a.demand),
        JSON.stringify(wanted),
        "it stands",
      );
      const due = scaledDemand(g, a);
      assertEqual(
        JSON.stringify(due),
        JSON.stringify(offered),
        "at the figure the card showed",
      );
      if (wanted.kind === "tribute")
        assertEqual(
          due.kind === "tribute" ? due.gold : 0,
          Math.ceil(wanted.gold * 1.25),
          "a quarter higher",
        );
      if (wanted.kind === "levy") {
        const there = structuredClone(g);
        there.currentRound = a.round;
        const levy = levyOrderFor(there);
        assertEqual(
          levy?.resources.map((r) => r.required).join(),
          due.kind === "levy"
            ? due.resources.map((r) => r.required).join()
            : "",
          "and the board asks for the raised Levy",
        );
      }
      setSail(g, []);
      assertEqual(g.phase, 5, "and the ship may sail");
      assertEqual(pendingTerms(g), undefined, "with nothing left to choose");
      const saved = JSON.stringify(g);
      const reloaded = JSON.parse(saved) as GameState;
      normalizeHorizonFields(reloaded, { mode: "horizon", solo: true });
      assertEqual(JSON.stringify(reloaded), saved, "a reload keeps the choice");
      if (g.assessments.length > 1) {
        g.currentRound = a.round + 1;
        a.result = "passed";
        startCharting(g, [], ctx);
        assertEqual(
          pendingTerms(g)?.leg,
          2,
          "the next leg opens with a choice of its own",
        );
      }
    }
  }
});

test("no Edict binds the Uncrowned Emperor", () => {
  for (const edict of EDICTS) {
    const s = sailedState("uncrowned_emperor");
    s.assessments[0].edict = edict.id;
    s.currentRound = s.assessments[0].round;
    assertEqual(activeEdict(s), null, `${edict.id} has no hold`);
    startBoonDrafting(s, []);
    assertEqual(s.boonChoices.length, 3, `${edict.id}: boons are drafted`);
  }
});

test("a damaged second demand costs the choice and nothing else", () => {
  for (const other of [7, "x", {}, { kind: "tribute" }, undefined]) {
    const s = sailedState("uncrowned_emperor");
    const stands = JSON.stringify(s.assessments[0].demand);
    s.assessments[0].terms = { other } as never;
    normalizeHorizonFields(s, { mode: "horizon", solo: true });
    assertEqual(JSON.stringify(s.assessments[0].demand), stands, "it stands");
    assertEqual(pendingTerms(s), undefined, "and nothing waits to be chosen");
  }
});

test("every origin survives a reload and joins a voyage under way once", () => {
  for (const o of ORIGINS) {
    const s = sailedState(o.id, "open_waters");
    const saved = JSON.stringify(s);
    const reloaded = JSON.parse(saved) as GameState;
    normalizeHorizonFields(reloaded, { mode: "horizon", solo: true });
    assertEqual(JSON.stringify(reloaded), saved, `${o.id}: a reload is exact`);

    for (const tier of ["fair_winds", "open_waters", "monsoon"] as const) {
      const phases = ["chart", 5, 1, "barter", "worker_mgmt", 2, 3, 4] as const;
      for (let round = 1; round <= difficultyConfig(tier).rounds; round++) {
        for (const phase of phases) {
          const where = `${o.id}, ${tier}, round ${round}, ${phase}`;
          const late = createInitialGameState(0, 20, 0, tier, {
            mode: "horizon",
            origin: o.id,
            seedBase: ctx.seedBase,
          });
          const funds = late.money + starts[o.id][1];
          snapToCheckpoint(late, ctx, round, String(phase), []);
          assertEqual(late.money, funds, `${where}: opening purse`);
          assertEqual(late.origin, o.id, `${where}: origin`);
          assertEqual(
            late.curios.length,
            o.id === "fallen_prince" ? 4 : 0,
            `${where}: heirlooms`,
          );
          assertEqual(
            late.burdens.length,
            o.id === "exiled_minister" ? 3 : 0,
            `${where}: Burdens`,
          );
          const saved = JSON.stringify(late);
          const resumed: GameState = JSON.parse(saved);
          normalizeHorizonFields(resumed, { mode: "horizon" });
          applyOrigin(resumed, [], ctx);
          assertEqual(
            JSON.stringify(resumed),
            saved,
            `${where}: stable on rejoin`,
          );
          if (o.id === "pilgrim") {
            assertEqual(resumed.phase, "curio_draft", `${where}: opening tray`);
            chooseCurio(resumed, resumed.curioChoices[0], [], ctx);
          }
          assertEqual(resumed.phase, phase, `${where}: ready for the room`);
        }
      }
    }
  }
});

test("the six Origin answers pay exactly once alongside the Twin Carp Casket", () => {
  for (const [id, story, answer, gold, rep] of [
    ["star_reader", "falling_star", "read_it", 30, 8],
    ["dragon_debtor", "dragon_messenger", "old_account", 25, 0],
    ["wind_keeper", "paper_kite_fleet", "lend_a_wind", 0, 20],
    ["exiled_minister", "petition_box", "draft_it", 15, 20],
    ["uncrowned_emperor", "the_qilin", "homage", 30, 20],
    ["fallen_prince", "last_heirloom", "show_face", 0, 0],
  ] as const) {
    for (const casket of [false, true]) {
      const g = forcedTiding(story, "monsoon");
      g.origin = id;
      g.renownLevel = 20;
      if (casket) g.curios.push("twin_carp_casket");
      const purse = g.money;
      assert(resolveTiding(g, ctx, answer, []), `${id}: own answer accepted`);
      assertEqual(g.money - purse, gold + (casket ? 12 : 0), `${id}: Gold`);
      assertEqual(g.score, rep, `${id}: Reputation`);
      assertEqual(
        g.curios.length,
        Number(casket) + Number(id === "fallen_prince"),
        `${id}: only the Prince wins a curio`,
      );
      const saved = JSON.stringify(g);
      const restored: GameState = JSON.parse(saved);
      normalizeHorizonFields(restored, { mode: "horizon" });
      assert(
        !resolveTiding(restored, ctx, answer, []),
        `${id}: already answered`,
      );
      assertEqual(JSON.stringify(restored), saved, `${id}: no repeated payout`);
    }
  }
});

test("a classic voyage knows none of the origins' rules", () => {
  for (const o of ORIGINS) {
    const s = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "classic",
      origin: o.id,
    });
    s.origin = o.id;
    const funds = s.money;
    beginVoyage(s, ctx, []);
    assertEqual(s.money, funds, `${o.id}: the purse is untouched`);
    assertEqual(s.curios.length + s.burdens.length, 0, `${o.id}: no loadout`);
    assertEqual(dragonKingDue(s), 0, `${o.id}: nothing is owed`);
    applyBoon(s, BOONS[0], []);
    s.phase = 4;
    skipUpgrade(s, [], ctx);
    assertEqual(s.windBoonId, null, `${o.id}: no boon lingers`);
    Object.assign(s, { phase: 4, shipLevel: 2, money: 500 });
    upgradeShip(s, []);
    assertEqual(s.shipLevel, 3, `${o.id}: the yard builds to level 3`);
  }
});

// The goods of a scaled Levy, in order, as "2+2+1".
function levySplit(d: AssessmentDemand): string {
  return d.kind === "levy" ? d.resources.map((r) => r.required).join("+") : "";
}

function templateLevy(leg: number): AssessmentDemand {
  const t = MANDATE_TEMPLATES[leg - 1];
  return {
    kind: "levy",
    port: t.port,
    resources: t.resources.map((r) => ({ ...r })),
    reward: 10,
  };
}

function featCount(d: AssessmentDemand): number {
  return d.kind === "feat" && d.feat === "orders" ? d.count : -1;
}

test("the Imperial Clerk's cut reaches every Levy and every Feat", () => {
  const clerk = originState("imperial_clerk");
  const levy = (leg: number) =>
    levySplit(scaledDemand(clerk, assessment(4, templateLevy(leg))));
  // 4+3 was the only Levy the old rounding ever cut; 2+1 and 2+2+2 were
  // left exactly as they were.
  assertEqual(levy(1), "3+3", "seven goods become six");
  assertEqual(levy(2), "1+1", "three goods become two");
  assertEqual(
    levy(3),
    "2+2+1",
    "six goods become five, in the template's proportions",
  );
  for (const [count, want] of [
    [3, 2],
    [4, 3],
    [5, 4],
  ]) {
    assertEqual(
      featCount(
        scaledDemand(
          clerk,
          assessment(4, { kind: "feat", feat: "orders", count }),
        ),
      ),
      want,
      `a Feat of ${count} orders asks ${want}`,
    );
  }
  const hold = scaledDemand(
    clerk,
    assessment(4, { kind: "feat", feat: "hold_gold", gold: 150 }),
  );
  assertEqual(
    hold.kind === "feat" && hold.feat === "hold_gold" ? hold.gold : -1,
    128,
    "a sum to hold is cut and rounded up to whole Gold",
  );

  // The Levy order on the trade board asks the cut figure too.
  const board = originState("imperial_clerk");
  board.currentRound = 4;
  board.assessments = [assessment(4, templateLevy(3))];
  const order = levyOrderFor(board);
  assertEqual(order?.totalItems, 5, "the board's Levy asks five goods");
});

test("every Assessment modifier moves a Levy and a Feat by at least one", () => {
  const modifiers: [string, (s: GameState) => void, number][] = [
    ["the Imperial Clerk", (s) => (s.origin = "imperial_clerk"), -1],
    ["the Imperial Writ", (s) => (s.curios = ["imperial_writ"]), -1],
    ["Higher Tribute", (s) => (s.seal = 2), 1],
    ["Owed a Favor", (s) => (s.burdens = ["owed_favor"]), 1],
    ["Under Watch", (s) => (s.burdens = ["under_watch"]), 1],
  ];
  const total = (d: AssessmentDemand) =>
    d.kind === "levy" ? d.resources.reduce((n, r) => n + r.required, 0) : -1;
  for (const [name, apply, sign] of modifiers) {
    const s = horizonState("open_waters", 4, false);
    apply(s);
    for (const leg of [1, 2, 3]) {
      const base = templateLevy(leg);
      const scaled = scaledDemand(s, assessment(4, base));
      const moved = total(scaled) - total(base);
      assert(
        sign < 0 ? moved < 0 : moved > 0,
        `${name} moves the leg ${leg} Levy (${levySplit(base)} to ${levySplit(scaled)})`,
      );
      assert(
        scaled.kind === "levy" &&
          scaled.resources.every((r) => r.required >= 1) &&
          scaled.resources.map((r) => r.type).join() ===
            (base.kind === "levy" ? base.resources : [])
              .map((r) => r.type)
              .join(),
        `${name} keeps every good of the leg ${leg} Levy, at least one each`,
      );
    }
    for (const count of [3, 4, 5]) {
      const n = featCount(
        scaledDemand(s, assessment(4, { kind: "feat", feat: "orders", count })),
      );
      assert(
        sign < 0 ? n < count : n > count,
        `${name} moves a Feat of ${count} orders (to ${n})`,
      );
    }
  }
  // Each figure is as close to the stated share as whole goods allow:
  // 20% off seven goods is 5.6, so six; 25% on six goods is 7.5, so eight.
  const writ = horizonState("open_waters", 4, false);
  writ.curios = ["imperial_writ"];
  assertEqual(
    levySplit(scaledDemand(writ, assessment(4, templateLevy(1)))),
    "3+3",
    "the Writ asks six of seven goods",
  );
  const watched = horizonState("open_waters", 4, false);
  watched.burdens = ["under_watch"];
  assertEqual(
    levySplit(scaledDemand(watched, assessment(4, templateLevy(3)))),
    "3+3+2",
    "Under Watch asks eight of six goods",
  );
});

test("modifiers that nearly cancel out round where they land", () => {
  // The Clerk under Higher Tribute: 0.85 x 1.15 is about 2% off, too little
  // to take a whole good or order from a handful.
  const s = originState("imperial_clerk");
  s.seal = 2;
  assertEqual(
    levySplit(scaledDemand(s, assessment(4, templateLevy(3)))),
    "2+2+2",
    "the Levy stands",
  );
  assertEqual(
    featCount(
      scaledDemand(
        s,
        assessment(4, { kind: "feat", feat: "orders", count: 3 }),
      ),
    ),
    3,
    "the Feat stands",
  );
  const tribute = scaledDemand(
    s,
    assessment(4, { kind: "tribute", gold: 100 }),
  );
  assertEqual(
    tribute.kind === "tribute" ? tribute.gold : -1,
    98,
    "while Gold still shows the small cut",
  );
  // Under Watch and the Writ cancel exactly, so the demand is the template.
  const even = horizonState("open_waters", 4, false);
  even.burdens = ["under_watch"];
  even.curios = ["imperial_writ"];
  const levy = templateLevy(2);
  assertEqual(
    scaledDemand(even, assessment(4, levy)),
    levy,
    "a scale of exactly one leaves the demand untouched",
  );
});

test("the Pilgrim reads the odds of every draw inside a Tiding", () => {
  const choice = (story: string, id: string) =>
    tidingById(story)!.choices.find((c) => c.id === id)!;

  // A haul from a pool names each good's even share.
  const junk = choice("drifted_junk", "board_her");
  assert(
    describeTidingChoice(junk, true).includes(
      "gain 3 of Hemp, Silk or Tea (1/3 each)",
    ),
    "the haul names each good's share",
  );
  assert(
    describeTidingChoice(junk, true, "zh").includes(
      "获得 3 件（麻布、丝绸、茶叶之一，各占1/3）",
    ),
    "in Chinese too",
  );
  assert(
    !describeTidingChoice(junk).includes("%"),
    "everyone else still reads odds words",
  );

  // A loss names what it can take from this very hold.
  const s = originState("pilgrim");
  s.inventory = { ...s.inventory, Hemp: 0, Silk: 3, Tea: 1 };
  const squall = choice("squall_line", "run_through");
  const read = () => describeTidingChoice(squall, true, "en", tidingDraws(s));
  assert(
    read().includes(
      "lose up to 2 pieces of Hemp, Silk or Tea from your hold, each drawn evenly from what is still aboard (now Silk or Tea, 50% each)",
    ),
    "the loss names the goods aboard and their shares",
  );
  assert(
    describeTidingChoice(squall, true, "zh", tidingDraws(s)).includes(
      "（当前丝绸、茶叶各占50%）",
    ),
    "in Chinese too",
  );
  s.inventory.Tea = 0;
  assert(read().includes("(now only Silk)"), "one good aboard is named alone");
  s.inventory.Silk = 0;
  assert(read().includes("(none aboard now)"), "an empty hold says so");

  // A won curio names how many it is drawn from, the engine's own pool.
  const broker = choice("jade_broker", "buy");
  const open = tidingDraws(s).curios;
  assert(open > 1, "a fresh voyage has curios left to win");
  assert(
    describeTidingChoice(broker, true, "en", tidingDraws(s)).includes(
      `a Jade Curio (one of ${open} left to win, ${100 % open === 0 ? `${100 / open}%` : `1/${open}`} each)`,
    ),
    "the curio names its pool and each piece's share",
  );
  s.curios = CURIOS.map((c) => c.id);
  assertEqual(tidingDraws(s).curios, 0, "a full shelf leaves none to win");
  assert(
    describeTidingChoice(broker, true, "en", tidingDraws(s)).includes(
      "a Jade Curio (none left to win)",
    ),
    "and the card says so",
  );

  // A rite names the Burden it lifts: the oldest, even one laid a moment
  // earlier by the same outcome.
  s.burdens = ["ill_repute", "under_watch"];
  const give = choice("temple_procession", "give");
  assert(
    describeTidingChoice(give, true, "en", tidingDraws(s)).includes(
      "lift one Burden you carry (your oldest, Ill Repute)",
    ),
    "the rite names the oldest Burden",
  );
  assert(
    describeTidingChoice(give, true, "zh", tidingDraws(s)).includes(
      "卸下一重负担（最早的「名声不佳」）",
    ),
    "in Chinese too",
  );
  s.burdens = [];
  const laidThenLifted = {
    id: "audit",
    label: "Audit",
    outcomes: [
      {
        weight: 1,
        text: "Audit.",
        effects: [
          { kind: "burden" as const, burden: "owed_favor" },
          { kind: "lift_one_burden" as const },
        ],
      },
    ],
  };
  assert(
    describeTidingChoice(laidThenLifted, true, "en", tidingDraws(s)).includes(
      "(your oldest, Owed a Favor)",
    ),
    "a Burden laid by the same outcome is the one lifted",
  );
});

test("every captain reads a loss of goods as the engine takes it", () => {
  const loss = describeTidingEffect({
    kind: "lose_goods",
    pool: ["Hemp", "Silk", "Tea"],
    qty: 2,
  });
  assertEqual(
    loss,
    "lose up to 2 pieces of Hemp, Silk or Tea from your hold, at random",
    "a loss is up to its count, drawn at random, and can be a mix",
  );
  assertEqual(
    describeTidingEffect(
      { kind: "lose_goods", pool: ["Hemp", "Silk", "Tea"], qty: 2 },
      "zh",
    ),
    "从舱中的麻布、丝绸、茶叶里随机失去至多 2 件",
    "in Chinese too",
  );
  assertEqual(
    describeTidingEffect({ kind: "goods", pool: ["Pearls"], qty: 4 }),
    "gain 4 Pearls",
    "a single good is named plainly",
  );
  assertEqual(
    describeTidingEffect({ kind: "goods", pool: ["Silk"], qty: 1 }, "zh"),
    "获得 1 件丝绸",
    "without a one of for a single good",
  );

  // The mix the card promises is what the engine does.
  const s = forcedTiding("squall_line", "fair_winds");
  s.inventory = { ...s.inventory, Hemp: 0, Silk: 1, Tea: 1 };
  const story = tidingById("squall_line")!;
  const saved = story.choices;
  try {
    story.choices = [
      {
        id: "audit",
        label: "Audit",
        outcomes: [
          {
            weight: 1,
            text: "Audit.",
            effects: [
              { kind: "lose_goods", pool: ["Hemp", "Silk", "Tea"], qty: 2 },
            ],
          },
        ],
      },
    ];
    assert(resolveTiding(s, ctx, "audit", []), "the loss resolves");
  } finally {
    story.choices = saved;
  }
  assertEqual(s.inventory.Silk, 0, "one Silk is taken");
  assertEqual(s.inventory.Tea, 0, "and one Tea, a mix of two goods");
});

test("a Tiding's fine on an empty purse says there was nothing to lose", () => {
  const story = tidingById("squall_line")!;
  const saved = story.choices;
  const fined = (gold: number) => {
    const s = forcedTiding("squall_line", "fair_winds");
    s.money = gold;
    const logs: LogLine[] = [];
    story.choices = [
      {
        id: "audit",
        label: "Audit",
        outcomes: [
          {
            weight: 1,
            text: "Audit.",
            effects: [{ kind: "gold", amount: -15 }],
          },
        ],
      },
    ];
    try {
      assert(resolveTiding(s, ctx, "audit", logs), "the fine resolves");
    } finally {
      story.choices = saved;
    }
    return { money: s.money, keys: logs.map((l) => l.key) };
  };
  const rich = fined(100);
  assertEqual(rich.money, 85, "a full purse pays it all");
  assert(rich.keys.includes("tiding.lostGold"), "and the ledger says so");
  const empty = fined(0);
  assertEqual(empty.money, 0, "an empty purse stays at zero");
  assert(
    empty.keys.includes("tiding.noGoldToLose") &&
      !empty.keys.includes("tiding.lostGold"),
    "and the ledger never says zero Gold was lost",
  );
});

test("a Tiding's Reputation adds what it says, even to a captain below zero", () => {
  const story = tidingById("squall_line")!;
  const saved = story.choices;
  const told = (score: number, amount: number) => {
    const s = forcedTiding("squall_line", "fair_winds");
    s.score = score;
    story.choices = [
      {
        id: "talk",
        label: "Talk",
        outcomes: [
          {
            weight: 1,
            text: "Talk.",
            effects: [{ kind: "reputation", amount }],
          },
        ],
      },
    ];
    try {
      assert(resolveTiding(s, ctx, "talk", []), "the story resolves");
    } finally {
      story.choices = saved;
    }
    return s.score;
  };
  assertEqual(told(-30, 10), -20, "a gain below zero adds 10, not 30");
  assertEqual(told(-3, 10), 7, "and carries on past zero");
  assertEqual(told(20, 10), 30, "a plain gain");
  assertEqual(told(20, -5), 15, "a plain loss");
  assertEqual(told(3, -5), 0, "a loss stops at zero");
  assertEqual(told(-10, -5), -10, "and never lifts a captain below it");
});

test("a Pilgrim who joins a voyage under way still makes the opening choice", () => {
  const cases: [number, string, GameState["phase"]][] = [
    [1, "chart", "chart"],
    [2, "chart", "chart"],
    [2, "5", 5],
    [3, "2", 2],
  ];
  for (const [round, checkpoint, phase] of cases) {
    const where = `round ${round}, phase ${checkpoint}`;
    const s = originState("pilgrim", 8, "open_waters");
    const funds = s.money;
    showWelcome(s, []);
    snapToCheckpoint(s, ctx, round, checkpoint, []);
    assertEqual(s.money, funds - 30, `${where}: the origin's cost is paid`);
    assertEqual(s.phase, "curio_draft", `${where}: the choice opens first`);
    assertEqual(
      s.curioChoices.length,
      PILGRIM_CURIO_CHOICES,
      `${where}: both pieces are laid out`,
    );
    assertEqual(
      s.originDraftResume,
      phase,
      `${where}: the room's phase waits behind it`,
    );
    const orders = phase === 2 ? 6 : 0;
    const pick = s.curioChoices[0];
    chooseCurio(s, pick, [], ctx);
    assertEqual(s.phase, phase, `${where}: the choice leads back to the room`);
    assert(s.curios.includes(pick), `${where}: the chosen piece comes aboard`);
    assertEqual(s.originCurioDraft, false, `${where}: the choice is over`);
    assertEqual(s.originDraftResume, null, `${where}: nothing is left of it`);
    assertEqual(
      s.customerCards.length,
      orders,
      `${where}: the trade board has exactly one deal`,
    );
  }
});

test("a late Pilgrim's chosen curio affects the first board, even after reload", () => {
  for (const [seed, round, phase, curio] of [
    [2, 1, 5, "incense_clock"],
    [10, 1, 2, "teahouse_token"],
    [49, 4, 2, "imperial_writ"],
  ] as const) {
    const ctx = { seedBase: `pilgrim-${seed}` };
    const g = createInitialGameState(0, 20, 0, "open_waters", {
      mode: "horizon",
      origin: "pilgrim",
      seedBase: ctx.seedBase,
    });
    const logs: LogLine[] = [];
    snapToCheckpoint(g, ctx, round, String(phase), logs);
    assert(g.curioChoices.includes(curio), `the seed offers ${curio}`);
    const resumed: GameState = JSON.parse(JSON.stringify(g));
    normalizeHorizonFields(resumed, { mode: "horizon" });
    chooseCurio(resumed, curio, logs, ctx);
    assertEqual(resumed.phase, phase, "returns to the room");
    if (curio === "incense_clock") {
      assertEqual(
        resumed.boonChoices.length,
        4,
        "four boons with Incense Clock",
      );
    } else if (curio === "teahouse_token") {
      assertEqual(resumed.customerCards.length, 7, "six buyers plus the Token");
    } else {
      const levy = resumed.customerCards.find((c) => c.isLevy);
      assertEqual(levy?.totalItems, 6, "Writ reduces 7 goods by 20%, rounded");
      assertArrayEqual(
        levy!.resources.map((r) => `${r.type}:${r.required}`),
        ["Hemp:3", "Silk:3"],
        "the order charges the discounted Levy",
      );
    }
    const key = phase === 5 ? "boons.compass" : "trade.header";
    assertEqual(logs.filter((l) => l.key === key).length, 1, "dealt once");
    const before = JSON.stringify(resumed);
    chooseCurio(resumed, curio, logs, ctx);
    assertEqual(
      JSON.stringify(resumed),
      before,
      "a repeated choice changes nothing",
    );
  }
});

test("an Assessment's curio choice always leads to the Shipyard", () => {
  const s = originState("pilgrim", 8, "open_waters");
  // What the old late join path left behind.
  s.originApplied = true;
  s.originCurioDraft = true;
  s.originDraftResume = "chart";
  s.currentRound = 4;
  s.curioDeck = CURIOS.slice(0, 5).map((c) => c.id);
  assert(dealCurioOffer(s, []), "the Assessment's tray is dealt");
  assertEqual(s.originCurioDraft, false, "the tray is not the Pilgrim's");
  assertEqual(s.originDraftResume, null, "and nothing points back");
  chooseCurio(s, s.curioChoices[0], [], ctx);
  assertEqual(s.phase, 4, "the choice leads to the Shipyard");
  assertEqual(s.currentRound, 4, "within the same round");
});

test("a save that lost the Pilgrim's opening choice gets it back on load", () => {
  const offered = [CURIOS[0].id, CURIOS[1].id];
  const broken = originState("pilgrim", 8, "open_waters");
  broken.originApplied = true;
  broken.originCurioDraft = true;
  broken.curioChoices = [...offered];
  startPhase2(broken, ctx, []);
  const alreadyDealt = JSON.stringify(broken.customerCards);
  normalizeHorizonFields(broken, { mode: "horizon", solo: true });
  assertEqual(
    broken.phase as GameState["phase"],
    "curio_draft",
    "the choice is opened again",
  );
  assertEqual(broken.originDraftResume, 2, "and leads back to the trade phase");
  chooseCurio(broken, offered[1], [], ctx);
  assertEqual(broken.phase, 2, "the captain is back where they were");
  assertEqual(
    JSON.stringify(broken.customerCards),
    alreadyDealt,
    "the existing board is preserved",
  );
  assert(broken.curios.includes(offered[1]), "with the piece aboard");

  const empty = originState("pilgrim", 8, "open_waters");
  empty.originCurioDraft = true;
  empty.curioChoices = [];
  empty.phase = 2;
  normalizeHorizonFields(empty, { mode: "horizon", solo: true });
  assertEqual(empty.phase, 2, "with nothing to offer the phase stands");
  assertEqual(empty.originCurioDraft, false, "and the stale flag is cleared");

  const classic = createInitialGameState(0, 1, 0, "fair_winds");
  (classic as unknown as Record<string, unknown>).originCurioDraft = true;
  classic.curioChoices = [...offered];
  classic.phase = 2;
  normalizeHorizonFields(classic, { mode: "classic", solo: false });
  assertEqual(classic.phase, 2, "a classic voyage is never moved");
  assertEqual(classic.originCurioDraft, false, "and carries no origin state");

  const odd = originState("pilgrim", 8, "open_waters");
  (odd as unknown as Record<string, unknown>).originDraftResume = "endgame";
  normalizeHorizonFields(odd, { mode: "horizon", solo: true });
  assertEqual(
    odd.originDraftResume,
    null,
    "an ended voyage is no place to return",
  );
});

test("a restart keeps the captain's origin for the next voyage", () => {
  const s = originState("imperial_clerk");
  beginVoyage(s, ctx, []);
  restartGame(s, [], 0, 8, 1, "fair_winds", { mode: "horizon", solo: true });
  assertEqual(s.origin, "imperial_clerk", "the origin survives the restart");
  assertEqual(s.originApplied, false, "and waits to be applied anew");
  const funds = s.money;
  beginVoyage(s, ctx, []);
  assertEqual(s.money, funds - 20, "the next voyage pays its cost again");
});

test("a reload keeps a Horizon origin and drops it from a classic save", () => {
  const s = originState("pilgrim");
  beginVoyage(s, ctx, []);
  const saved = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(saved, { mode: "horizon", solo: true });
  assertEqual(saved.origin, "pilgrim", "the origin survives the reload");
  assertEqual(saved.originApplied, true, "with its loadout still applied");
  assertEqual(saved.originCurioDraft, true, "and the open draft intact");

  const damaged = JSON.parse(JSON.stringify(s)) as GameState;
  (damaged as unknown as { origin: string }).origin = "nonsense";
  normalizeHorizonFields(damaged, { mode: "horizon", solo: true });
  assertEqual(
    damaged.origin,
    "free_trader",
    "an unknown origin heals to the Free Trader",
  );

  const classic = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(classic, { mode: "classic", solo: false });
  assertEqual(classic.origin, null, "a classic save holds no origin");
  assertEqual(classic.originApplied, false, "and nothing applied");
  assertEqual(classic.originCurioDraft, false, "and no opening draft");
});

test("a classic voyage ignores every origin rule", () => {
  const s = createInitialGameState(0, 8, 0, "fair_winds", {
    mode: "classic",
    origin: "pilgrim",
  });
  assertEqual(s.origin, null, "a classic state never carries an origin");
  const funds = s.money;
  applyOrigin(s, []);
  assertEqual(s.originApplied, false, "applyOrigin is a no op on classic");
  assertEqual(s.money, funds, "and pays nothing");
  beginVoyage(s, ctx, []);
  assertEqual(s.phase, 5, "the classic voyage opens on the boons");
  assertEqual(s.originApplied, false, "still no origin applied");

  const forced = createInitialGameState(0, 8, 0, "fair_winds");
  forced.origin = "smuggler";
  forced.phase = 5;
  const plain = createInitialGameState(0, 8, 0, "fair_winds");
  plain.phase = 5;
  assertEqual(raidChance(forced), raidChance(plain), "no smuggler raid bump");
  assertEqual(
    rumorUnitCost(forced),
    forced.intelCost,
    "no smuggler rumor price",
  );
  assertEqual(boonRerollCost(forced), 10, "no free reroll");
  assertEqual(demandScale(forced), 1, "no clerk discount");
  assertEqual(
    templeShedCost(forced),
    TEMPLE_SHED_COST[0],
    "no free temple rite",
  );
  assertEqual(moduleDraftSize(forced), 3, "no fourth module choice");
  forced.origin = "shipwrights_daughter";
  assertEqual(
    shipUpgradePrice(forced),
    shipUpgradePrice(plain),
    "no shipyard discount",
  );
  forced.origin = "silk_heiress";
  forced.equippedModules = [
    {
      id: "loom_a",
      name: "Loom Test Piece",
      icon: "🧵",
      desc: "",
      line: "loom",
    },
  ];
  assertEqual(lineLit(forced, "loom", 2), false, "no early Loom threshold");
});

// Jade Seals
suite("Jade Seals stack their rules");

test("every seal in force stacks the rules below it", () => {
  const expectedFor = (level: number) => ({
    maintenance: level >= 1 ? 3 : 0,
    demand: level >= 2 ? 1.15 : 1,
    orders: level >= 3 ? 1 : 0,
    reroll: level >= 4 ? 20 : 0,
    raid: level >= 5 ? 0.05 : 0,
    gold: level >= 6 ? 20 : 0,
    curio: level >= 7 ? 2 : 3,
    double: level >= 8,
  });
  for (let level = 0; level <= MAX_SEAL; level++) {
    const expected = expectedFor(level);
    assertEqual(
      sealMaintenanceSurcharge(level),
      expected.maintenance,
      `seal ${level}: maintenance`,
    );
    assertClose(
      sealDemandMultiplier(level),
      expected.demand,
      1e-9,
      `seal ${level}: demand`,
    );
    assertEqual(
      sealOrderPenalty(level),
      expected.orders,
      `seal ${level}: order penalty`,
    );
    assertEqual(
      sealBoonRerollCost(level),
      expected.reroll,
      `seal ${level}: reroll price`,
    );
    assertClose(
      sealRaidBonus(level),
      expected.raid,
      1e-9,
      `seal ${level}: raid odds`,
    );
    assertEqual(
      sealStartingGoldPenalty(level),
      expected.gold,
      `seal ${level}: starting Gold`,
    );
    assertEqual(
      sealCurioOfferSize(level),
      expected.curio,
      `seal ${level}: curio offer`,
    );
    assertEqual(
      sealDoubleFinalRaid(level),
      expected.double,
      `seal ${level}: second final raid`,
    );
    assertClose(
      sealRenownMultiplier(level),
      1 + level * 0.1,
      1e-9,
      `seal ${level}: Renown`,
    );
  }
  assertEqual(SEALS.length, MAX_SEAL, "the catalogue holds every seal");
  SEALS.forEach((seal, i) => {
    assertEqual(seal.level, i + 1, "the catalogue is numbered in order");
  });
});

test("seal numbers and the ladder clamp safely", () => {
  assertEqual(normalizeSeal(-3), 0, "a negative seal is no seal");
  assertEqual(normalizeSeal(3.9), 3, "a fractional seal floors");
  assertEqual(normalizeSeal(99), MAX_SEAL, "a seal caps at eight");
  assertEqual(
    normalizeSeal("4" as unknown as number),
    0,
    "a string is not a seal",
  );
  assertEqual(sealRoman(0), "0", "no seal prints its zero");
  assertEqual(sealRoman(3), "III", "three prints as III");
  assertEqual(sealRoman(8), "VIII", "eight prints as VIII");
  assertEqual(sealByLevel(0), null, "no seal has no entry");
  assertEqual(
    sealByLevel(3)?.name,
    "The Thin Ledger",
    "the third seal is named",
  );
  assertEqual(
    sealByLevel(99)?.level,
    MAX_SEAL,
    "an oversized level reads as the last seal",
  );
  assertEqual(highestSealUnlocked(0), 1, "a first voyage opens Seal I");
  assertEqual(highestSealUnlocked(1), 2, "Seal I opens Seal II");
  assertEqual(highestSealUnlocked(7), 8, "Seal VII opens Seal VIII");
  assertEqual(highestSealUnlocked(8), 8, "Seal VIII opens nothing further");
  assertEqual(
    highestSealUnlocked(Number.NaN),
    1,
    "a damaged record still opens Seal I",
  );
});

test("a sealed voyage starts poorer and pays the Emperor's Due", () => {
  const cfg = difficultyConfig("fair_winds");
  const plain = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
  });
  const sealed = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
    seal: 6,
  });
  assertEqual(
    plain.money,
    cfg.startingGold,
    "an unsealed voyage keeps its stake",
  );
  assertEqual(
    sealed.money,
    cfg.startingGold - 20,
    "the Lean Purse takes twenty",
  );
  assertEqual(plain.fixedCost, cfg.maintenance, "unsealed upkeep is unchanged");
  assertEqual(
    sealed.fixedCost,
    cfg.maintenance + 3,
    "a seal adds three to the quoted upkeep",
  );
  assertEqual(
    maintenanceDue(sealed),
    cfg.maintenance + 3,
    "the bill charges the same sealed figure",
  );
  assertEqual(
    renownStartingGoldBonus(8),
    21,
    "the classic Renown purse is unchanged",
  );
  const classicVeteran = createInitialGameState(30, 8, 0, "fair_winds");
  assertEqual(
    classicVeteran.money,
    cfg.startingGold + 30,
    "a classic voyage still pays the Renown bonus",
  );
  const horizonVeteran = createInitialGameState(30, 8, 0, "fair_winds", {
    mode: "horizon",
  });
  assertEqual(
    horizonVeteran.money,
    cfg.startingGold,
    "a Horizon veteran opens on the same purse as a first timer",
  );
});

test("the Thin Ledger deals one fewer trade order", () => {
  const plain = horizonState();
  const sealed = horizonState();
  sealed.seal = 3;
  startPhase2(plain, ctx, []);
  startPhase2(sealed, ctx, []);
  assertEqual(
    plain.customerCards.length,
    marketCountsFor(plain, 1).order,
    "the unsealed board keeps its full count",
  );
  assertEqual(
    sealed.customerCards.length,
    marketCountsFor(sealed, 1).order - 1,
    "the sealed board deals one fewer",
  );
});

test("a Costly Whim prices every reroll at twenty", () => {
  const sealed = horizonState();
  sealed.seal = 4;
  sealed.origin = "free_trader";
  sealed.originRerollLeg = 0;
  assertEqual(boonRerollCost(sealed), 20, "the seal overrides the free reroll");
  const free = horizonState();
  free.origin = "free_trader";
  free.originRerollLeg = 0;
  assertEqual(boonRerollCost(free), 0, "an unsealed Free Trader keeps it free");
});

test("Higher Tribute raises the demand the assessor checks", () => {
  const s = horizonState();
  s.seal = 2;
  assertClose(demandScale(s), 1.15, 1e-9, "the demand scale is fifteen up");
  const tribute = scaledDemand(
    s,
    assessment(1, { kind: "tribute", gold: 100 }),
  );
  assert(tribute.kind === "tribute", "the tribute stays a tribute");
  assertEqual(tribute.gold, 115, "one hundred Gold becomes one fifteen");
  const feat = scaledDemand(
    s,
    assessment(1, { kind: "feat", feat: "orders", count: 4 }),
  );
  assert(feat.kind === "feat", "the feat stays a feat");
  assert(feat.feat === "orders", "the feat counts orders");
  assertEqual(feat.count, 5, "four orders become five");
});

test("the Narrow Choice offers two curios", () => {
  const plain = horizonState("monsoon");
  plain.curioDeck = CURIOS.slice(0, 5).map((c) => c.id);
  assert(dealCurioOffer(plain, []), "the unsealed offer deals");
  assertEqual(plain.curioChoices.length, 3, "three curios are offered");
  assertEqual(plain.curioDeck.length, 2, "two remain in the deck");
  const sealed = horizonState("monsoon");
  sealed.seal = 7;
  sealed.curioDeck = CURIOS.slice(0, 5).map((c) => c.id);
  assert(dealCurioOffer(sealed, []), "the sealed offer deals");
  assertEqual(sealed.curioChoices.length, 2, "two curios are offered");
  assertEqual(sealed.curioDeck.length, 3, "three remain in the deck");
});

test("Restless Waters adds five points of raid odds", () => {
  const plain = horizonState("fair_winds", 2);
  const sealed = horizonState("fair_winds", 2);
  sealed.seal = 5;
  assertClose(
    raidChance(sealed) - raidChance(plain),
    0.05,
    1e-9,
    "the fifth seal adds five points",
  );
});

test("Twice Woken only rerolls in the final leg", () => {
  let secondHitSeed = -1;
  for (let seed = 0; seed < 600 && secondHitSeed < 0; seed++) {
    const s = horizonState("fair_winds", 8);
    s.seedBase = `double-raid:${seed}`;
    s.seal = 8;
    s.money = 100;
    const logs: LogLine[] = [];
    s.phase = 3;
    resolvePirateAttack(s, logs);
    if (english(logs).some((l) => l.includes("second sail")))
      secondHitSeed = seed;
  }
  assert(secondHitSeed >= 0, "the final leg found a second sail");

  const sealed = horizonState("fair_winds", 8);
  sealed.seedBase = `double-raid:${secondHitSeed}`;
  sealed.seal = 8;
  sealed.money = 100;
  const sealedLogs: LogLine[] = [];
  sealed.phase = 3;
  resolvePirateAttack(sealed, sealedLogs);
  assertEqual(sealed.money, 0, "the second sail takes the hold");
  assert(
    english(sealedLogs).some((l) => l.includes("second sail")),
    "the ledger names the second sail",
  );

  const seventh = horizonState("fair_winds", 8);
  seventh.seedBase = `double-raid:${secondHitSeed}`;
  seventh.seal = 7;
  seventh.money = 100;
  const seventhLogs: LogLine[] = [];
  seventh.phase = 3;
  resolvePirateAttack(seventh, seventhLogs);
  assertEqual(seventh.money, 100, "Seal VII has no second roll");
  assert(
    !english(seventhLogs).some((l) => l.includes("second sail")),
    "and no second sail is written",
  );

  let nonFinalSecond = false;
  for (let seed = 0; seed < 120; seed++) {
    const early = horizonState("fair_winds", 1);
    early.seedBase = `double-raid-early:${seed}`;
    early.seal = 8;
    early.money = 100;
    const logs: LogLine[] = [];
    early.phase = 3;
    resolvePirateAttack(early, logs);
    if (english(logs).some((l) => l.includes("second sail")))
      nonFinalSecond = true;
  }
  assert(!nonFinalSecond, "no second sail outside the final leg");

  let midFinalLegSecond = false;
  for (let seed = 0; seed < 600 && !midFinalLegSecond; seed++) {
    const mid = horizonState("fair_winds", 5);
    mid.seedBase = `double-raid-mid:${seed}`;
    mid.seal = 8;
    mid.money = 100;
    const logs: LogLine[] = [];
    mid.phase = 3;
    resolvePirateAttack(mid, logs);
    if (english(logs).some((l) => l.includes("second sail")))
      midFinalLegSecond = true;
  }
  assert(midFinalLegSecond, "the whole final leg opens the second roll");

  let finalAssessmentSecond = false;
  for (let seed = 0; seed < 600 && !finalAssessmentSecond; seed++) {
    const s = horizonState("fair_winds", 3);
    s.seedBase = `double-raid-assessment:${seed}`;
    s.seal = 8;
    s.money = 100;
    s.assessments = [
      assessment(3, { kind: "tribute", gold: 0 }, { final: true }),
    ];
    const logs: LogLine[] = [];
    s.phase = 3;
    resolvePirateAttack(s, logs);
    if (english(logs).some((l) => l.includes("second sail"))) {
      finalAssessmentSecond = true;
    }
  }
  assert(
    finalAssessmentSecond,
    "a final Assessment opens the second roll before the last round",
  );
});

test("Twice Woken shows the odds of both looks, and only in the final leg", () => {
  const at = (round: number, seal: number) => {
    const s = horizonState("open_waters", round);
    s.seal = seal;
    return s;
  };
  for (let round = 1; round <= 12; round++) {
    const final = round > 8;
    const s = at(round, 8);
    const once = raidChance(s);
    assertEqual(raidsTwice(s), final, `round ${round}: a second look`);
    assertEqual(
      Math.round(raidRisk(s) * 1e6),
      Math.round((final ? once + (1 - once) * once : once) * 1e6),
      `round ${round}: the risk shown`,
    );
    assertEqual(
      raidRisk(at(round, 7)),
      raidChance(at(round, 7)),
      `round ${round}: one look under Seal VII`,
    );
  }
  const safe = at(12, 8);
  safe.portOfCall = "Quanzhou Port";
  safe.chart = {
    leg: 3,
    rounds: [12],
    columns: [[{ port: "Quanzhou Port", leads: [] }]],
    traits: { "Quanzhou Port": "divine_wind" },
  };
  assertEqual(raidRisk(safe), 0, "two looks at no odds are still no odds");
  let raids = 0;
  const tries = 4000;
  for (let i = 0; i < tries; i++) {
    const s = at(12, 8);
    s.seedBase = `both-looks:${i}`;
    s.money = 100;
    s.phase = 3;
    resolvePirateAttack(s, []);
    if (s.money < 100) raids++;
  }
  assert(
    Math.abs(raids / tries - raidRisk(at(12, 8))) < 0.04,
    `raids come as often as shown: ${raids} of ${tries}`,
  );
});

test("sealed upkeep, Burdens and the Writ settle at exact affordability and one Gold short", () => {
  const origins = ["free_trader", "imperial_clerk", "exiled_minister"] as const;
  const burdens = ["under_watch", "owed_favor", "ill_repute"];
  // Engine states at the first Tribute, including every Burden subset.
  // Work in integer twentieths and round up only after all five factors.
  for (const [tier, round, upkeep, base] of [
    ["fair_winds", 4, 15, 45],
    ["open_waters", 4, 18, 70],
    ["monsoon", 6, 22, 90],
  ] as const)
    for (let seal = 0; seal <= 8; seal++)
      for (const origin of origins)
        for (let mask = 0; mask < 8; mask++)
          for (const writ of [false, true]) {
            const carried = burdens.filter((_, i) => mask & (1 << i));
            const factors =
              (seal >= 2 ? 23 : 20) *
              (origin === "imperial_clerk" ? 17 : 20) *
              (mask & 1 ? 25 : 20) *
              (mask & 2 ? 24 : 20) *
              (writ ? 16 : 20);
            const due = Math.ceil((base * factors) / 20 ** 5);
            const bill = upkeep + (seal >= 1 ? 3 : 0);
            for (const short of [0, 1]) {
              const label = `${tier} Seal ${seal} ${origin} Burdens ${mask} Writ ${writ} short ${short}`;
              const room = { mode: "horizon", seal, origin } as const;
              const s = createInitialGameState(0, 20, 0, tier, room);
              s.currentRound = round;
              s.phase = 3;
              s.pirateAttackResolved = true;
              s.assessments = [
                assessment(round, { kind: "tribute", gold: base }),
              ];
              s.curios = writ ? ["imperial_writ"] : [];
              s.burdens = [...carried];
              s.money = due + bill - short;
              const verdict = short ? "failed" : "passed";
              assertEqual(maintenanceDue(s), bill, label);
              assertEqual(assessmentGoldNeeded(s), due, label);
              assertEqual(assessmentPreview(s, bill).verdict, verdict, label);
              finishSettlement(s, []);
              const saved = JSON.parse(JSON.stringify(s)) as GameState;
              normalizeHorizonFields(saved, room);
              assertEqual(saved.money, short ? due - 1 : 0, label);
              assertEqual(saved.assessments[0].result, verdict, label);
              assertEqual(
                saved.curiosSpent.includes("imperial_writ"),
                writ,
                label,
              );
              const remaining =
                origin === "exiled_minister"
                  ? [...carried]
                  : carried.filter((b) => b === "ill_repute");
              const pardoned = short && tier === "fair_winds";
              if (pardoned && !remaining.includes("under_watch"))
                remaining.push("under_watch");
              assertEqual(saved.burdens.join(), remaining.join(), label);
              assertEqual(saved.tributeArrears, pardoned ? due : 0, label);
              assertEqual(settleAssessment(saved, []), "none", label);
            }
          }
});

test("Twice Woken promises a retry after a miss and never charges two hits", () => {
  // Two independent hits would take three quarters from a protected
  // purse. A second attempt after a miss can still take only half.
  let hit = false;
  let retried = false;
  for (let i = 0; i < 128; i++) {
    const s = horizonState("fair_winds", 8);
    s.seedBase = `twice-woken:${i}`;
    s.phase = 3;
    s.money = 100;
    s.seal = 8;
    s.equippedModules = [pieceModule("watertight_bulkheads")];
    const logs: LogLine[] = [];
    resolvePirateAttack(s, logs);
    assert(s.money === 100 || s.money === 50, "at most one loss");
    const second = english(logs).some((line) => line.includes("second sail"));
    if (second) {
      assertEqual(s.money, 50, "a successful retry takes half");
      retried = true;
    } else if (s.money === 50) hit = true;
  }
  assert(hit && retried, "both first and second looks found ships");
  const card = sealByLevel(8)!;
  assert(card.rule.includes("miss"), "the English rule names the miss");
  assert(
    card.ruleZh?.includes("未发现") === true,
    "the Chinese rule names the miss",
  );
});

test("the seal ladder is kept per tier and apart from classic records", () => {
  assertEqual(
    statsKeyFor("open_waters", "horizon"),
    "horizon:open_waters",
    "a Horizon record gets its own key",
  );
  assertEqual(
    statsKeyFor("open_waters", "classic"),
    "open_waters",
    "a classic record keeps the plain tier",
  );
  let stats = recordVoyageInStats({}, "open_waters", {
    crowned: false,
    reputation: 80,
    mode: "horizon",
    seal: 3,
    completed: false,
  });
  const first = stats["horizon:open_waters"];
  assert(first !== undefined, "the Horizon tier recorded");
  assertEqual(first.bestScore, 80, "the reputation banks");
  assertEqual(first.highestSeal, 0, "an unfinished run opens nothing");
  assertEqual(stats["open_waters"], undefined, "the classic tier is untouched");
  assertEqual(sealsUnlockedFor(stats, "open_waters"), 1, "Seal I is open");

  stats = recordVoyageInStats(stats, "open_waters", {
    crowned: true,
    reputation: 100,
    mode: "horizon",
    seal: 3,
    completed: true,
  });
  assertEqual(highestSealFor(stats, "open_waters"), 3, "Seal III is cleared");
  assertEqual(sealsUnlockedFor(stats, "open_waters"), 4, "Seal IV opens");
  assertEqual(
    stats["horizon:open_waters"].crowns,
    1,
    "the Horizon crown is counted",
  );

  stats = recordVoyageInStats(stats, "open_waters", {
    crowned: false,
    reputation: 20,
    mode: "horizon",
    seal: 1,
    completed: true,
  });
  assertEqual(
    highestSealFor(stats, "open_waters"),
    3,
    "a lower seal never lowers the ladder",
  );

  stats = recordVoyageInStats(stats, "open_waters", {
    crowned: true,
    reputation: 50,
  });
  assertEqual(stats["open_waters"].crowns, 1, "the classic crown is separate");
  assertEqual(
    stats["open_waters"].highestSeal,
    0,
    "a classic crown records no seal",
  );
  assertEqual(
    sealsUnlockedFor(stats, "open_waters"),
    4,
    "a classic crown does not move the seal ladder",
  );
  assertEqual(
    sealsUnlockedFor(stats, "monsoon"),
    1,
    "every other tier starts at Seal I",
  );

  const parsed = parseStatsByDifficulty(
    JSON.stringify({
      fair_winds: { crowns: 2, bestScore: 10, highestSeal: 99 },
      monsoon: { highestSeal: -4 },
    }),
  );
  const fair = parsed["fair_winds"];
  const monsoon = parsed["monsoon"];
  assert(fair !== undefined, "the fair winds row parsed");
  assert(monsoon !== undefined, "the monsoon row parsed");
  assertEqual(fair.highestSeal, MAX_SEAL, "a damaged seal clamps to eight");
  assertEqual(monsoon.highestSeal, 0, "a negative seal clamps to zero");
  assertEqual(monsoon.crowns, 0, "a missing crown count reads as zero");
  assertEqual(
    parseStatsByDifficulty("not json")["fair_winds"],
    undefined,
    "a damaged column reads as no record",
  );
});

test("a sealed Fleet voyage can advance only the Ensign ladder", () => {
  for (const tier of ["fair_winds", "open_waters", "monsoon"]) {
    const key = `horizon:${tier}`;
    for (let seal = 0; seal <= 8; seal++) {
      const voyage = {
        mode: "horizon",
        seal,
        reputation: 50,
        crowned: false,
        completed: true,
      };
      for (let fleetEnsign = 0; fleetEnsign <= 8; fleetEnsign++) {
        // A Fair Winds fleet can finish without a Triumph. Even with no
        // Ensign set, that is still a Fleet voyage for the unlock rules.
        for (const fleetTriumph of [false, true]) {
          const label = `${tier}, Seal ${seal}, Ensign ${fleetEnsign}, triumph ${fleetTriumph}`;
          const fleet = recordVoyageInStats({}, tier, {
            ...voyage,
            fleetEnsign,
            fleetTriumph,
          });
          assertEqual(
            fleet[key].highestSeal,
            0,
            `${label}: no Jade Seal credit`,
          );
          const earned = fleetTriumph ? fleetEnsign : 0;
          assertEqual(
            fleet[key].highestFleetEnsign,
            earned,
            `${label}: Ensign credit`,
          );
          const next = recordVoyageInStats(fleet, tier, voyage);
          assertEqual(
            next[key].highestSeal,
            seal,
            `${label}: ordinary voyage clears Seal`,
          );
          assertEqual(
            next[key].highestFleetEnsign,
            earned,
            `${label}: keeps Ensign`,
          );
        }
      }
    }
  }
});

// The Almanac
suite("The Almanac opens by Renown");

test("the unlock schedule matches the plan", () => {
  const count = (type: string, level: number) =>
    ALMANAC_ENTRIES.filter((e) => e.type === type && e.unlockLevel === level)
      .length;
  assertEqual(count("curio", 1), 8, "Renown 1 opens eight curios");
  assertEqual(count("curio", 3), 4, "Renown 3 opens four more curios");
  assertEqual(count("curio", 5), 4, "Renown 5 opens another four");
  for (let level = 7; level <= 19; level += 2)
    assertEqual(count("curio", level), 1, `Renown ${level} opens one curio`);
  assertEqual(count("tiding", 1), 12, "Renown 1 opens twelve Tidings");
  assertEqual(count("tiding", 3), 6, "Renown 3 opens six more Tidings");
  assertEqual(count("tiding", 6), 6, "Renown 6 opens another six");
  assertEqual(count("tiding", 10), 3, "Renown 10 opens three");
  assertEqual(count("tiding", 14), 3, "Renown 14 opens the last three");
  for (let level = 1; level <= 20; level++)
    assert(
      ALMANAC_ENTRIES.some((e) => e.unlockLevel === level),
      `Renown ${level} opens something`,
    );
  assertEqual(
    count("module", 1),
    MODULES.length - 6,
    "only the held back modules wait",
  );
  assertEqual(count("module", 2), 1, "Renown 2 opens one module");
  assertEqual(count("module", 4), 2, "Renown 4 opens two");
  for (const level of [8, 12, 16])
    assertEqual(count("module", level), 1, `Renown ${level} opens one module`);
  // Every held back curio, module and origin is named at its own level.
  for (const e of ALMANAC_ENTRIES) {
    if (e.unlockLevel < 7 || e.type === "tiding" || e.type === "origin")
      continue;
    const name = e.name.replace(/^The /, "");
    const zh = (e.type === "curio" ? CURIOS : MODULES).find(
      (x) => x.id === e.id,
    )!.nameZh!;
    assert(
      ALMANAC_UNLOCK_SCHEDULE.some(
        (l) => l.startsWith(`Renown ${e.unlockLevel}: `) && l.includes(name),
      ) &&
        ALMANAC_UNLOCK_SCHEDULE_ZH.some(
          (l) => l.startsWith(`名望 ${e.unlockLevel}：`) && l.includes(zh),
        ),
      `${e.id}: the schedule names it in both languages`,
    );
  }
  assertEqual(count("boon", 1), BOONS.length, "every boon opens at Renown 1");
  assertEqual(
    count("port", 1),
    ALMANAC_ENTRIES.filter((e) => e.type === "port").length,
    "every port opens at Renown 1",
  );
  assertArrayEqual(
    ALMANAC_ENTRIES.filter((e) => e.type === "origin").map(
      (e) => e.unlockLevel,
    ),
    [1, 1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
    "origins open two at first, then one every second level",
  );
  for (const o of ORIGINS) {
    const says = (lines: readonly string[], level: string, name: string) =>
      lines.some((l) => l.startsWith(level) && l.includes(name));
    assert(
      says(
        ALMANAC_UNLOCK_SCHEDULE,
        `Renown ${o.unlockLevel}: `,
        o.name.slice(4),
      ),
      `${o.id}: the schedule names it at its level`,
    );
    assert(
      says(ALMANAC_UNLOCK_SCHEDULE_ZH, `名望 ${o.unlockLevel}：`, o.nameZh!),
      `${o.id}: and in Chinese`,
    );
  }
  assertEqual(moduleUnlockLevel("salvage_crane"), 2, "the crane opens at two");
  assertEqual(moduleUnlockLevel("smugglers_hold"), 4, "the hold opens at four");
  assertEqual(moduleUnlockLevel("tax_evasion"), 4, "the ledger opens at four");
  assertEqual(
    moduleUnlockLevel("bulk_hauler"),
    1,
    "a plain module opens at one",
  );
  assertEqual(
    new Set(ALMANAC_ENTRIES.map((e) => e.key)).size,
    ALMANAC_ENTRIES.length,
    "every page has one key",
  );
  assertArrayEqual(
    [...ALMANAC_TYPE_ORDER],
    ["curio", "boon", "module", "port", "tiding", "origin"],
    "the book lists every type",
  );
  for (const entry of ALMANAC_ENTRIES) {
    assertEqual(
      entry.key,
      almanacKey(entry.type, entry.id),
      "the key names its page",
    );
    assert(isKnownAlmanacKey(entry.key), `${entry.key}: the key is known`);
  }
});

test("a damaged book parses as empty and merges safely", () => {
  assertEqual(parseAlmanac(null).seen.length, 0, "no column is an empty book");
  assertEqual(
    parseAlmanac("not json").used.length,
    0,
    "damaged JSON reads empty",
  );
  assertEqual(parseAlmanac("[]").seen.length, 0, "an array reads empty");
  assertEqual(parseAlmanac("null").seen.length, 0, "null reads empty");
  const keyA = ALMANAC_ENTRIES[0].key;
  const keyB = ALMANAC_ENTRIES[1].key;
  const keyC = ALMANAC_ENTRIES[2].key;
  const raw = JSON.stringify({
    seen: [keyB, keyB, "boon:not_real", 17],
    used: [keyA],
  });
  const parsed = parseAlmanac(raw);
  assertArrayEqual(
    parsed.seen,
    [keyB],
    "unknown and repeated keys are dropped",
  );
  assertArrayEqual(parsed.used, [keyA], "known used keys survive");

  const merged = mergeAlmanac(raw, [keyA, keyC], ["boon:not_real", keyB]);
  const after = parseAlmanac(merged);
  assertArrayEqual(
    after.seen,
    [keyA, keyB, keyC],
    "seen gathers the prior book and both deltas",
  );
  assertArrayEqual(
    after.used,
    [keyA, keyB],
    "a used page is also seen, and unknown used keys are dropped",
  );
  assertEqual(
    mergeAlmanac(merged, [], []),
    merged,
    "merging nothing leaves the stored book unchanged",
  );
});

test("the Almanac records a story and the Temple behind it only as each appears", () => {
  const s = chartedOn("fair_winds");
  const chart = s.chart!;
  const stop = chart.columns[0][0];
  chart.traits[stop.port] = "temple";
  stop.tiding = "drifted_junk";
  chart.columns[1][0].tiding = "shipwrecked_weaver";
  s.curioDeck = [CURIOS[0].id, CURIOS[1].id];
  const story = almanacKey("tiding", stop.tiding);
  const future = almanacKey("tiding", "shipwrecked_weaver");
  const tray = s.curioDeck.map((id) => almanacKey("curio", id));
  const preview = discoveriesFromGameState(s);
  assert(!preview.seen.includes(future), "future stories stay hidden");
  assert(!preview.seen.includes(story), "a marker does not reveal its story");
  choosePortOfCall(s, stop.port, []);
  const offer = discoveriesFromGameState(s);
  assert(
    offer.seen.includes(story) && !offer.used.includes(story),
    "story offered",
  );
  assert(!offer.seen.includes(future), "only the selected story opens");
  for (const key of tray)
    assert(!offer.seen.includes(key), "Temple still hidden");
  assert(resolveTiding(s, ctx, "sail_past", []), "the story is answered");
  const after = discoveriesFromGameState(s);
  assert(
    after.seen.includes(story) && after.used.includes(story),
    "story answered",
  );
  for (const key of tray)
    assert(after.seen.includes(key), "Temple tray now offered");
});

test("discoveries record every offer and every choice", () => {
  const s = horizonState("fair_winds", 2);
  const boon = BOONS[0];
  const firstModule = MODULES[0];
  const secondModule = MODULES[1];
  const thirdModule = MODULES[2];
  const offeredCurio = CURIOS[0];
  const templeCurio = CURIOS[1];
  const takenCurio = CURIOS[2];
  const answeredTiding = TIDINGS[1];
  s.boonChoices = [boon, BOONS[1]];
  s.activeBoonId = boon.id;
  s._draftChoices = [firstModule, secondModule];
  s._newModule = thirdModule;
  s.equippedModules = [firstModule];
  s.curioChoices = [offeredCurio.id];
  s.templeCurioChoices = [templeCurio.id];
  s.curios = [takenCurio.id];
  s.origin = "imperial_clerk";
  s.chart = {
    leg: 1,
    rounds: [1, 2, 3],
    columns: [
      [{ port: "Quanzhou Port", leads: ["Fuzhou"], tiding: answeredTiding.id }],
    ],
    traits: {},
  };
  s.route = [{ round: 1, port: "Quanzhou Port" }];
  s.tidingHistory = [
    {
      round: 1,
      port: "Quanzhou Port",
      tiding: answeredTiding.id,
      choice: answeredTiding.choices[0].id,
      outcome: 0,
      result: "",
    },
  ];
  const found = discoveriesFromGameState(s);
  assertArrayEqual(
    found.seen,
    [
      almanacKey("boon", boon.id),
      almanacKey("boon", BOONS[1].id),
      almanacKey("module", firstModule.id),
      almanacKey("module", secondModule.id),
      almanacKey("module", thirdModule.id),
      almanacKey("curio", offeredCurio.id),
      almanacKey("curio", templeCurio.id),
      almanacKey("curio", takenCurio.id),
      almanacKey("origin", "imperial_clerk"),
      almanacKey("port", "Quanzhou Port"),
      almanacKey("tiding", answeredTiding.id),
    ],
    "seen records every offer, choice, and chart stop",
  );
  assertArrayEqual(
    found.used,
    [
      almanacKey("boon", boon.id),
      almanacKey("module", firstModule.id),
      almanacKey("curio", takenCurio.id),
      almanacKey("origin", "imperial_clerk"),
      almanacKey("port", "Quanzhou Port"),
      almanacKey("tiding", answeredTiding.id),
    ],
    "used records what the captain actually took",
  );
  for (const key of [...found.seen, ...found.used]) {
    assert(isKnownAlmanacKey(key), `${key}: every discovery is a real page`);
  }
  const classic = createInitialGameState();
  const empty = discoveriesFromGameState(classic);
  assertEqual(empty.seen.length, 0, "a fresh classic save discovers nothing");
  assertEqual(empty.used.length, 0, "and uses nothing");
});

test("a Horizon draft only offers pages Renown has opened", () => {
  const heldBack = ["salvage_crane", "smugglers_hold", "tax_evasion"];
  const seenAtOne = new Set<string>();
  const seenAtFour = new Set<string>();
  const seenClassic = new Set<string>();
  for (let seed = 0; seed < 200; seed++) {
    for (const level of [1, 4]) {
      const s = horizonState();
      s.renownLevel = level;
      s.seedBase = `gate-draft:${seed}`;
      startModuleDrafting(s);
      for (const m of s._draftChoices ?? []) {
        (level === 1 ? seenAtOne : seenAtFour).add(m.id);
      }
    }
    const classic = createInitialGameState();
    classic.seedBase = `gate-draft:${seed}`;
    startModuleDrafting(classic);
    for (const m of classic._draftChoices ?? []) seenClassic.add(m.id);
  }
  for (const id of heldBack) {
    assert(!seenAtOne.has(id), `${id}: stays off a Renown 1 draft`);
    assert(seenAtFour.has(id), `${id}: opens by Renown 4`);
    assert(seenClassic.has(id), `${id}: stays in the classic pool`);
  }
});

test("the curio deck and the Sea Chart follow the same schedule", () => {
  const one = horizonState("monsoon");
  one.renownLevel = 1;
  one.seedBase = "gate-curio";
  rollHorizonVoyage(one, { seedBase: one.seedBase });
  const five = horizonState("monsoon");
  five.renownLevel = 5;
  five.seedBase = "gate-curio";
  rollHorizonVoyage(five, { seedBase: five.seedBase });
  const deckOne = new Set(one.curioDeck);
  const deckFive = new Set(five.curioDeck);
  assert(deckOne.size > 0, "the first deck holds something");
  assert(deckFive.size > deckOne.size, "Renown 5 opens more curios");
  for (const id of deckOne) {
    assertEqual(curioUnlockLevel(id), 1, `${id}: open at Renown 1`);
    assert(deckFive.has(id), `${id}: opening more pages never removes a curio`);
  }
  assert(
    [...deckFive].some((id) => curioUnlockLevel(id) > 1),
    "the wider deck shows later pages",
  );
  for (const id of deckFive) {
    assert(curioUnlockLevel(id) <= 5, `${id}: no page past Renown 5`);
  }

  let laterStory = false;
  for (let seed = 0; seed < 12; seed++) {
    const early = horizonState("monsoon", 1);
    early.renownLevel = 1;
    early.seedBase = `gate-tiding:${seed}`;
    ensureChart(early, { seedBase: early.seedBase });
    const earlyTales =
      early.chart?.columns
        .flat()
        .flatMap((c) => (c.tiding ? [c.tiding] : [])) ?? [];
    for (const id of earlyTales) {
      assertEqual(tidingUnlockLevel(id), 1, `${id}: open at Renown 1`);
    }
    assertEqual(
      new Set(earlyTales).size,
      earlyTales.length,
      "a story appears once per chart",
    );

    const late = horizonState("monsoon", 1);
    late.renownLevel = 6;
    late.seedBase = `gate-tiding:${seed}`;
    ensureChart(late, { seedBase: late.seedBase });
    const lateTales =
      late.chart?.columns.flat().flatMap((c) => (c.tiding ? [c.tiding] : [])) ??
      [];
    for (const id of lateTales) {
      assert(tidingUnlockLevel(id) <= 6, `${id}: no page past Renown 6`);
      if (tidingUnlockLevel(id) > 1) laterStory = true;
    }
  }
  assert(laterStory, "Renown 6 reveals later stories on the chart");
});

// The Daily Voyage
suite("The Daily Voyage is one day, one seed");

test("the day picks the waters and the origin", () => {
  const tiers: Record<string, number> = {};
  const origins: Record<string, number> = {};
  for (let i = 0; i < 365; i++) {
    const day = new Date(Date.UTC(2026, 0, 1) + i * 86400000)
      .toISOString()
      .slice(0, 10);
    const tier = dailyDifficultyFor(day);
    tiers[tier] = (tiers[tier] ?? 0) + 1;
    const origin = dailyOriginFor(day);
    origins[origin] = (origins[origin] ?? 0) + 1;
  }
  assert(
    (tiers["open_waters"] ?? 0) > 240 && (tiers["open_waters"] ?? 0) < 280,
    "Open Waters takes about seven days in ten",
  );
  assert(
    (tiers["fair_winds"] ?? 0) > 50 && (tiers["fair_winds"] ?? 0) < 80,
    "Fair Winds takes about two days in ten",
  );
  assert(
    (tiers["monsoon"] ?? 0) > 25 && (tiers["monsoon"] ?? 0) < 50,
    "Monsoon Season takes about one day in ten",
  );
  for (const id of ORIGINS.map((o) => o.id)) {
    assert((origins[id] ?? 0) > 15, `${id}: the day rotates every origin`);
  }
});

test("a day key names itself in the card", () => {
  const voyage = dailyVoyageFor("2026-11-29");
  assertEqual(voyage.dayKey, "2026-11-29", "the day is kept");
  assertEqual(voyage.seedBase, "daily:2026-11-29", "the seed is the day");
  assertEqual(
    voyage.name,
    "Daily Voyage 2026-11-29",
    "the room is named for the day",
  );
  assertEqual(
    voyage.difficulty,
    dailyDifficultyFor("2026-11-29"),
    "the voyage follows the day's waters",
  );
  assertEqual(
    voyage.origin,
    dailyOriginFor("2026-11-29"),
    "the voyage follows the day's origin",
  );
  const again = dailyVoyageFor("2026-11-29");
  assertEqual(
    JSON.stringify(again),
    JSON.stringify(voyage),
    "the same day always draws the same voyage",
  );
  assert(
    dailyVoyageFor("2026-11-30").seedBase !== voyage.seedBase,
    "the next day is a new seed",
  );
  assertEqual(
    dailyDateLabel("2026-11-29"),
    "29 November 2026",
    "the label names the day",
  );
  assertEqual(
    dailyDateLabel("nonsense"),
    "nonsense",
    "a damaged day key reads as itself",
  );
});

test("a Daily Voyage deals the same pages at every Renown", () => {
  for (let day = 0; day < 60; day++) {
    const voyage = dailyVoyageFor(
      new Date(Date.UTC(2026, 10, 29 + day)).toISOString().slice(0, 10),
    );
    const ctx = { seedBase: voyage.seedBase };
    const seen = [1, 5, 9, 20].map((renown) => {
      const s = createInitialGameState(0, renown, 0, voyage.difficulty, {
        mode: "horizon",
        solo: true,
        origin: voyage.origin,
        seedBase: voyage.seedBase,
        dailyKey: voyage.dayKey,
      });
      beginVoyage(s, ctx, []);
      const start = JSON.stringify([
        s.curioDeck,
        s.curios,
        s.curioChoices,
        s.equippedModules.map((m) => m.id),
      ]);
      const legs: string[] = [];
      for (let round = 1; round <= s.maxRounds; round++) {
        s.currentRound = round;
        const chart = ensureChart(s, ctx);
        startModuleDrafting(s);
        legs.push(
          JSON.stringify([
            chart,
            (s._draftChoices ?? []).map((m) => m.id),
            moduleDraftPool(s).offerable,
            tidingDraws(s).curios,
          ]),
        );
      }
      const note = modulePoolLines(moduleDraftPool(s), "en").join(" ");
      assert(!/opens? at Renown/.test(note), `no Renown reason: ${note}`);
      return [start, ...legs].join("\n");
    });
    assertEqual(new Set(seen).size, 1, `${voyage.dayKey} differs by Renown`);
  }
});

test("a shared chart gives equal ports to all and equal Tidings to equals", () => {
  let richer = 0;
  for (let n = 0; n < 120; n++) {
    const chartOf = (renown: number, who: string) => {
      const s = createInitialGameState(0, renown, 0, "open_waters", {
        mode: "horizon",
        seedBase: `shared:${n}:${who}`,
      });
      s.currentRound = [1, 5, 9][n % 3];
      return ensureChart(s, {
        seedBase: `shared:${n}:${who}`,
        chartSeedBase: `shared:${n}`,
      })!;
    };
    const a = chartOf(1, "a");
    assertEqual(
      JSON.stringify(a),
      JSON.stringify(chartOf(1, "b")),
      "equal Renown, equal chart",
    );
    const high = chartOf(20, "c");
    const ports = (c: typeof a) =>
      JSON.stringify([
        c.traits,
        c.columns.map((col) => col.map((p) => [p.port, p.leads])),
      ]);
    assertEqual(ports(a), ports(high), "the ports never follow Renown");
    // Renown only ever adds a story stop; it never moves or removes one.
    a.columns.flat().forEach((card, i) => {
      const other = high.columns.flat()[i];
      if (card.tiding) assert(Boolean(other.tiding), "a stop was lost");
      else if (other.tiding) richer++;
    });
  }
  assert(richer > 0, "a higher Renown opens more stories");
});

test("the same day draws the same voyage for equal captains", () => {
  const voyage = dailyVoyageFor("2026-11-29");
  const make = () =>
    createInitialGameState(0, 1, 0, voyage.difficulty, {
      mode: "horizon",
      solo: true,
      origin: voyage.origin,
      seedBase: voyage.seedBase,
      dailyKey: voyage.dayKey,
    });
  const a = make();
  const b = make();
  const dailyCtx = { seedBase: voyage.seedBase };
  beginVoyage(a, dailyCtx, []);
  beginVoyage(b, dailyCtx, []);
  assertEqual(a.dailyKey, voyage.dayKey, "the state carries the day");
  assertEqual(
    JSON.stringify(a.assessments),
    JSON.stringify(b.assessments),
    "Assessments match across captains",
  );
  assertArrayEqual(a.curioDeck, b.curioDeck, "curio decks match");
  assertEqual(
    JSON.stringify(a.chart),
    JSON.stringify(b.chart),
    "Sea Charts match",
  );
  startPhase1(a, dailyCtx, []);
  startPhase1(b, dailyCtx, []);
  assertEqual(
    JSON.stringify(a.resourceCards),
    JSON.stringify(b.resourceCards),
    "port markets match",
  );
  assertArrayEqual(
    a.phase2DemandTags,
    b.phase2DemandTags,
    "intel demand pools match",
  );
  startPhase2(a, dailyCtx, []);
  startPhase2(b, dailyCtx, []);
  assertEqual(
    JSON.stringify(a.customerCards),
    JSON.stringify(b.customerCards),
    "trade orders match",
  );

  const other = dailyVoyageFor("2026-11-30");
  const c = createInitialGameState(0, 1, 0, other.difficulty, {
    mode: "horizon",
    solo: true,
    origin: other.origin,
    seedBase: other.seedBase,
    dailyKey: other.dayKey,
  });
  beginVoyage(c, { seedBase: other.seedBase }, []);
  assert(
    JSON.stringify(c.assessments) !== JSON.stringify(a.assessments),
    "the next day sails a different voyage",
  );
});

test("the daily card names the demand the day's captain will meet", () => {
  const origins = new Set<string>();
  for (let day = 0; day < 240; day++) {
    const key = new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10);
    const voyage = dailyVoyageFor(key);
    origins.add(voyage.origin);
    const card = dailyFirstAssessment(voyage)!;
    const s = createInitialGameState(0, 20, 0, voyage.difficulty, {
      mode: "horizon",
      solo: true,
      origin: voyage.origin,
      seedBase: voyage.seedBase,
      dailyKey: key,
    });
    beginVoyage(s, { seedBase: voyage.seedBase }, []);
    const emperor = voyage.origin === "uncrowned_emperor";
    const debtor = voyage.origin === "dragon_debtor";
    const demands = termsOffered(s, s.assessments[0]);
    assertArrayEqual(
      card.descriptions,
      demands.map(
        (d) =>
          describeDemand(d) +
          (debtor ? ", plus 50 Gold for the Dragon King" : ""),
      ),
      `${key}: the figures are the voyage's own`,
    );
    assertArrayEqual(
      card.descriptionsZh,
      demands.map(
        (d) => describeDemand(d, "zh") + (debtor ? "，另付龙王 50 金币" : ""),
      ),
      `${key}: the Chinese card shows the same obligations`,
    );
    assertEqual(card.descriptions.length, emperor ? 2 : 1, `${key}: in number`);
    assertEqual(card.edictBinds, !emperor, `${key}: and the Edict's hold`);
    assertEqual(card.edict?.id, s.assessments[0].edict, `${key}: and its name`);
  }
  assertEqual(origins.size, ORIGINS.length, "the year walks every origin");
});

test("the daily board ranks legs, then reputation, then gold", () => {
  const rows = [
    { legsCleared: 2, reputation: 60, gold: 5, userId: "b" },
    { legsCleared: 2, reputation: 60, gold: 8, userId: "c" },
    { legsCleared: 1, reputation: 90, gold: 99, userId: "a" },
    { legsCleared: 3, reputation: 1, gold: 0, userId: "d" },
    { legsCleared: 2, reputation: 50, gold: 100, userId: "e" },
  ];
  const ranked = rankDailyResults(rows);
  assertArrayEqual(
    ranked.map((r) => r.userId ?? ""),
    ["d", "c", "b", "e", "a"],
    "legs clear first, then reputation, then Gold",
  );
  assertEqual(rows[0].userId, "b", "the caller's array is untouched");
  assert(
    compareDailyResults(
      { legsCleared: 2, reputation: 60, gold: 8, userId: "m" },
      { legsCleared: 2, reputation: 60, gold: 8, userId: "z" },
    ) < 0,
    "the captain id breaks an exact tie",
  );
  assertEqual(
    compareDailyResults(
      { legsCleared: 2, reputation: 60, gold: 8, userId: "same" },
      { legsCleared: 2, reputation: 60, gold: 8, userId: "same" },
    ),
    0,
    "two identical rows compare equal",
  );
});

test("daily progress reads a save defensively", () => {
  const progress = dailyProgressFromSave({
    assessments: [
      { result: "passed" },
      { result: "failed" },
      { result: "passed" },
    ],
    score: 84,
    money: 120,
  });
  assertEqual(progress.legsCleared, 2, "only passed Assessments count");
  assertEqual(progress.reputation, 84, "the save's score is the reputation");
  assertEqual(progress.gold, 120, "the save's money is the Gold");
  for (const bad of [null, "save", [], 17]) {
    const empty = dailyProgressFromSave(bad);
    assertEqual(empty.legsCleared, 0, "a damaged save clears no legs");
    assertEqual(empty.reputation, 0, "a damaged save has no reputation");
    assertEqual(empty.gold, 0, "a damaged save holds no Gold");
  }
  const partial = dailyProgressFromSave({
    assessments: "nope",
    score: Number.NaN,
    money: "rich",
  });
  assertEqual(
    partial.legsCleared,
    0,
    "a damaged assessment list counts nothing",
  );
  assertEqual(partial.reputation, 0, "a non numeric score reads as zero");
  assertEqual(partial.gold, 0, "a non numeric purse reads as zero");
});

test("a Daily Voyage keeps its day and grants its origin", () => {
  const voyage = dailyVoyageFor("2026-11-30");
  const forced = createInitialGameState(0, 1, 0, voyage.difficulty, {
    mode: "horizon",
    solo: true,
    origin: "pilgrim",
    seedBase: voyage.seedBase,
    dailyKey: voyage.dayKey,
  });
  beginVoyage(forced, { seedBase: voyage.seedBase }, []);
  assertEqual(forced.origin, "pilgrim", "the day bestows a locked origin");
  assertEqual(forced.originApplied, true, "and applies its loadout");
  assertEqual(
    forced.phase,
    "curio_draft",
    "the Pilgrim opens on the two curio choice",
  );

  const ordinary = createInitialGameState(0, 1, 0, voyage.difficulty, {
    mode: "horizon",
    solo: true,
    origin: "pilgrim",
    seedBase: "ordinary",
  });
  beginVoyage(ordinary, { seedBase: "ordinary" }, []);
  assertEqual(
    ordinary.origin,
    "free_trader",
    "an ordinary Horizon still gates a locked origin",
  );

  const s = createInitialGameState(0, 1, 0, voyage.difficulty, {
    mode: "horizon",
    solo: true,
    origin: voyage.origin,
    seedBase: voyage.seedBase,
    dailyKey: voyage.dayKey,
  });
  restartGame(s, [], 0, 1, 1, voyage.difficulty, {
    mode: "horizon",
    solo: true,
    dailyKey: voyage.dayKey,
  });
  assertEqual(s.dailyKey, voyage.dayKey, "a restart keeps the day");
  const saved = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(saved, {
    mode: "horizon",
    solo: true,
    dailyKey: voyage.dayKey,
  });
  assertEqual(saved.dailyKey, voyage.dayKey, "a reload keeps the day");
  const legacy = JSON.parse(JSON.stringify(s)) as GameState;
  delete (legacy as Partial<GameState>).dailyKey;
  normalizeHorizonFields(legacy, { mode: "horizon", solo: true });
  assertEqual(legacy.dailyKey, null, "an older save has no day");
  const classic = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "classic",
    dailyKey: voyage.dayKey,
  });
  assertEqual(classic.dailyKey, null, "a classic voyage carries no day");
});

// A purse in debt, and counts
suite("a purse in debt, and counts");

test("a raid on a purse in debt takes nothing and keeps the debt", () => {
  // Open Waters odds are below one, so try rounds until a raid lands.
  let struck = false;
  for (let round = 1; round <= 12 && !struck; round++) {
    const s = horizonState("open_waters", round);
    s.money = -30;
    const logs: LogLine[] = [];
    s.phase = 3;
    resolvePirateAttack(s, logs);
    assertEqual(s.money, -30, "the debt is neither paid nor forgiven");
    struck = english(logs).some((l) => l.includes("Lost all 0 Gold"));
  }
  assert(struck, "at least one raid landed and took nothing");
});

test("a loan settled from a purse in debt pays zero, never a negative", () => {
  const s = horizonState("fair_winds", 8, false);
  s.money = -25;
  s.debts = [
    { id: "L1", counterpartyId: "u", counterpartyName: "Ann", amount: 40 },
  ];
  settleOutstandingDebts(s, []);
  assertEqual(s.money, -25, "the purse does not move");
  assert(s.defaultedDebt, "the voyage is marked defaulted");
  assertEqual(
    s._pendingDebtSettlements?.[0].amount,
    0,
    "the server is sent a repayment it will accept, closing the loan",
  );
});

test("paying the reaver needs the whole price", () => {
  const s = forcedTiding("reaver_offer", "open_waters");
  const pay = pendingTiding(s)!.choices.find((c) => c.id === "pay")!;
  assertEqual(tidingChoiceCost(pay), 20, "the card asks for 20 Gold");
  s.money = 19;
  assert(!resolveTiding(s, ctx, "pay", []), "a short purse cannot pay");
  assert(resolveTiding(s, ctx, "refuse", []), "refusing is always open");
});

test("goods that are counted read as one or many", () => {
  assertEqual(countedGood("Sachet", 1), "Sachet", "one");
  assertEqual(countedGood("Sachet", 2), "Sachets", "many");
  assertEqual(countedGood("Pearls", 1), "Pearl", "one of a plural name");
  assertEqual(countedGood("Silk", 2), "Silk", "a mass noun never changes");
});

// Final report
const ok = summary();
process.exit(ok ? 0 : 1);
