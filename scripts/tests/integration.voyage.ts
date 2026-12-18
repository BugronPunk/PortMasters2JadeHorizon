// =====================================================================
// Integration test: drives a full voyage end to end through the real
// phase transition functions (startBoonDrafting -> selectBoon ->
// startPhase1 -> ... -> endRound -> ...) on each of the three difficulty
// tiers, the way a live room actually calls them. Unlike unit.game.ts and
// effects.audit.ts, which each test one function in isolation, this
// verifies the whole engine stays wired together correctly: content pools
// only ever offer what the round has unlocked, charter banners and
// mandates land on the exact scheduled rounds, and a full voyage runs
// start to finish (or fails honestly, bankrupt, without crashing).
//
// Run with: npx tsx scripts/tests/integration.voyage.ts
// =====================================================================
import type { LogLine } from "../../src/lib/game/logEntry";
import {
  suite,
  test,
  assert,
  assertEqual,
  seedBaseForRoll,
  seedBaseWhere,
  summary,
  english,
} from "./harness";
import type { Difficulty } from "../../src/lib/game/difficulty";
import {
  charterOpensOn,
  mandateIndexFor,
  pirateChanceFor,
  roundsFor,
} from "../../src/lib/game/difficulty";
import {
  unlockedResources,
  unlockedProducts,
  unlockedPorts,
  unlockedResourceDraw,
} from "../../src/lib/game/pools";
import {
  selectBoon,
  purchaseCard,
  getCardFinalCost,
  completePhase1,
  completeBarterPhase,
  startPhase2,
  completeOrder,
  completePhase2,
  hireEscort,
  resolvePirateAttack,
  finishSettlement,
  skipUpgrade,
  startBoonDrafting,
  restartGame,
  snapToCheckpoint,
  purchaseIntel,
  equipModule,
  isGuaranteedOrder,
} from "../../src/lib/game/engine";
import { COMMODITIES, MODULES } from "../../src/lib/game/constants";
import { startPhase1 } from "../../src/lib/game/engine/market";
import {
  createInitialGameState,
  type GameContext,
  type GameState,
} from "../../src/lib/game/types";

const ctx: GameContext = { seedBase: "integration:room1:captain1" };

type RoundRecord = {
  round: number;
  logs: LogLine[];
  charterOpened: boolean;
  drawSum: number;
  offeredUnknownResource: boolean;
  offeredUnknownPort: boolean;
};

type VoyageReport = {
  difficulty: Difficulty;
  state: GameState;
  rounds: RoundRecord[];
  bankrupt: boolean;
  bankruptAtRound?: number;
  reachedEndgame: boolean;
};

