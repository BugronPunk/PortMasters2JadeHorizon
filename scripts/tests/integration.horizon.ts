import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TooltipProvider } from "../../src/components/ui/tooltip";
import {
  AssessmentCard,
  AssessmentLine,
} from "../../src/components/portmasters/game/AssessmentCard";
import {
  mateSays,
  unmetDelivery,
} from "../../src/components/portmasters/game/mateSays";
import { purseAfter } from "../../src/components/portmasters/game/Purse";
import { withFleetVerdict } from "../../src/lib/game/fleet/assessment";
import {
  suite,
  test,
  assert,
  assertEqual,
  assertArrayEqual,
  seedBaseWhere,
  summary,
} from "./harness";
import {
  assessmentPreview,
  beginVoyage,
  chartOptions,
  chooseCurio,
  choosePortOfCall,
  completeOrder,
  completePhase1,
  completePhase2,
  currentAssessment,
  demandScale,
  explainCardPrice,
  finishSettlement,
  getCardFinalCost,
  lineCounts,
  lineLit,
  levyGoods,
  planDeliveries,
  purchaseCard,
  pendingTiding,
  tidingChoicesFor,
  resolvePirateAttack,
  resolveTiding,
  scaledDemand,
  selectBoon,
  setSail,
  skipBoon,
  skipUpgrade,
  startPhase2,
} from "../../src/lib/game/engine";
import { FINAL_ASSESSMENT_REPUTATION } from "../../src/lib/game/engine";
import { difficultyConfig } from "../../src/lib/game/difficulty";
import { EDICTS, MODULES } from "../../src/lib/game/constants";
import {
  createInitialGameState,
  normalizeHorizonFields,
  type AssessmentDemand,
  type GameContext,
  type GameState,
  type ResourceCard,
} from "../../src/lib/game/types";

const ctx: GameContext = { seedBase: "integration:horizon:captain1" };

function soloHorizon(): GameState {
  return createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
  });
}

// Both walks are about the Horizon loop, not the pirate economy the classic
// suites already cover, so every round's raid roll is pinned to a clear sea.
// Raid streams are keyed by round, so one seed has to clear every round the
// voyage could reach. Fair Winds tops out at 0.2, plus ten points for Pirate
// Waters, so a roll at or above 0.5 is safe on every path these walks take.
function pinClearSeas(state: GameState): void {
  state.seedBase = seedBaseWhere(
    state,
    Array.from({ length: state.maxRounds }, (_, i) => ({
      stream: "raid",
      round: i + 1,
      predicate: (roll: number) => roll >= 0.5,
    })),
  );
}

function openRound(state: GameState, logs: LogLine[]): void {
  // Every round opens on the Sea Chart. This scripted captain
  // takes the first port offered and sails; the chart's own coverage lives
  // in unit.horizon, this walk only needs the phase to reach the boon draft.
  if (state.phase === "chart") {
    const options = chartOptions(state);
    assert(options.length > 0, "the sea chart must offer a port of call");
    choosePortOfCall(state, options[0].port, logs);
    // A stop may carry a Tiding. This walk takes a choice that
    // cannot grant a curio, so the curio counts below measure the Assessment
    // offers alone; the stories themselves are covered in unit.horizon.
    const story = pendingTiding(state);
    if (story) {
      const answers = tidingChoicesFor(state, story);
      const safe = answers.find((c) =>
        c.outcomes.every((o) =>
          o.effects.every((effect) => effect.kind !== "curio"),
        ),
      );
      resolveTiding(state, ctx, (safe ?? answers[0]).id, logs);
    }
    setSail(state, logs);
  }
  if (state.phase !== 5) return;
  // The boon draft is seeded like every other engine draw, so this walk
  // rebuilds the same offer on every run without pinning a global.
  const choice = state.boonChoices[0];
  if (choice) selectBoon(state, ctx, choice.id, logs);
  else skipBoon(state, ctx, logs);
}

