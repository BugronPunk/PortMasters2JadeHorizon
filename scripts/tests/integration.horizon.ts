// =====================================================================
// [HORIZON 01, 03, 04] Integration tests for a solo Horizon Voyage.
//
// Two voyages are driven through the real phase transitions:
//
// 1. A scripted captain on Fair Winds who settles every Assessment on the
//    nose, so the whole Horizon loop runs once end to end: the seeded roll
//    at beginVoyage, the solo skip of bartering, an Assessment every leg,
//    a curio offer after each pass, and the final commendation at the
//    endgame. Every step asserts on the phase the engine actually set.
//
// 2. A bot captain who trades normally, never escorts, and lets the dice
//    fall where they may. Whatever ending it reaches (endgame, bankruptcy,
//    or an impounding, which Fair Winds cannot do), the test only demands
//    that it be honest: the flags agree, no round stalls, and every phase
//    rule the voyage is supposed to hold did hold.
//
// Run with: npx tsx scripts/tests/integration.horizon.ts
// =====================================================================
import { renderLog, type LogLine } from "../../src/lib/game/logEntry";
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
  purchaseCard,
  pendingTiding,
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
import { MODULES } from "../../src/lib/game/constants";
import { translateLogEntry } from "../../src/lib/game/logText";
import { TIDINGS } from "../../src/lib/game/tidings";
import { TIDINGS_ZH } from "../../src/lib/game/tidings.zh";
import {
  createInitialGameState,
  normalizeHorizonFields,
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
  // [HORIZON 02] Every round opens on the Sea Chart. This scripted captain
  // takes the first port offered and sails; the chart's own coverage lives
  // in unit.horizon, this walk only needs the phase to reach the boon draft.
  if (state.phase === "chart") {
    const options = chartOptions(state);
    assert(options.length > 0, "the sea chart must offer a port of call");
    choosePortOfCall(state, options[0].port, logs);
    // [HORIZON 06] A stop may carry a Tiding. This walk takes a choice that
    // cannot grant a curio, so the curio counts below measure the Assessment
    // offers alone; the stories themselves are covered in unit.horizon.
    const story = pendingTiding(state);
    if (story) {
      const safe = story.choices.find((c) =>
        c.outcomes.every((o) =>
          o.effects.every((effect) => effect.kind !== "curio"),
        ),
      );
      resolveTiding(state, ctx, (safe ?? story.choices[0]).id, logs);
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

test("the solo voyage never saw an Imperial Mandate", () => {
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

// =====================================================================
// The bot voyage: normal trading, no escorts, honest ending.
// =====================================================================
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

// [BILINGUAL] The ledger is written in English and translated line by line
// when a Chinese reader opens it. A line the translator does not know falls
// back to English, so a whole voyage is the cheapest net for a new log line
// that shipped without its Chinese.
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

test("a tiding label shared by two stories keeps each story's own Chinese", () => {
  // "Leave it" appears in more than one story. A map keyed by the label
  // alone handed the second story the first story's Chinese line, so the
  // full resolved line is what the translator must key on.
  const fisher = TIDINGS.find((s) => s.id === "fishers_chest")!;
  const scholar = TIDINGS.find((s) => s.id === "drowned_scholar")!;
  const fisherChoice = fisher.choices.find((c) => c.label === "Leave it")!;
  const scholarChoice = scholar.choices.find((c) => c.label === "Leave it")!;
  const fisherLine = `📜 ${fisherChoice.label}. ${fisherChoice.outcomes[0].text}`;
  const scholarLine = `📜 ${scholarChoice.label}. ${scholarChoice.outcomes[0].text}`;
  const fisherZh =
    TIDINGS_ZH.fishers_chest.choices[fisherChoice.id].outcomes[0];
  const scholarZh =
    TIDINGS_ZH.drowned_scholar.choices[scholarChoice.id].outcomes[0];
  assertEqual(
    translateLogEntry(fisherLine, "zh"),
    `📜 ${TIDINGS_ZH.fishers_chest.choices[fisherChoice.id].label}。${fisherZh}`,
    "the fisher's line reads with the fisher's Chinese",
  );
  assertEqual(
    translateLogEntry(scholarLine, "zh"),
    `📜 ${TIDINGS_ZH.drowned_scholar.choices[scholarChoice.id].label}。${scholarZh}`,
    "the scholar's line reads with the scholar's Chinese",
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

// =====================================================================
// Trade Lines through the real purchase path
// =====================================================================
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

// =====================================================================
// [HORIZON 07] Captain Origins through the real save pipeline
// =====================================================================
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

// =====================================================================
// Final report
// =====================================================================
const ok = summary();
process.exit(ok ? 0 : 1);