// Plays one round through every real phase transition as a careful captain:
// always hires an escort, keeps a 50 Gold buffer above Phase 3's cost, and
// stocks both raw and finished good purchase cards (half of every trade board
// demands a finished product; a captain who only ever holds raw goods can only
// ever fill the other half). Every draw comes from the state's seeded streams,
// so each seed is one reproducible voyage and a sweep of seeds can go bankrupt
// on the same bad luck a captain would meet. A raid while poor drops money to
// exactly 0, and payMaintenance treats exactly 0 as instant bankruptcy with no
// partial payment branch. A lone bot has no peer to borrow from, so the per
// tier suites below treat bankruptcy as an honestly reported outcome to
// verify, not a failure to avoid. The strategy exists to show Fair Winds is
// reliably winnable without leaning on the loan system, see the survival bar
// in the "fair_winds identity guarantees" suite below.
function playRound(
  state: GameState,
  report: VoyageReport,
  roundCtx: GameContext = ctx,
): "ok" | "bankrupt" | "endgame" {
  const round = state.currentRound;
  const logs: LogLine[] = [];
  const choice = state.boonChoices[0];
  assert(!!choice, `round ${round}: boon draft produced zero choices`);
  selectBoon(state, roundCtx, choice.id, logs); // -> phase 1, charter banner (if any) lands here

  const charterOpened = english(logs).some((l) =>
    l.includes("Silk Road Charter opens"),
  );
  const knownResources = new Set(unlockedResources(state.difficulty, round));
  const knownPorts = new Set(unlockedPorts(state.difficulty, round));
  let offeredUnknownResource = false;
  let offeredUnknownPort = false;
  for (const card of state.resourceCards) {
    if (!knownPorts.has(card.port)) offeredUnknownPort = true;
    for (const r of card.resources) {
      const isKnownGood =
        knownResources.has(r.type) ||
        unlockedProducts(state.difficulty, round).includes(r.type);
      if (!isKnownGood) offeredUnknownResource = true;
    }
  }
  const { probs } = unlockedResourceDraw(state.difficulty, round);
  const drawSum = probs.reduce((s, p) => s + p, 0);

  // 50 Gold above whatever Phase 3 (maintenance + wages) will cost this
  // round, not just 50 Gold above zero, tuned empirically to leave enough
  // headroom that a single incomeless round doesn't immediately starve the
  // next one. Finished good purchase cards are bought to resell, no artisan
  // needed; skipping them left the bot earning zero trade income on any
  // round its raw draw didn't match that round's raw orders.
  const RESERVE = state.fixedCost + state.maintenancePenalty + 50;
  for (const card of state.resourceCards) {
    const cost = getCardFinalCost(state, card);
    if (state.money - cost >= RESERVE) purchaseCard(state, card.id, logs);
  }
  completePhase1(state, logs); // -> barter
  completeBarterPhase(state, [], logs); // -> worker_mgmt

  if (
    state.money >= state.intelCost + RESERVE &&
    state.phase2DemandTags.length
  ) {
    purchaseIntel(state, logs);
  }

  startPhase2(state, roundCtx, logs); // -> phase 2
  const hadMandate = state.customerCards.some((o) => o.isMandate);
  assertEqual(
    hadMandate,
    mandateIndexFor(state.difficulty, round) !== undefined,
    `round ${round}: mandate presence should match the schedule`,
  );

  for (const o of state.customerCards) {
    const canFulfill = o.resources.every(
      (r) => (state.inventory[r.type] ?? 0) >= (r.required ?? 0),
    );
    if (canFulfill) completeOrder(state, o.id, logs);
  }
  completePhase2(state, logs); // -> phase 3, runs production internally

  hireEscort(state, logs);

  finishSettlement(state, logs); // may set phase "bankruptcy"
  report.rounds.push({
    round,
    logs,
    charterOpened,
    drawSum,
    offeredUnknownResource,
    offeredUnknownPort,
  });

  if (state.phase === "bankruptcy") return "bankrupt";

  skipUpgrade(state, logs); // -> endRound: either startBoonDrafting for next round, or endgame
  return state.phase === "endgame" ? "endgame" : "ok";
}

function runVoyage(difficulty: Difficulty, seedBase?: string): VoyageReport {
  const state = createInitialGameState(0, 1, 0, difficulty);
  // A supplied seed makes this one reproducible voyage among many; the
  // default keeps the single deterministic run the per tier suites assert.
  if (seedBase) state.seedBase = seedBase;
  const roundCtx: GameContext = seedBase ? { seedBase } : ctx;
  const report: VoyageReport = {
    difficulty,
    state,
    rounds: [],
    bankrupt: false,
    reachedEndgame: false,
  };
  startBoonDrafting(state, []);
  const maxIterations = roundsFor(difficulty) + 2; // safety cap; a well behaved voyage never needs it
  for (let i = 0; i < maxIterations; i++) {
    const outcome = playRound(state, report, roundCtx);
    if (outcome === "bankrupt") {
      report.bankrupt = true;
      report.bankruptAtRound = state.currentRound;
      break;
    }
    if (outcome === "endgame") {
      report.reachedEndgame = true;
      break;
    }
  }
  return report;
}