// Makes this round's Assessment pass by whatever means that demand checks,
// using the scaled figure the assessor will actually read. Keeps a working
// cushion aboard so the scripted captain, who never trades, can afford the
// next leg's maintenance whether or not this round asks for anything.
function settleOnTheNose(state: GameState, logs: LogLine[]): void {
  const cushion = state.fixedCost + 30;
  state.money = Math.max(state.money, cushion);
  const a = currentAssessment(state);
  if (!a) return;
  const d = scaledDemand(state, a);
  if (d.kind === "levy") {
    const levy = state.customerCards.find((o) => o.isLevy);
    assert(!!levy, "a Levy Assessment must place its order on the board");
    for (const r of levy.resources) state.inventory[r.type] = r.required ?? 0;
    completeOrder(state, levy.id, logs);
    state.money = Math.max(state.money, cushion);
    return;
  }
  if (d.kind === "feat" && d.feat === "orders") {
    state.orderCount = d.count;
    state.money = Math.max(state.money, cushion);
    return;
  }
  state.money = Math.max(state.money, d.gold + cushion);
}

type ScriptedRun = {
  state: GameState;
  roundsPlayed: number;
  curioDrafts: number;
  curioDeckAtStart: number;
  sawMandate: boolean;
};

function runScriptedVoyage(): ScriptedRun {
  const state = soloHorizon();
  pinClearSeas(state);
  const logs: LogLine[] = [];
  beginVoyage(state, ctx, logs);

  const run: ScriptedRun = {
    state,
    roundsPlayed: 0,
    curioDrafts: 0,
    curioDeckAtStart: state.curioDeck.length,
    sawMandate: false,
  };

  for (let i = 0; i < state.maxRounds + 1; i++) {
    if (state.phase === "endgame") break;
    openRound(state, logs);
    assertEqual(state.phase, 1, `round ${state.currentRound}: Phase 1 opens`);

    completePhase1(state, logs);
    assertEqual(
      state.phase,
      "worker_mgmt",
      "a solo voyage skips the barter window",
    );

    startPhase2(state, ctx, logs);
    if (state.customerCards.some((o) => o.isMandate)) run.sawMandate = true;
    settleOnTheNose(state, logs);
    completePhase2(state, logs);
    assertEqual(state.phase, 3, "settlement reached");

    resolvePirateAttack(state, logs);
    settleOnTheNose(state, logs);
    finishSettlement(state, logs);

    if (String(state.phase) === "curio_draft") {
      run.curioDrafts++;
      const pick = state.curioChoices[0];
      assert(!!pick, "a curio offer must carry three choices");
      chooseCurio(state, pick, logs);
    }
    assertEqual(state.phase, 4, "the Shipyard follows the Assessment");

    run.roundsPlayed++;
    skipUpgrade(state, logs);
    if (String(state.phase) === "endgame") break;
    assertEqual(
      state.phase,
      "chart",
      `round ${state.currentRound}: the next round opens on the sea chart`,
    );
  }

  return run;
}

suite("scripted solo Horizon voyage");

const scripted = runScriptedVoyage();
const scriptedState = scripted.state;

test("the voyage rolled two Assessments, on rounds 4 and 8", () => {
  assertArrayEqual(
    scriptedState.assessments.map((a) => a.round),
    [4, 8],
    "Fair Winds Assessment rounds",
  );
  assertEqual(
    scriptedState.assessments.filter((a) => a.final).length,
    1,
    "one final Assessment",
  );
  assertEqual(
    scripted.curioDrafts,
    1,
    "the voyage dealt exactly one curio offer",
  );
  assertEqual(
    scriptedState.curioDeck.length,
    scripted.curioDeckAtStart - 3,
    "the one offer dealt three curios and left the rest in the deck",
  );
});

test("the solo voyage never saw an Emperor's Mandate", () => {
  assertEqual(scripted.sawMandate, false, "no classic mandates on Horizon");
});

test("every Assessment was settled and passed", () => {
  assertEqual(scriptedState.assessments.length, 2, "two Assessments");
  for (const a of scriptedState.assessments) {
    assertEqual(a.result, "passed", `round ${a.round} Assessment`);
  }
});

test("the pass on the earlier leg offered a curio, and the scripted captain kept it", () => {
  assertEqual(scripted.curioDrafts, 1, "one curio offer after the first leg");
  assertEqual(scriptedState.curios.length, 1, "one curio kept");
  assertEqual(scriptedState.curioChoices.length, 0, "no offer left on screen");
});

