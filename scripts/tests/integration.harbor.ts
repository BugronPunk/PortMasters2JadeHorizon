import type { LogLine } from "../../src/lib/game/logEntry";
import { suite, test, assert, assertEqual, summary } from "./harness";
import { verifyHarborServer } from "./integration.harborServer";
import type { Difficulty } from "../../src/lib/game/difficulty";
import { roundsFor, marketCountsFor } from "../../src/lib/game/difficulty";
import { computeHarborPulse, PULSE_CAP } from "../../src/lib/game/harborPulse";
import { unlockedResources } from "../../src/lib/game/pools";
import { createRng } from "../../src/lib/game/rng";
import { tipsText, tutorialSteps } from "../../src/lib/game/manual";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { settleMarks, useMarks, type Marks } from "../../src/lib/useMarks";
import {
  selectBoon,
  planPurchases,
  startPhase1,
  purchaseCard,
  purchaseIntel,
  getCardFinalCost,
  completePhase1,
  completeBarterPhase,
  startPhase2,
  completeOrder,
  claimWordOnTheDocksReward,
  restartGame,
  completePhase2,
  hireEscort,
  finishSettlement,
  skipUpgrade,
  startBoonDrafting,
  tallyPurchasesByResource,
  applyHarborPulse,
} from "../../src/lib/game/engine";
import {
  createInitialGameState,
  type GameContext,
  type GameState,
  type ResourceCard,
} from "../../src/lib/game/types";
import { WORD_ON_THE_DOCKS_THRESHOLD } from "../../src/lib/game/constants";

const ctx: GameContext = { seedBase: "integration:harbor:room1:captain1" };

function stateAtRound(difficulty: Difficulty, round: number): GameState {
  const s = createInitialGameState(0, 1, 0, difficulty);
  s.currentRound = round;
  return s;
}

function rawEntries(card: ResourceCard) {
  return card.isProductCard ? [] : card.resources;
}

suite("Market lots and the basket");

test("the market tutorial distinguishes a guaranteed buyer from a profitable sale", () => {
  const seed = { seedBase: "harbor:buyer:907" };
  const s = createInitialGameState(0, 1, 0, "fair_winds", seed);
  const { Hemp, Tea } = s.inventory;
  startBoonDrafting(s, []);
  selectBoon(s, seed, "merchant_charm", []);
  purchaseIntel(s, []);
  assertEqual(s.revealedIntel[0].item, "Tea", "the Broker names Tea");
  purchaseCard(s, 0, []); // 3 Hemp, 9 Gold before Merchant's Charm
  assertEqual(s.money, 100 - 5 - 7, "rumor and discounted Hemp");
  purchaseCard(s, 5, []); // 3 Tea, 30 Gold before Merchant's Charm
  assertEqual(s.money, 88 - 25, "discounted Tea");
  completePhase1(s, []);
  assertEqual(s.customerCards.length, 0, "orders still hidden at Barter");
  completeBarterPhase(s, [], []);
  startPhase2(s, seed, []);
  assert(
    !s.customerCards.some((o) => o.resources.some((r) => r.type === "Hemp")),
    "no Hemp buyer",
  );
  const sale = s.customerCards.find((o) => o.id === s.revealedIntel[0].orderId);
  assert(sale?.resources[0].type === "Tea", "a matching buyer");
  assertEqual(sale.resources[0].required, 3, "the full Tea lot");
  completeOrder(s, sale.id, []);
  assertEqual(
    s.money,
    63 + 25 - 6,
    "Tea returned 19 Gold after freight, a loss of 6",
  );
  assertEqual(s.inventory.Tea, Tea, "the purchased Tea sold");
  assertEqual(s.inventory.Hemp, Hemp + 3, "unsold Hemp stays aboard");

  for (const locale of ["en", "zh"] as const) {
    const text = tutorialSteps("fair_winds", "classic", false, locale)
      .map((step) => step.content)
      .join(" ");
    const tips = tipsText("fair_winds", "classic", false, locale);
    const zh = locale === "zh";
    assert(
      text.includes(zh ? "随机透露" : "random good"),
      "Whisper chooses the good",
    );
    assert(
      text.includes(zh ? "未售出的货物" : "Unsold goods"),
      "purchases can go unsold",
    );
    assert(
      text.includes(zh ? "交易板尚未开放" : "The order board opens later"),
      "Barter precedes orders",
    );
    assert(
      tips.includes(
        zh ? "净收入与进货成本" : "net payout with your purchase cost",
      ),
      "compare payout and cost",
    );
  }
});