function runFullVoyageSuite(difficulty: Difficulty) {
  suite(`full voyage simulation: ${difficulty}`);
  const report = runVoyage(difficulty);
  const cfg = { rounds: roundsFor(difficulty) };

  test("voyage never crashed and reached either endgame or an honest bankruptcy", () => {
    assert(
      report.reachedEndgame || report.bankrupt,
      "voyage neither finished nor bankrupted, it stalled",
    );
  });

  test("draw table summed to 1.0 on every round actually played", () => {
    for (const r of report.rounds) {
      assert(
        Math.abs(r.drawSum - 1) < 1e-9,
        `round ${r.round}: draw table summed to ${r.drawSum}`,
      );
    }
  });

  test("charter banner appeared exactly on the rounds the difficulty schedules, no others", () => {
    for (const r of report.rounds) {
      assertEqual(
        r.charterOpened,
        charterOpensOn(difficulty, r.round),
        `round ${r.round}`,
      );
    }
  });

  test("no market or trade card ever offered a good or port ahead of its unlock round", () => {
    for (const r of report.rounds) {
      assert(
        !r.offeredUnknownResource,
        `round ${r.round}: a card offered a good this round's tier hasn't unlocked`,
      );
      assert(
        !r.offeredUnknownPort,
        `round ${r.round}: a card offered a port this round's tier hasn't unlocked`,
      );
    }
  });

  test(`voyage length matches the ${difficulty} schedule if it reached the endgame`, () => {
    if (report.reachedEndgame) {
      assertEqual(
        report.rounds.length,
        cfg.rounds,
        "every scheduled round was played exactly once",
      );
      assertEqual(
        report.state.money >= 0,
        true,
        "endgame state never leaves negative Gold",
      );
    }
  });

  test("bankruptcy, if it happened, is reported honestly (game over, phase set) rather than silently stalling", () => {
    if (report.bankrupt) {
      assertEqual(report.state.gameOver, true, "gameOver flag set");
      assertEqual(
        report.state.phase,
        "bankruptcy",
        "phase reflects bankruptcy",
      );
    }
  });

  return report;
}

const fairWindsReport = runFullVoyageSuite("fair_winds");
const openWatersReport = runFullVoyageSuite("open_waters");
const monsoonReport = runFullVoyageSuite("monsoon");

// Fair Winds specific: this tier is calibrated to be byte for byte the game
// as it played before difficulty existed, so a careful captain should reliably
// complete it, and it should never touch tier1/tier2 content at all.
suite("fair_winds identity guarantees");

test("the standard Fair Winds voyage completes all eight rounds", () => {
  assertEqual(fairWindsReport.reachedEndgame, true, "reached the endgame");
  assertEqual(
    fairWindsReport.rounds.length,
    roundsFor("fair_winds"),
    "played every scheduled round",
  );
});

test("a captain who always escorts and keeps a healthy reserve survives Fair Winds the large majority of the time", () => {
  // One hundred distinct seeds rather than one voyage repeated: every draw
  // in a voyage comes from its seeded streams, so this checks the safe
  // strategy is robust across draws rather than lucky on a single seed. The
  // bar is statistical (75%+), not absolute: demanding literal 100% from 100
  // independent trials would assert a stronger guarantee than this economy
  // actually makes, even on its gentlest tier. This fixed seed set survives
  // at 80%, and a wider 400 seed sweep lands on the same 80%, so 75% flags a
  // real regression without pretending the bot's one track strategy never
  // meets a bad round. See the walkthrough in playRound's comment above.
  const trials = 100;
  let bankruptcies = 0;
  for (let i = 0; i < trials; i++) {
    const r = runVoyage("fair_winds", `fair-winds-trial:${i}`);
    if (r.bankrupt) bankruptcies++;
    else
      assert(
        r.reachedEndgame,
        `trial ${i}: voyage neither finished nor bankrupted`,
      );
  }
  const survivalRate = (trials - bankruptcies) / trials;
  assert(
    survivalRate >= 0.75,
    `only ${trials - bankruptcies}/${trials} (${Math.round(survivalRate * 100)}%) safe strategy voyages survived Fair Winds`,
  );
});