test("the voyage completed with the final commendation and all eight rounds played", () => {
  assertEqual(scripted.roundsPlayed, 8, "every Fair Winds round played");
  assertEqual(scriptedState.gameOver, true, "voyage over");
  assertEqual(String(scriptedState.phase), "endgame", "endgame screen");
  assertEqual(scriptedState.outcome, "completed", "completed outcome");
  assert(
    scriptedState.score >= FINAL_ASSESSMENT_REPUTATION,
    "the Emperor's commendation was paid",
  );
  assertEqual(scriptedState.money >= 0, true, "no negative Gold at the end");
});

// The bot voyage: normal trading, no escorts, honest ending.
type BotRun = {
  state: GameState;
  // Every ledger line the voyage wrote, for the bilingual check below.
  logs: LogLine[];
  rounds: number;
  curioDrafts: number;
  sawMandate: boolean;
  stalled: boolean;
};

function botRound(state: GameState, run: BotRun, logs: LogLine[]): boolean {
  openRound(state, logs);
  const reserve = state.fixedCost + 40;
  for (const card of state.resourceCards) {
    const cost = getCardFinalCost(state, card);
    if (state.money - cost >= reserve) purchaseCard(state, card.id, logs);
  }

  completePhase1(state, logs);
  assertEqual(
    state.phase,
    "worker_mgmt",
    "a solo voyage skips the barter window",
  );

  startPhase2(state, ctx, logs);
  if (state.customerCards.some((o) => o.isMandate)) run.sawMandate = true;
  for (const o of state.customerCards) {
    const canFulfil = o.resources.every(
      (r) => (state.inventory[r.type] ?? 0) >= (r.required ?? 0),
    );
    if (canFulfil) completeOrder(state, o.id, logs);
  }
  completePhase2(state, logs);

  // No escort: the bot takes the honest raid roll, and pinClearSeas has
  // already chosen a seed whose every round is a clear sea, so this test
  // exercises the Horizon loop rather than the pirate economy the classic
  // integration suite already covers.
  resolvePirateAttack(state, logs);
  finishSettlement(state, logs);

  if (String(state.phase) === "bankruptcy") return false;
  if (String(state.phase) === "curio_draft") {
    run.curioDrafts++;
    chooseCurio(state, state.curioChoices[0], logs);
  }
  assertEqual(state.phase, 4, "the Shipyard follows the Assessment");

  skipUpgrade(state, logs);
  if (state.phase === "endgame") return false;
  assertEqual(state.phase, "chart", "the next round opens on the sea chart");
  return true;
}

function runBotVoyage(): BotRun {
  const state = createInitialGameState(0, 1, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
  });
  const logs: LogLine[] = [];
  pinClearSeas(state);
  beginVoyage(state, ctx, logs);

  const run: BotRun = {
    state,
    logs,
    rounds: 0,
    curioDrafts: 0,
    sawMandate: false,
    stalled: false,
  };

  for (let i = 0; i < state.maxRounds + 2; i++) {
    if (state.phase === "endgame" || String(state.phase) === "bankruptcy")
      break;
    const keepGoing = botRound(state, run, logs);
    run.rounds++;
    if (!keepGoing) break;
  }

  run.stalled =
    state.phase !== "endgame" && String(state.phase) !== "bankruptcy";
  return run;
}

suite("bot solo Horizon voyage reaches an honest ending");

const bot = runBotVoyage();
const botState = bot.state;

test("the bot voyage neither crashed nor stalled", () => {
  assertEqual(bot.stalled, false, "every round transition landed somewhere");
  assert(bot.rounds >= 1, "at least one round must have been attempted");
});

test("the ending flags agree with each other", () => {
  if (String(botState.phase) === "bankruptcy") {
    assertEqual(botState.outcome, "bankrupt", "bankruptcy reports bankrupt");
    assertEqual(botState.gameOver, true, "bankruptcy sets game over");
  } else {
    assertEqual(
      String(botState.phase),
      "endgame",
      "otherwise the endgame screen",
    );
    assertEqual(botState.gameOver, true, "the endgame is game over");
    assertEqual(botState.outcome, "completed", "Fair Winds never impounds");
  }
});