test("after Hemp the remaining Classic weights are 35 Silk to 25 Tea", () => {
  const s = stateAtRound("fair_winds", 1);
  let eligible = 0;
  let silk = 0;
  for (let n = 0; n < 1024; n++) {
    startPhase1(s, { seedBase: `staples:${n}` }, []);
    for (const { resources } of s.resourceCards) {
      if (resources[0].type !== "Hemp" || resources.length < 2) continue;
      eligible++;
      if (resources[1].type === "Silk") silk++;
    }
  }
  const p = 35 / 60;
  const sigma = Math.sqrt(eligible * p * (1 - p));
  assert(eligible > 900, "the sample includes mixed lots beginning with Hemp");
  assert(
    Math.abs(silk - eligible * p) < 5 * sigma,
    `Silk followed Hemp ${silk}/${eligible} times`,
  );
});

test("a raw lot samples each later good from the remaining weight", () => {
  // Quanzhou doubles Hemp, Tea and Porcelain Clay. Independent integer
  // weights keep this check exact even on the last pick from a mixed lot.
  const goods = [
    "Hemp",
    "Silk",
    "Tea",
    "Porcelain Clay",
    "Copper Ore",
    "Spices",
    "Pearls",
  ];
  let thirds = 0;
  for (let n = 0; n < 512; n++) {
    const seedBase = `quanzhou:${n}`;
    const rng = createRng(`${seedBase}:V0:R9:market`);
    if (rng() < 0.3) continue;
    const count = 1 + Math.floor(rng() * 3);
    const s = createInitialGameState(0, 12, 0, "open_waters", {
      mode: "horizon",
    });
    s.currentRound = 9;
    s.portOfCall = "Quanzhou Port";
    startPhase1(s, { seedBase }, []);
    const lot = s.resourceCards[0];
    assertEqual(lot.resources.length, count, seedBase);
    const weights = [80, 35, 50, 28, 12, 8, 6];
    for (let i = 0; i < count; i++) {
      let ticket = Math.floor(rng() * weights.reduce((a, b) => a + b));
      const idx = weights.findIndex((w) => (ticket -= w) < 0);
      assertEqual(
        lot.resources[i].type,
        goods[idx],
        `${seedBase} draw ${i + 1}`,
      );
      weights[idx] = 0;
      rng(); // quantity
      rng(); // price
      if (i === 2) thirds++;
    }
  }
  assert(thirds > 60, "the sample reached third draws");
});

test("a repeated mark keeps the accepted cost and spends each Gold once", () => {
  const s = stateAtRound("fair_winds", 1);
  startPhase1(s, ctx, []);
  const first = s.resourceCards[0];
  s.money = first.totalCost;
  const plan = planPurchases(s, [first.id, first.id, -1]);
  assertEqual(plan.ids.length, 1, "one affordable lot");
  assertEqual(
    plan.costs[first.id],
    first.totalCost,
    "the basket keeps the true price",
  );
  assertEqual(plan.after.money, 0, "exact funds");
  assertEqual(s.money, first.totalCost, "nothing spent until confirmation");
});

test("a delayed purchase or a repeated continue cannot affect later phases", () => {
  const s = stateAtRound("fair_winds", 1);
  startPhase1(s, ctx, []);
  s.money = 1000;
  completePhase1(s, []);
  completeBarterPhase(s, [], []);
  const before = JSON.stringify(s);
  purchaseCard(s, 0, []);
  assertEqual(s.purchaseCount, 0, "no purchase after leaving the quay");
  completePhase1(s, []);
  assert(JSON.stringify(s) === before, "still in the workshops");
});