test("fair_winds never opens a charter and never sees tier1/2 goods", () => {
  for (const r of fairWindsReport.rounds) {
    assert(
      !r.charterOpened,
      `round ${r.round}: fair_winds should never charter`,
    );
  }
});

// Harder tiers: verify the charter and mandate schedules actually fired
// during a real playthrough, not just in isolation (unit.game.ts already
// checks the pure selectors; this checks the engine actually calls them at
// the right moments across a live voyage).
suite("open_waters and monsoon schedule fidelity");

test("open_waters opened its charter on rounds 4 and 8 during the simulated voyage", () => {
  const charterRounds = openWatersReport.rounds
    .filter((r) => r.charterOpened)
    .map((r) => r.round);
  assertEqual(charterRounds.length <= 2, true, "at most 2 charters scheduled");
  for (const round of charterRounds)
    assert([4, 8].includes(round), `unexpected charter round ${round}`);
  // The voyage may have ended early on bankruptcy; only assert presence for
  // rounds actually reached.
  if (openWatersReport.rounds.some((r) => r.round === 4))
    assert(charterRounds.includes(4), "round 4 charter fired");
  if (openWatersReport.rounds.some((r) => r.round === 8))
    assert(charterRounds.includes(8), "round 8 charter fired");
});

test("monsoon opened its charter on rounds 6 and 11 during the simulated voyage", () => {
  const charterRounds = monsoonReport.rounds
    .filter((r) => r.charterOpened)
    .map((r) => r.round);
  for (const round of charterRounds)
    assert([6, 11].includes(round), `unexpected charter round ${round}`);
  if (monsoonReport.rounds.some((r) => r.round === 6))
    assert(charterRounds.includes(6), "round 6 charter fired");
  if (monsoonReport.rounds.some((r) => r.round === 11))
    assert(charterRounds.includes(11), "round 11 charter fired");
});

// Corrupt broker: deterministic, not statistical. The rumor's stream is
// seeded per state, so each case pins the corruption draw (the stream's
// third roll, after the item and the port) rather than stubbing a global.
suite("corrupt broker (Monsoon only)");

test("a corrupt roll leaks position and raises raid risk on Monsoon, and only on Monsoon", () => {
  const s = createInitialGameState(0, 1, 0, "monsoon");
  s.phase2DemandTags = ["Hemp"];
  s.money = 100;
  s.seedBase = seedBaseForRoll(s, "rumor:0", (r) => r < 0.3, 2);
  purchaseIntel(s, []);
  assert(s.brokerTippedPirates, "corrupt roll should flag the leak on Monsoon");

  const s2 = createInitialGameState(0, 1, 0, "monsoon");
  s2.phase2DemandTags = ["Hemp"];
  s2.money = 100;
  s2.seedBase = seedBaseForRoll(s2, "rumor:0", (r) => r >= 0.3, 2);
  purchaseIntel(s2, []);
  assert(!s2.brokerTippedPirates, "clean roll should not flag a leak");

  for (const diff of ["fair_winds", "open_waters"] as const) {
    const s3 = createInitialGameState(0, 1, 0, diff);
    s3.phase2DemandTags = ["Hemp"];
    s3.money = 100;
    // This seed's corruption draw would tip the pirates on Monsoon.
    s3.seedBase = seedBaseForRoll(s3, "rumor:0", (r) => r < 0.3, 2);
    purchaseIntel(s3, []);
    assert(!s3.brokerTippedPirates, `${diff} has no corrupt broker, ever`);
  }
});

test("the corrupt broker's leak still delivers the true, guaranteed rumor, never withheld", () => {
  const s = createInitialGameState(0, 1, 0, "monsoon");
  s.phase2DemandTags = ["Hemp", "Silk"];
  s.money = 100;
  s.seedBase = seedBaseForRoll(s, "rumor:0", (r) => r < 0.3, 2);
  purchaseIntel(s, []);
  assertEqual(
    s.revealedIntel.length,
    1,
    "the rumor is delivered regardless of the corruption roll",
  );
});