// A whole voyage is the cheapest net for a ledger message whose
// Chinese still holds English.
test("every ledger line the voyage wrote reads fully in Chinese", () => {
  const leaks = bot.logs
    .flatMap((entry) => renderLog(entry, "zh").split("\n"))
    .filter((line) => line.trim())
    .filter((zh) => /[A-Za-z]{3,}/.test(zh.replace(/\b[IVX]+\b/g, "")));
  assert(bot.logs.length > 50, "the voyage wrote a full ledger");
  assertEqual(
    leaks.length,
    0,
    `lines left in English: ${JSON.stringify(leaks.slice(0, 3))}`,
  );
});

test("the solo bot never saw a mandate", () => {
  assertEqual(bot.sawMandate, false, "no mandates on a Horizon voyage");
});

test("every curio offer was answered, and passes match offers", () => {
  const botPassedNonFinal = botState.assessments.filter(
    (a) => a.result === "passed" && !a.final,
  ).length;
  assertEqual(
    bot.curioDrafts,
    botPassedNonFinal,
    "one curio offer for each earlier leg passed that was reached",
  );
  assertEqual(
    botState.curios.length,
    bot.curioDrafts,
    "one curio kept for each offer answered",
  );
});

test("the bot voyage played every round and settled the earlier Assessment", () => {
  assertEqual(bot.rounds, 8, "all eight Fair Winds rounds played");
  assertEqual(botState.assessments.length, 2, "two Assessments");
  for (const a of botState.assessments.filter((x) => !x.final)) {
    assertEqual(
      a.result !== undefined,
      true,
      `round ${a.round} Assessment was settled before the final settlement`,
    );
  }
  assertEqual(botState.money >= 0, true, "no negative Gold at the end");
});

// Trade Lines through the real purchase path
suite("Trade Lines across a purchase and a save");

test("a lit Loom line discounts the real charge, and a saved voyage keeps its pieces", () => {
  const s = soloHorizon();
  s.phase = 1;
  s.money = 1000;
  s.equippedModules = [MODULES.find((m) => m.id === "silk_monopoly")!];
  s.curios = ["weavers_thimble"];
  s.activeBoonId = "silk_wind";
  assertEqual(lineCounts(s).loom, 3, "module, curio, and boon light Loom");
  const card: ResourceCard = {
    id: 77,
    port: "Quanzhou Port",
    resources: [
      { type: "Hemp", quantity: 2, price: 10 },
      { type: "Silk", quantity: 1, price: 10 },
    ],
    totalCost: 30,
    isProductCard: false,
  };
  s.resourceCards = [card];
  const quote = explainCardPrice(s, card);
  const hempBefore = s.inventory["Hemp"] ?? 0;
  const silkBefore = s.inventory["Silk"] ?? 0;
  const logs: LogLine[] = [];
  purchaseCard(s, card.id, logs);
  assertEqual(s.money, 1000 - quote.final, "the charge is the quote");
  assertEqual(s.inventory["Hemp"], hempBefore + 2, "the Hemp arrived");
  assertEqual(s.inventory["Silk"], silkBefore + 1, "the Silk arrived");

  const loaded = JSON.parse(JSON.stringify(s)) as GameState;
  loaded.activeBoonId = loaded.activeBoonId ?? null;
  assertEqual(lineCounts(loaded).loom, 3, "the saved voyage keeps all pieces");
  assert(lineLit(loaded, "loom", 3), "the capstone is still lit after a load");
});

test("a classic purchase never reads a Trade Line", () => {
  const c = createInitialGameState();
  c.phase = 1;
  c.money = 1000;
  c.equippedModules = [MODULES.find((m) => m.id === "silk_monopoly")!];
  c.curios = ["weavers_thimble"];
  c.activeBoonId = "silk_wind";
  const card: ResourceCard = {
    id: 78,
    port: "Quanzhou Port",
    resources: [
      { type: "Hemp", quantity: 2, price: 10 },
      { type: "Silk", quantity: 1, price: 10 },
    ],
    totalCost: 30,
    isProductCard: false,
  };
  c.resourceCards = [card];
  purchaseCard(c, card.id, []);
  assertEqual(c.money, 970, "classic pays the full 30");
  assertEqual(lineCounts(c).loom, 0, "and counts no pieces");
});