test("switching captains in one tab keeps each captain's own basket", () => {
  // Remount the real hook against the same tab storage, just as on reload.
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  const tab = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: tab.get.bind(tab), setItem: tab.set.bind(tab) },
  });
  function visit(userId: string) {
    const ctx = { seedBase: `harbor:${userId}` };
    const s = createInitialGameState(0, 1, 0, "fair_winds", ctx);
    startPhase1(s, ctx, []);
    let marks: Marks;
    function Board() {
      marks = useMarks("harbor", s, false, userId);
      return null;
    }
    renderToStaticMarkup(createElement(Board));
    return marks!;
  }
  try {
    visit("A").toggle(0);
    assertEqual(
      visit("A").purchase?.ids[0],
      0,
      "A's selection survived reload",
    );
    const b = visit("B");
    assert(!b.settle, "B inherited a purchase from A");
    b.toggle(1);
    assertEqual(visit("A").purchase?.ids[0], 0, "B left A's basket intact");
    assertEqual(visit("B").purchase?.ids[0], 1, "B's own selection survived");
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, "sessionStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

test("a saved basket cannot settle another board with the same card IDs", () => {
  const s = stateAtRound("fair_winds", 1);
  startPhase1(s, ctx, []);
  const plan = planPurchases(s, [0]);
  for (const change of [
    { seedBase: "other:captain" },
    { voyageEpoch: 1 },
    { currentRound: 2 },
    { phase: 2 as const },
  ]) {
    const next = structuredClone(s);
    Object.assign(next, change);
    next.customerCards = [
      {
        id: 0,
        demandPort: "Quanzhou Port",
        reward: 50,
        totalItems: 1,
        resources: [{ type: "Hemp", required: 1 }],
        isProductOrder: false,
      },
    ];
    next.inventory.Hemp = 2;
    const before = JSON.stringify(next);
    settleMarks(plan, next, []);
    assert(
      JSON.stringify(next) === before,
      `rejected ${JSON.stringify(change)}`,
    );
  }
  settleMarks(plan, s, []);
  assertEqual(s.money, plan.after.money, "original board settles");
});

suite("Harbor Pulse: price nudge is item surgical and direction correct");

test("a positive Hemp pulse never lowers Hemp's price and never touches any other item's price, across every round of a Fair Winds voyage", () => {
  let hempIncreaseSeen = false;
  for (let round = 1; round <= roundsFor("fair_winds"); round++) {
    const base = stateAtRound("fair_winds", round);
    const pulsed = stateAtRound("fair_winds", round);
    pulsed.harborPulse = { Hemp: PULSE_CAP };
    startPhase1(base, ctx, []);
    startPhase1(pulsed, ctx, []);

    assertEqual(
      pulsed.resourceCards.length,
      base.resourceCards.length,
      `round ${round}: pulse never changes how many cards are offered`,
    );
    for (let i = 0; i < base.resourceCards.length; i++) {
      const baseResources = rawEntries(base.resourceCards[i]);
      const pulsedResources = rawEntries(pulsed.resourceCards[i]);
      assertEqual(
        pulsedResources.length,
        baseResources.length,
        `round ${round} card ${i}: same item selection regardless of pulse`,
      );
      for (let j = 0; j < baseResources.length; j++) {
        const b = baseResources[j];
        const p = pulsedResources[j];
        assertEqual(
          p.type,
          b.type,
          `round ${round} card ${i}.${j}: same item drawn`,
        );
        assertEqual(
          p.quantity,
          b.quantity,
          `round ${round} card ${i}.${j}: same quantity drawn`,
        );
        if (b.type === "Hemp") {
          assert(
            p.price! >= b.price!,
            `round ${round} card ${i}.${j}: Hemp priced ${p.price} under baseline ${b.price} with a positive pulse in play`,
          );
          if (p.price! > b.price!) hempIncreaseSeen = true;
        } else {
          assertEqual(
            p.price,
            b.price,
            `round ${round} card ${i}.${j}: ${b.type} price moved even though only Hemp was pulsed`,
          );
        }
      }
    }
  }
  assert(
    hempIncreaseSeen,
    "sanity check: across a full voyage the pulse should visibly raise at least one Hemp price, or this test is vacuous",
  );
});

test("a negative Tea pulse never raises Tea's price, across every round of a Fair Winds voyage", () => {
  let teaDecreaseSeen = false;
  for (let round = 1; round <= roundsFor("fair_winds"); round++) {
    const base = stateAtRound("fair_winds", round);
    const pulsed = stateAtRound("fair_winds", round);
    pulsed.harborPulse = { Tea: -PULSE_CAP };
    startPhase1(base, ctx, []);
    startPhase1(pulsed, ctx, []);

    for (let i = 0; i < base.resourceCards.length; i++) {
      const baseResources = rawEntries(base.resourceCards[i]);
      const pulsedResources = rawEntries(pulsed.resourceCards[i]);
      for (let j = 0; j < baseResources.length; j++) {
        const b = baseResources[j];
        const p = pulsedResources[j];
        if (b.type === "Tea") {
          assert(
            p.price! <= b.price!,
            `round ${round} card ${i}.${j}: Tea priced ${p.price} over baseline ${b.price} with a negative pulse in play`,
          );
          if (p.price! < b.price!) teaDecreaseSeen = true;
        }
      }
    }
  }
  assert(
    teaDecreaseSeen,
    "sanity check: the negative pulse should visibly lower at least one Tea price",
  );
});

suite(
  "Harbor Pulse: end to end pipeline (buy -> tally -> aggregate -> apply -> reprice)",
);

test("what a captain buys in round 1 shapes round 2's prices through the exact same formula the server runs", () => {
  const round1 = stateAtRound("fair_winds", 1);
  startPhase1(round1, ctx, []);
  // A concentrated purchase keeps the effect visible after rounding.
  const hemp = round1.resourceCards.find(
    (c) => c.resources.length === 1 && c.resources[0].type === "Hemp",
  );
  assert(hemp !== undefined, "the fixture offers a Hemp lot");
  purchaseCard(round1, hemp.id, []);
  const tally = tallyPurchasesByResource(round1);
  assert(
    Object.keys(tally).length > 0,
    "round 1 produced a nonempty purchase tally",
  );

  // This is the exact function src/server/realtime/phases.ts calls (computeHarborPulse,
  // now shared from src/lib/game/harborPulse.ts), not a reimplementation of
  // its formula, so this test breaks if the two ever drift apart.
  const pulse = computeHarborPulse(tally, unlockedResources("fair_winds", 1));
  assertEqual(pulse.Hemp, 0.12, "only Hemp was bought");
  assertEqual(pulse.Tea, -0.12, "Tea was untouched");
  assertEqual(pulse.Silk, -0.12, "Silk was untouched");

  const round2Base = stateAtRound("fair_winds", 2);
  startPhase1(round2Base, ctx, []);

  const round2Pulsed = stateAtRound("fair_winds", 2);
  applyHarborPulse(round2Pulsed, pulse);
  startPhase1(round2Pulsed, ctx, []);

  let sawADirectedNudge = false;
  for (let i = 0; i < round2Base.resourceCards.length; i++) {
    const baseResources = rawEntries(round2Base.resourceCards[i]);
    const pulsedResources = rawEntries(round2Pulsed.resourceCards[i]);
    for (let j = 0; j < baseResources.length; j++) {
      const b = baseResources[j];
      const p = pulsedResources[j];
      const nudge = pulse[b.type];
      assertEqual(
        p.price,
        Math.round(b.price! * (b.type === "Hemp" ? 1.12 : 0.88)),
        "pulse price",
      );
      if (!nudge) {
        assertEqual(
          p.price,
          b.price,
          `round 2 card ${i}.${j}: ${b.type} has no pulse entry, price must be untouched`,
        );
        continue;
      }
      if (nudge > 0)
        assert(
          p.price! >= b.price!,
          `round 2 card ${i}.${j}: ${b.type} should not have dropped under a positive pulse`,
        );
      if (nudge < 0)
        assert(
          p.price! <= b.price!,
          `round 2 card ${i}.${j}: ${b.type} should not have risen under a negative pulse`,
        );
      if (p.price !== b.price) sawADirectedNudge = true;
    }
  }
  assert(
    sawADirectedNudge,
    "the round 1 purchase pattern should visibly move at least one round 2 price",
  );
});

// Tidewatch Alerts
suite(
  "Tidewatch Alerts: the +1 cargo lot applies on top of the tier's own schedule",
);

test("tidewatchSurge adds exactly one extra purchase card, every round, on every difficulty", () => {
  const cases: { difficulty: Difficulty; round: number }[] = [
    { difficulty: "fair_winds", round: 1 },
    { difficulty: "fair_winds", round: 8 },
    { difficulty: "open_waters", round: 1 },
    { difficulty: "open_waters", round: 8 }, // the round its own charter widens the board
    { difficulty: "monsoon", round: 11 }, // the round its own charter widens the board
  ];
  for (const { difficulty, round } of cases) {
    const base = stateAtRound(difficulty, round);
    const surged = stateAtRound(difficulty, round);
    surged.tidewatchSurge = true;
    startPhase1(base, ctx, []);
    startPhase1(surged, ctx, []);
    const tierCount = marketCountsFor(difficulty, round).purchase;
    assertEqual(
      base.resourceCards.length,
      tierCount,
      `${difficulty} round ${round}: baseline matches the tier's own schedule`,
    );
    assertEqual(
      surged.resourceCards.length,
      tierCount + 1,
      `${difficulty} round ${round}: surge adds exactly +1 on top of the tier's own count`,
    );
  }
});

test("tidewatchSurge never touches voyage length or difficulty identity", () => {
  const base = stateAtRound("open_waters", 5);
  const surged = stateAtRound("open_waters", 5);
  surged.tidewatchSurge = true;
  startPhase1(base, ctx, []);
  startPhase1(surged, ctx, []);
  assertEqual(
    surged.maxRounds,
    base.maxRounds,
    "maxRounds unaffected by the surge flag",
  );
  assertEqual(
    surged.difficulty,
    base.difficulty,
    "difficulty unaffected by the surge flag",
  );
});

// Word on the Docks
// Unlike the two suites above, a real multi round voyage is unavoidable here,
// the threshold is about genuinely completed trade orders, which depends on
// what the boon draft and order board hand a captain. Each trial therefore
// sails a distinct seeded voyage, using the same named stream discipline as
// the live game, and the suite asserts invariants across trials rather than
// exact per round totals.
suite(
  "Word on the Docks: threshold signal stays consistent across real voyages",
);

type DocksTrialResult = {
  finalTotal: number;
  claimTotalWhenFirstSet: number | undefined;
  claimEverResetOrChangedAfterFirstSet: boolean;
};

function playSafeRound(
  state: GameState,
  ctxIn: GameContext,
): "ok" | "bankrupt" | "endgame" {
  const logs: LogLine[] = [];
  const choice = state.boonChoices[0];
  if (!choice) return "bankrupt"; // defensive; never expected mid voyage
  selectBoon(state, ctxIn, choice.id, logs); // -> phase 1

  const RESERVE = state.fixedCost + state.maintenancePenalty + 50;
  for (const card of state.resourceCards) {
    const cost = getCardFinalCost(state, card);
    if (state.money - cost >= RESERVE) purchaseCard(state, card.id, logs);
  }
  completePhase1(state, logs); // -> barter
  completeBarterPhase(state, [], logs); // -> worker_mgmt

  startPhase2(state, ctxIn, logs); // -> phase 2
  for (const o of state.customerCards) {
    const canFulfill = o.resources.every(
      (r) => (state.inventory[r.type] ?? 0) >= (r.required ?? 0),
    );
    if (canFulfill) completeOrder(state, o.id, logs);
  }
  completePhase2(state, logs); // -> phase 3

  hireEscort(state, logs); // "safe" strategy: always escort
  finishSettlement(state, logs); // may set phase "bankruptcy"
  if (state.phase === "bankruptcy") return "bankrupt";

  skipUpgrade(state, logs); // -> endRound
  return state.phase === "endgame" ? "endgame" : "ok";
}

function runDocksTrial(seedSuffix: number): DocksTrialResult {
  const trialCtx: GameContext = {
    seedBase: `integration:harbor:docks-trial:${seedSuffix}`,
  };
  const state = createInitialGameState(0, 1, 0, "fair_winds", {
    seedBase: trialCtx.seedBase,
  });
  startBoonDrafting(state, []);

  let claimTotalWhenFirstSet: number | undefined;
  let claimEverResetOrChangedAfterFirstSet = false;
  const maxIterations = roundsFor("fair_winds") + 2;
  for (let i = 0; i < maxIterations; i++) {
    const outcome = playSafeRound(state, trialCtx);
    if (state._pendingDocksClaim) {
      if (claimTotalWhenFirstSet === undefined) {
        claimTotalWhenFirstSet = state._pendingDocksClaim.total;
      } else if (state._pendingDocksClaim.total !== claimTotalWhenFirstSet) {
        claimEverResetOrChangedAfterFirstSet = true;
      }
    }
    if (outcome === "bankrupt" || outcome === "endgame") break;
  }
  return {
    finalTotal: state.totalOrdersCompleted,
    claimTotalWhenFirstSet,
    claimEverResetOrChangedAfterFirstSet,
  };
}

test("across independent trials, a claim (when it fires) always fires at exactly the documented threshold, and never changes afterward", () => {
  const trials = 25;
  let trialsThatCrossedThreshold = 0;
  for (let i = 0; i < trials; i++) {
    const r = runDocksTrial(i);
    assert(
      !r.claimEverResetOrChangedAfterFirstSet,
      `trial ${i}: _pendingDocksClaim changed value after first being set, it must be a one shot signal`,
    );
    if (r.claimTotalWhenFirstSet !== undefined) {
      trialsThatCrossedThreshold++;
      assertEqual(
        r.claimTotalWhenFirstSet,
        WORD_ON_THE_DOCKS_THRESHOLD,
        `trial ${i}: claim fired at total ${r.claimTotalWhenFirstSet}, expected exactly ${WORD_ON_THE_DOCKS_THRESHOLD}`,
      );
    }
    if (r.finalTotal >= WORD_ON_THE_DOCKS_THRESHOLD) {
      assert(
        r.claimTotalWhenFirstSet !== undefined,
        `trial ${i}: totalOrdersCompleted reached ${r.finalTotal} (>= threshold) but the claim signal never fired`,
      );
    }
  }
  // A "safe" captain reliably completes at least WORD_ON_THE_DOCKS_THRESHOLD
  // orders over an 8 round Fair Winds voyage; if this ever drops near zero
  // it means the trade board or this strategy stopped generating
  // fulfillable orders (or the threshold has been tuned up past what a
  // safe playstyle can reliably reach in one voyage), which would make
  // every assertion above vacuously true instead of actually exercising the
  // threshold crossing.
  assert(
    trialsThatCrossedThreshold >= trials * 0.5,
    `only ${trialsThatCrossedThreshold}/${trials} trials ever crossed the Word on the Docks threshold, suite may be vacuous`,
  );
});

test("a repeated or restored Word on the Docks win pays only once per voyage", () => {
  const state = stateAtRound("fair_winds", 3);
  state.totalOrdersCompleted = 5;
  const logs: LogLine[] = [];
  const before = state.money;
  claimWordOnTheDocksReward(state, logs);
  const saved = JSON.parse(JSON.stringify(state)) as GameState;
  claimWordOnTheDocksReward(saved, logs);
  assertEqual(saved.money, before + 25, "one award");
  assertEqual(logs.length, 1, "one announcement");
  restartGame(saved, logs, 0, 1, 1);
  saved.totalOrdersCompleted = 5;
  const next = saved.money;
  claimWordOnTheDocksReward(saved, logs);
  assertEqual(saved.money, next + 25, "another voyage can win");
});

const ok = summary();
void verifyHarborServer().then((serverOk) =>
  process.exit(ok && serverOk ? 0 : 1),
);