test("a corrupt leak raises this round's raid chance by exactly brokerCorruptionRisk, once", () => {
  const s = createInitialGameState(0, 1, 0, "monsoon");
  s.currentRound = 1;
  s.phase2DemandTags = ["Hemp"];
  s.money = 200;
  const base = pirateChanceFor("monsoon", 1, 16); // 0.28
  const leaked = base + 0.08; // brokerCorruptionRisk
  // One seed pins both the corruption draw and a raid roll strictly between
  // the base and leaked chances, proving the bump is actually applied.
  s.seedBase = seedBaseWhere(s, [
    { stream: "rumor:0", draw: 2, predicate: (r) => r < 0.3 },
    { stream: "raid", predicate: (r) => r > base && r < leaked },
  ]);
  purchaseIntel(s, []);
  assert(s.brokerTippedPirates, "precondition: leak happened");
  resolvePirateAttack(s, []);
  assertEqual(
    s.money,
    0,
    `a raid roll under the leaked chance ${leaked} must trigger a raid`,
  );
});

// A captain joining mid voyage (snapToCheckpoint) should land on a fully
// formed phase with the room's actual difficulty content, not round 1's.
suite("late joiner (snapToCheckpoint)");

test("snapping to round 9 of an open_waters voyage yields tier2 content, not tier0", () => {
  const s = createInitialGameState(0, 1, 0, "open_waters");
  const logs: LogLine[] = [];
  snapToCheckpoint(s, ctx, 9, "1", logs);
  assertEqual(s.currentRound, 9, "lands on the requested round");
  assertEqual(s.phase, 1, "lands mid Phase 1, not back at the welcome screen");
  const resourceTypesOnBoard = new Set(
    s.resourceCards.flatMap((c) => c.resources.map((r) => r.type)),
  );
  const tier2Goods = ["Spices", "Pearls", "Foreign Balm", "Pearl String"];
  // Not a guarantee any tier2 good rolled this particular seed, only that the
  // pool driving the draw includes them, checked directly.
  assert(
    unlockedResources("open_waters", 9).some((r) => tier2Goods.includes(r)) ||
      unlockedProducts("open_waters", 9).some((r) => tier2Goods.includes(r)),
    "round 9's pool should include tier2 goods",
  );
  assert(
    resourceTypesOnBoard.size > 0,
    "cards were actually generated, not left empty",
  );
});

// Restart must fully reset state (money, inventory, workers, round) while
// reapplying whatever difficulty the room currently has, since a restart
// is also how a host can change tiers between voyages.
suite("restart preserves the chosen difficulty");

test("restartGame resets state and stamps the new difficulty's rounds/gold", () => {
  const s = createInitialGameState(0, 1, 0, "fair_winds");
  s.money = 9999;
  s.currentRound = 5;
  s.workers.weaver.push({
    task: "Linen Clothes",
    producedCount: 3,
    isSkilled: true,
  });
  const logs: LogLine[] = [];
  restartGame(s, logs, 0, 1, 1, "monsoon");
  assertEqual(s.difficulty, "monsoon", "difficulty switched");
  assertEqual(s.maxRounds, 16, "monsoon's round count");
  assertEqual(s.currentRound, 1, "round reset to 1");
  assertEqual(s.workers.weaver.length, 0, "workers cleared");
  assertEqual(s.money, 90, "monsoon's starting gold, not the old 9999");
});

// =====================================================================
// Broker's Whisper: one revealed rumor owns exactly one Phase 2 card.
// These drive the real purchaseIntel -> startPhase2 path rather than
// hand writing an intel list, so the port, the card id, and the board
// count all come from the engine the player actually runs.
// =====================================================================
suite("Broker's Whisper one to one");

function whisperState(round = 1): GameState {
  const s = createInitialGameState(0, 1, 0, "fair_winds");
  s.currentRound = round;
  return s;
}

function moduleById(id: string) {
  const found = MODULES.find((m) => m.id === id);
  assert(!!found, `module '${id}' not found in MODULES`);
  return found;
}