// Captain Origins through the real save pipeline
suite("Captain Origins across a save");

test("a saved origin keeps its applied loadout and its lasting rule", () => {
  const s = createInitialGameState(0, 8, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
    origin: "imperial_clerk",
  });
  beginVoyage(s, ctx, []);
  assertEqual(s.origin, "imperial_clerk", "the voyage opened as the Clerk");
  assertEqual(s.originApplied, true, "the loadout was applied");
  assertEqual(
    s.money,
    difficultyConfig("fair_winds").startingGold - 20,
    "twenty Gold went to the clerks",
  );

  const loaded = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(loaded, { mode: "horizon", solo: true });
  assertEqual(
    loaded.origin,
    "imperial_clerk",
    "the origin survives the reload",
  );
  assertEqual(loaded.originApplied, true, "the loadout stays applied");
  assert(
    Math.abs(demandScale(loaded) - 0.85) < 1e-9,
    "the Clerk's discount still prices every demand after a load",
  );
});

test("a Pilgrim's opening jade survives a save made mid draft", () => {
  const s = createInitialGameState(0, 8, 0, "fair_winds", {
    mode: "horizon",
    solo: true,
    origin: "pilgrim",
  });
  beginVoyage(s, ctx, []);
  assertEqual(s.phase, "curio_draft", "the voyage opens on the Pilgrim's jade");
  assertEqual(s.curioChoices.length, 2, "two pieces are laid out");

  const loaded = JSON.parse(JSON.stringify(s)) as GameState;
  normalizeHorizonFields(loaded, { mode: "horizon", solo: true });
  assertEqual(loaded.origin, "pilgrim", "the origin survives the reload");
  assertEqual(loaded.originCurioDraft, true, "the opening draft is still open");
  assertEqual(loaded.curioChoices.length, 2, "with both pieces still offered");

  const pick = loaded.curioChoices[0];
  chooseCurio(loaded, pick, [], ctx);
  assertEqual(loaded.phase, "chart", "the choice still sails into the chart");
  assert(loaded.curios.includes(pick), "and the chosen piece stays aboard");
});

suite("Assessment handoff, replays and personal bills");

test("a second settlement cannot charge a second bill or skip the reward tray", () => {
  const s = soloHorizon();
  beginVoyage(s, ctx, []);
  s.currentRound = 4;
  s.assessments[0].demand = { kind: "tribute", gold: 45 };
  s.money = 200;
  s.phase = 3;
  s.pirateAttackResolved = true;
  finishSettlement(s, []);
  assertEqual(String(s.phase), "curio_draft", "earned the choice");
  const paid = JSON.stringify(s);
  const messages: LogLine[] = [];
  finishSettlement(s, messages);
  assertEqual(String(s.phase), "curio_draft", "choice is still open");
  assertEqual(JSON.stringify(s), paid, "no extra debit");
  assertEqual(messages.length, 0, "no duplicate notice");
});

test("the Red Sails cannot take a second share on a replayed settlement", () => {
  const s = soloHorizon();
  s.solo = false;
  s.phase = 3;
  s.pirateAttackResolved = true;
  s.money = 100;
  const settle = withFleetVerdict(
    finishSettlement,
    {
      round: 1,
      rescues: {},
      laidUp: [],
      outcome: null,
      assessment: null,
      thefts: [{ userId: "me", amount: 12 }],
    },
    "me",
  );
  settle(s, []);
  const paid = s.money;
  settle(s, []);
  assertEqual(s.money, paid, "one payment and one theft");
});

test("personal spending power reflects unpaid bills only", () => {
  const s = soloHorizon();
  s.money = 100;
  s.fixedCost = 15;
  s.phase = 3;
  s.pirateAttackResolved = true;
  assertEqual(purseAfter(s, s).free, 85, "before settlement");
  finishSettlement(s, []);
  for (const phase of [
    4,
    "module_draft",
    "module_swap",
    "curio_draft",
  ] as const) {
    s.phase = phase;
    assertEqual(
      purseAfter(s, s).free,
      85,
      `maintenance already paid at ${phase}`,
    );
  }
});

function assessmentHtml(after: GameState) {
  return renderToStaticMarkup(
    createElement(
      TooltipProvider,
      null,
      createElement(AssessmentCard, { after }),
    ),
  );
}

function compactAssessment(after: GameState) {
  return renderToStaticMarkup(
    createElement(AssessmentLine, { after, onOpen: () => {} }),
  );
}

test("the Treasury's Tribute is never reserved in a captain's personal purse", () => {
  const s = soloHorizon();
  s.solo = false;
  beginVoyage(s, ctx, []);
  s.currentRound = 4;
  s.assessments[0].demand = { kind: "tribute", gold: 45 };
  s.phase = 3;
  s.money = 40;
  s.fixedCost = 15;
  assertEqual(purseAfter(s, s).free, -20, "ordinary Horizon captain pays");
  s.formation = { epoch: 0, round: 4, ships: 2, raidSeed: "test", wide: false };
  assertEqual(purseAfter(s, s).free, 25, "Treasury pays in a Fleet");
  const html = assessmentHtml(s);
  assert(
    html.includes("Treasury") && !html.includes("Gold short"),
    "no personal warning",
  );
  s.formation.epoch++;
  assertEqual(purseAfter(s, s).free, -20, "stale Fleet cannot waive bills");
});

test("a delivered Levy never hides a subsequent Levy before the Shipyard closes", () => {
  const s = soloHorizon();
  beginVoyage(s, ctx, []);
  s.currentRound = 4;
  for (const a of s.assessments) {
    a.demand = {
      kind: "levy",
      resources: [{ type: "Hemp", required: a.leg + 1 }],
      port: "Quanzhou Port",
      reward: 50,
    };
  }
  startPhase2(s, ctx, []);
  const levy = s.customerCards.find((o) => o.isLevy)!;
  s.inventory.Hemp = 2;
  s.money = 500;
  assert(
    !compactAssessment(s).includes("Levy delivered"),
    "cargo alone is no delivery",
  );
  const marked = planDeliveries(s, [levy.id]).after;
  assert(
    compactAssessment(marked).includes("Levy covered"),
    "marked delivery is a preview",
  );
  assert(
    assessmentHtml(marked).includes("Levy covered"),
    "full tracker agrees with the preview",
  );
  const missed = structuredClone(s);
  completePhase2(missed, []);
  assert(
    compactAssessment(missed).includes("Levy missed"),
    "the board closed without delivery",
  );
  assert(
    assessmentHtml(missed).includes("Levy missed"),
    "the full tracker explains the miss",
  );
  completeOrder(s, levy.id, []);
  assertEqual(levyGoods(s), undefined, "first Levy delivered");
  completePhase2(s, []);
  assert(
    compactAssessment(s).includes("Levy delivered"),
    "the closed board confirms delivery",
  );
  assert(
    !assessmentHtml(s).includes("Deliver at"),
    "the tracker no longer asks for delivery",
  );
  s.pirateAttackResolved = true;
  finishSettlement(s, []);
  assertEqual(levyGoods(s)?.[0]?.needed, 3, "second Levy now visible");
  assert(
    !compactAssessment(s).includes("Levy delivered"),
    "next Levy still outstanding",
  );
});

test("the ledger distinguishes arrears requested from arrears collected", () => {
  const s = soloHorizon();
  beginVoyage(s, ctx, []);
  s.currentRound = 4;
  s.phase = 3;
  s.pirateAttackResolved = true;
  s.money = 25;
  s.assessments[0].demand = { kind: "tribute", gold: 45 };
  finishSettlement(s, []);
  assertEqual(s.tributeArrears, 45, "the first Tribute remains due");
  s.currentRound = 8;
  s.assessments[1].demand = { kind: "feat", feat: "orders", count: 4 };
  s.orderCount = 5; // Under Watch raises the Feat by one.
  s.phase = 3;
  for (const funds of [25, 60]) {
    const game = structuredClone(s);
    game.money = funds;
    const logs: LogLine[] = [];
    finishSettlement(game, logs);
    const request = logs.find(
      (line) => line.key === "assessment.collectsArrears",
    );
    assert(!!request, "arrears explained");
    assert(
      renderLog(request, "en").includes("asks for 45 Gold"),
      "request in English",
    );
    assert(
      renderLog(request, "zh").includes("要求补缴") &&
        renderLog(request, "zh").includes("45"),
      "request in Chinese",
    );
    assertEqual(
      logs.filter((line) => line.key === "assessment.arrearsPaid").length,
      funds === 60 ? 1 : 0,
      "a receipt only when paid",
    );
    assertEqual(
      game.money,
      funds === 60 ? 0 : 10,
      "15 maintenance, then arrears if covered",
    );
  }
});