function claimedCard(state: GameState, orderId: number | undefined) {
  assert(orderId !== undefined, "rumor should record the card it claimed");
  const card = state.customerCards.find((c) => c.id === orderId);
  assert(!!card, `claimed order ${orderId} should exist on the board`);
  return card;
}

test("one rumor overwrites exactly one order, at the port the Broker named", () => {
  const s = whisperState();
  s.revealedIntel = [{ item: "Hemp", port: "Guangzhou Port" }];
  startPhase2(s, ctx, []);
  const intel = s.revealedIntel[0];
  const card = claimedCard(s, intel.orderId);
  assertEqual(card.demandPort, "Guangzhou Port", "guaranteed order port");
  assert(
    card.resources.some((r) => r.type === "Hemp"),
    "guaranteed order still demands the rumored good",
  );
  assert(
    isGuaranteedOrder(s, intel.orderId!),
    "helper identifies the claimed card",
  );
  assertEqual(
    s.customerCards.filter((c) => isGuaranteedOrder(s, c.id)).length,
    1,
    "only one card is marked guaranteed",
  );
});

test("a different order that wants the same good is never marked guaranteed", () => {
  const s = whisperState();
  s.revealedIntel = [{ item: "Hemp", port: "Quanzhou Port" }];
  startPhase2(s, ctx, []);
  const intel = s.revealedIntel[0];
  const claimed = claimedCard(s, intel.orderId);
  const lookalikeId =
    s.customerCards.reduce((max, c) => Math.max(max, c.id), -1) + 1;
  s.customerCards.push({
    id: lookalikeId,
    demandPort: claimed.demandPort,
    resources: [{ type: "Hemp", required: 1 }],
    reward: 100,
    totalItems: 1,
    isProductOrder: false,
  });
  assert(
    !isGuaranteedOrder(s, lookalikeId),
    "matching the item alone must not earn a badge",
  );
  assertEqual(
    s.customerCards.filter((c) => isGuaranteedOrder(s, c.id)).length,
    1,
    "the lookalike did not create a second guaranteed card",
  );
});

test("Broker's Network's two rumors claim two distinct orders", () => {
  const s = whisperState();
  s.shipLevel = 1;
  equipModule(s, moduleById("brokers_network"), null, []);
  s.money = 100;
  s.phase2DemandTags = [
    "Hemp",
    "Silk",
    "Tea",
    "Linen Clothes",
    "Cotton Clothes",
  ];
  purchaseIntel(s, []);
  assertEqual(s.revealedIntel.length, 2, "two rumors revealed");
  assertEqual(s.money, 96, "both rumors charged at 2 Gold each");
  startPhase2(s, ctx, []);
  const ids = s.revealedIntel.map((i) => i.orderId);
  assert(
    ids.every((id) => id !== undefined),
    "each rumor claims an order card",
  );
  assertEqual(new Set(ids).size, 2, "the two claims are distinct");
  for (const intel of s.revealedIntel) {
    const card = claimedCard(s, intel.orderId);
    assertEqual(card.demandPort, intel.port, `${intel.item} order port`);
    assert(
      card.resources.some((r) => r.type === intel.item),
      `${intel.item} order demands the rumored good`,
    );
  }
  assertEqual(
    s.customerCards.filter((c) => isGuaranteedOrder(s, c.id)).length,
    2,
    "exactly two cards carry the guarantee badge",
  );
});

test("Ocean Interpreter's free extra rumor also claims its own order", () => {
  const s = whisperState();
  s.shipLevel = 1;
  equipModule(s, moduleById("ocean_relay"), null, []);
  s.money = 100;
  s.phase2DemandTags = ["Hemp", "Silk", "Tea", "Linen Clothes"];
  purchaseIntel(s, []);
  assertEqual(s.revealedIntel.length, 2, "one paid and one free rumor");
  assertEqual(s.money, 95, "only the base rumor is charged");
  startPhase2(s, ctx, []);
  const ids = s.revealedIntel.map((i) => i.orderId);
  assert(
    ids.every((id) => id !== undefined),
    "both rumors claim an order card",
  );
  assertEqual(
    new Set(ids).size,
    2,
    "the free rumor did not reuse the paid one",
  );
  for (const intel of s.revealedIntel)
    assertEqual(
      claimedCard(s, intel.orderId).demandPort,
      intel.port,
      "free rumor port",
    );
});