test("the tracker has no future demand after impoundment", () => {
  const s = createInitialGameState(0, 1, 0, "open_waters", { mode: "horizon" });
  beginVoyage(s, ctx, []);
  s.currentRound = 4;
  s.phase = 3;
  s.pirateAttackResolved = true;
  s.money = 45;
  s.assessments[0].demand = { kind: "tribute", gold: 70 };
  finishSettlement(s, []);
  assertEqual(s.outcome, "impounded", "ended early");
  assertEqual(assessmentHtml(s), "", "no next leg");
});

test("an unmarked Levy or short orders Feat never gets an all clear", () => {
  const s = soloHorizon();
  s.currentRound = 4;
  s.assessments = [
    {
      round: 4,
      leg: 1,
      final: false,
      edict: "customs_censor",
      demand: {
        kind: "levy",
        port: "Quanzhou Port",
        reward: 34,
        resources: [{ type: "Tea", required: 3 }],
      },
    },
  ];
  s.inventory.Tea = 3;
  startPhase2(s, ctx, []);
  const levy = s.customerCards.find((o) => o.isLevy)!;
  assert(mateSays(s, "en").includes("Levy"), "goods aboard still need marking");
  assert(mateSays(s, "zh").includes("征课"), "Chinese warning");
  const marked = planDeliveries(s, [levy.id]);
  assert(
    !unmetDelivery(marked.after),
    "delivery removes the warning immediately",
  );
  const missed = structuredClone(s);
  completePhase2(missed, []);
  assert(mateSays(missed, "en").includes("not delivered"), "board has closed");
  s.assessments[0].demand = { kind: "feat", feat: "orders", count: 3 };
  s.seal = 2;
  s.orderCount = 3;
  assert(mateSays(s, "en").includes("3 of 4"), "the raised order count");
  assert(mateSays(s, "zh").includes("3/4"), "Chinese count");
  s.orderCount++;
  assert(!unmetDelivery(s), "enough orders");
});

test("all eight leg boundaries settle exact and short demands once after reload", () => {
  const rounds = {
    fair_winds: [4, 8],
    open_waters: [4, 8, 12],
    monsoon: [6, 12, 16],
  };
  const upkeep = { fair_winds: 15, open_waters: 18, monsoon: 22 };
  // Only integer ratios in this independent ledger. The Minister keeps both
  // Burdens after an Assessment. The Debtor's toll never takes a multiplier.
  const profiles = [
    ["free_trader", 100, 0],
    ["imperial_clerk", 85, 0],
    ["dragon_debtor", 100, 50],
    ["uncrowned_emperor", 125, 0],
    ["exiled_minister", 150, 0],
  ] as const;
  let checked = 0;
  for (const difficulty of ["fair_winds", "open_waters", "monsoon"] as const)
    for (const [i, round] of rounds[difficulty].entries())
      for (const edict of EDICTS)
        for (const [origin, percent, toll] of profiles)
          for (const seal of [0, 7])
            for (const writ of [false, true]) {
              const final = i + 1 === rounds[difficulty].length;
              const ratio = percent * (seal ? 115 : 100) * (writ ? 80 : 100);
              const gold = Math.ceil((73 * ratio) / 1_000_000);
              const count =
                ratio >= 1_100_000
                  ? Math.max(4, Math.round((3 * ratio) / 1_000_000))
                  : ratio <= 900_000
                    ? Math.min(2, Math.round((3 * ratio) / 1_000_000))
                    : 3;
              const demands: AssessmentDemand[] = [
                { kind: "tribute", gold: 73 },
                { kind: "feat", feat: "hold_gold", gold: 73 },
                { kind: "feat", feat: "orders", count: 3 },
                {
                  kind: "levy",
                  resources: [{ type: "Silk", required: 3 }],
                  port: "Quanzhou Port",
                  reward: 50,
                },
              ];
              for (const demand of demands)
                for (const miss of [0, 1]) {
                  const label = [
                    difficulty,
                    round,
                    edict.id,
                    origin,
                    seal,
                    writ,
                    demand.kind === "feat" ? demand.feat : demand.kind,
                    miss,
                  ].join("/");
                  const g = createInitialGameState(0, 21, 0, difficulty, {
                    mode: "horizon",
                    solo: true,
                    origin,
                    seal,
                  });
                  g.currentRound = round;
                  g.assessments = [
                    {
                      round,
                      final,
                      edict: edict.id,
                      leg: i + 1,
                      demand,
                      ...(origin === "uncrowned_emperor"
                        ? { terms: { other: null } }
                        : {}),
                    },
                  ];
                  const bills = upkeep[difficulty] + (seal ? 3 : 0);
                  if (writ) g.curios = ["imperial_writ"];
                  if (origin === "exiled_minister")
                    g.burdens = ["under_watch", "owed_favor"];
                  g.curioDeck = [
                    "jade_cicada",
                    "spice_scale",
                    "quanzhou_abacus",
                  ];
                  const needsGold = "gold" in demand;
                  if (demand.kind === "levy") {
                    startPhase2(g, ctx, []);
                    const levy = g.customerCards.find((o) => o.isLevy)!;
                    assertEqual(levy.totalItems, count, label);
                    g.inventory.Silk = count - miss;
                    completeOrder(g, levy.id, []);
                  } else if (!needsGold) g.orderCount = count - miss;
                  const held = toll + (needsGold ? gold - miss : 0);
                  g.money = bills + held;
                  g.phase = 3;
                  g.pirateAttackResolved = true;
                  const s = JSON.parse(JSON.stringify(g)) as GameState;
                  normalizeHorizonFields(s, {
                    mode: "horizon",
                    solo: true,
                    seal,
                  });
                  assertEqual(s.fixedCost, bills, label);
                  const before = JSON.stringify(s);
                  const preview = assessmentPreview(s, bills);
                  assert(JSON.stringify(s) === before, label);
                  assertEqual(preview.balanceAfterBills, held, label);
                  assertEqual(
                    preview.verdict,
                    miss ? "failed" : "passed",
                    label,
                  );
                  assertEqual(
                    preview.charge,
                    miss ? 0 : toll + (demand.kind === "tribute" ? gold : 0),
                    label,
                  );
                  const score = s.score;
                  finishSettlement(s, []);
                  assertEqual(
                    s.assessments[0].result,
                    miss ? "failed" : "passed",
                    label,
                  );
                  assertEqual(
                    s.curiosSpent.includes("imperial_writ"),
                    writ,
                    label,
                  );
                  assertEqual(
                    s.money,
                    miss
                      ? held
                      : held - toll - (demand.kind === "tribute" ? gold : 0),
                    label,
                  );
                  assertEqual(s.score - score, final && !miss ? 25 : 0, label);
                  const impounded = !!miss && difficulty !== "fair_winds";
                  assertEqual(s.gameOver, impounded, label);
                  assertEqual(
                    s.tributeArrears,
                    miss && !impounded && !final
                      ? toll + (demand.kind === "tribute" ? gold : 0)
                      : 0,
                    label,
                  );
                  assertEqual(
                    s.burdens.includes("under_watch"),
                    origin === "exiled_minister" ||
                      (!!miss && !impounded && !final),
                    label,
                  );
                  assertEqual(
                    s.curioChoices.length,
                    !miss && !final ? (seal ? 2 : 3) : 0,
                    label,
                  );
                  const settled = JSON.stringify(s);
                  finishSettlement(s, []);
                  assert(JSON.stringify(s) === settled, label);
                  if (final && !impounded) skipUpgrade(s, [], ctx);
                  if (final || impounded)
                    assertEqual(
                      s.outcome,
                      impounded ? "impounded" : "completed",
                      label,
                    );
                  checked++;
                }
            }
  assertEqual(
    checked,
    7680,
    "8 boundaries × 6 Edicts × 5 profiles × 4 modifier pairs × 4 demands × 2 outcomes",
  );
});

// Final report
const ok = summary();
process.exit(ok ? 0 : 1);