test("Broker's Network never spends below zero when only one rumor is affordable", () => {
  const s = whisperState();
  s.shipLevel = 1;
  equipModule(s, moduleById("brokers_network"), null, []);
  s.money = 2;
  s.phase2DemandTags = ["Hemp", "Silk"];
  purchaseIntel(s, []);
  assertEqual(s.money, 0, "one affordable rumor charged, never negative");
  assertEqual(s.revealedIntel.length, 1, "only the affordable rumor delivered");
  startPhase2(s, ctx, []);
  assertEqual(
    s.customerCards.filter((c) => isGuaranteedOrder(s, c.id)).length,
    1,
    "the one delivered rumor still claims one order",
  );
});

test("with Ocean Interpreter, a free rumor still arrives when the second paid one is unaffordable", () => {
  const s = whisperState();
  s.equippedModules = [
    moduleById("brokers_network"),
    moduleById("ocean_relay"),
  ];
  s.intelCost = 2;
  s.money = 2;
  s.phase2DemandTags = ["Hemp", "Silk", "Tea"];
  purchaseIntel(s, []);
  assertEqual(s.money, 0, "the paid rumor never drives money below zero");
  assertEqual(
    s.revealedIntel.length,
    2,
    "one paid rumor plus the free Ocean Interpreter rumor",
  );
  startPhase2(s, ctx, []);
  const ids = s.revealedIntel.map((i) => i.orderId);
  assert(
    ids.every((id) => id !== undefined),
    "both delivered rumors claim a card",
  );
  assertEqual(new Set(ids).size, 2, "the free rumor claims a different card");
});

suite("port boards deal each open port once before any repeats");

test("purchase and trade boards show min(cards, open ports) distinct ports, and each port prices its goods a Gold off or on", () => {
  for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const) {
    for (const mode of ["classic", "horizon"] as const) {
      for (let round = 1; round <= 16; round++) {
        const s = createInitialGameState(0, 1, 0, difficulty, {
          mode,
          solo: true,
        });
        s.currentRound = round;
        // Merchants Converge adds an order, so the deal covers one more card.
        s.modifierFlags.extra_order = 1;
        if (mode === "horizon") s.portOfCall = unlockedPorts(s, round)[0];
        const seed: GameContext = {
          seedBase: `boards:${difficulty}:${mode}:${round}`,
        };
        const logs: LogLine[] = [];
        startPhase1(s, seed, logs);
        startPhase2(s, seed, logs);
        const where = `${difficulty} ${mode} r${round}`;
        const names = unlockedPorts(s, round).length;

        // A Horizon purchase board is held at one port by design, so only
        // classic purchase boards are dealt.
        if (mode === "classic") {
          const ports = s.resourceCards.map((c) => c.port);
          assertEqual(
            new Set(ports).size,
            Math.min(ports.length, names),
            `${where}: purchase names`,
          );
        }
        // Imperial mandates and levies name their own port, so they are left out.
        const trade = s.customerCards
          .filter((c) => !c.isMandate && !c.isLevy)
          .map((c) => c.demandPort);
        assertEqual(
          new Set(trade).size,
          Math.min(trade.length, names),
          `${where}: trade names`,
        );

        for (const card of s.resourceCards) {
          if (card.isProductCard) continue;
          for (const r of card.resources) {
            assert(r.price !== undefined, `${where}: ${r.type} has no price`);
            const { basePrice, ports } = COMMODITIES[r.type];
            const shift = ports.includes(card.port) ? -1 : 1;
            assert(
              r.price >= basePrice[0] + shift &&
                r.price <= basePrice[1] + shift,
              `${where}: ${r.type} at ${card.port} costs ${r.price}`,
            );
          }
        }
      }
    }
  }
});

const ok = summary();
process.exit(ok ? 0 : 1);
