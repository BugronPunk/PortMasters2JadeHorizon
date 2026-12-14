// =====================================================================
// The voyage's spine: what happens at the end of a round, how the phases
// chain into one another, and how a voyage begins, concludes and restarts.
//
// Everything here is orchestration. Each function's job is to call into
// the subsystems in the right order and move state.phase along, which is
// why this module imports from nearly every sibling and none of them
// import back. That one way flow is deliberate: the subsystems stay
// independently testable, and the sequencing lives in exactly one place.
//
// nextPhase and snapToCheckpoint are the two dispatch tables. The first
// advances a captain one step from wherever they are; the second drops a
// captain straight onto a given round and phase, which is what lets
// someone joining a room mid voyage land where everyone else already is
// rather than back at round 1.
// =====================================================================
import {
  APP_NAME,
  MERCHANT_RATINGS,
  type MerchantRating,
  type OriginId,
} from "../constants";
import {
  DEFAULT_DIFFICULTY,
  type Difficulty,
  type VoyageMode,
} from "../difficulty";
import {
  createInitialGameState,
  type GameContext,
  type GameState,
} from "../types";
import { settleOutstandingDebts } from "./aid";
import { completeBarterPhase } from "./barter";
import { startBoonDrafting } from "./boons";
import {
  chartOptions,
  choosePortOfCall,
  currentAssessment,
  dealCurioOffer,
  describeDemand,
  impoundsOnFail,
  pendingTiding,
  rollHorizonVoyage,
  settleAssessment,
  spendJadeCicada,
  startCharting,
  takeCurio,
} from "./horizon";
import { completePhase1, startPhase1 } from "./market";
import { startPhase2 } from "./orders";
import { applyOrigin } from "./origins";
import { resolvePirateAttack } from "./pirates";
import {
  calcIncomeTax,
  incomeTaxModuleFactor,
  incomeTaxRate,
  lacquerLedgerWaives,
} from "./pricing";
import { payMaintenance, payWages, processProduction } from "./workers";

// [HORIZON 02] ctx is optional on the two settlement entry points so the
// chart's seed stream can be reached from the UI without forcing every
// existing test call site to grow an argument. Without it the chart falls
// back to its own fixed seed, which is still deterministic.
function endRound(state: GameState, logs: string[], ctx?: GameContext) {
  logs.push(`\n📊=== Round ${state.currentRound} Summary ===`);
  logs.push(`💰 Revenue this round: ${state.roundRevenue} Gold`);
  // roundCosts is already the round's whole bill: every purchase, every
  // order's freight, and the wages and maintenance paid in Phase 3 each add
  // to it as they happen. The original build added wages and maintenance on
  // top of it a second time, which overstated this total and shrank the
  // profit income tax is charged on. Freight is the part no other ledger
  // field tracks, so it is whatever the other three leave.
  const totalCost = state.roundCosts;
  const freight =
    totalCost -
    state.materialCosts -
    state.workerWages -
    state.maintenanceCosts -
    state.otherCosts;
  logs.push(`💸 Total Cost this round: ${totalCost} Gold`);
  logs.push(`   🔧 Maintenance: ${state.maintenanceCosts} Gold`);
  logs.push(`   📦 Materials: ${state.materialCosts} Gold`);
  logs.push(`   ⚓ Freight: ${freight} Gold`);
  // Only shown when a Tiding loss or a temple purchase landed this round, so
  // the familiar four line ledger is unchanged for every other captain.
  if (state.otherCosts > 0)
    logs.push(`   🧾 Other Costs: ${state.otherCosts} Gold`);
  logs.push(`   👥 Wages: ${state.workerWages} Gold`);
  const preTax = state.roundRevenue - totalCost;
  logs.push(`📈 Pre tax Profit: ${preTax} Gold`);
  const tax = calcIncomeTax(state, preTax);
  if (tax > 0) {
    state.money -= tax;
    state.incomeTaxPaid += tax;
    // The rate charged: the nominal rate with the module scales applied, so a
    // captain reads the percentage that was taken, e.g. 12% under Smuggler's
    // Hold. Flooring the tax to whole Gold can move tax / preTax off this
    // figure, so the log reads the rate itself rather than dividing.
    const rate = Math.round(
      incomeTaxRate(state) * incomeTaxModuleFactor(state) * 100,
    );
    logs.push(`🏛️ Income Tax Paid (${rate}%): ${tax} Gold`);
  } else if (preTax > 0 && lacquerLedgerWaives(state))
    logs.push(
      "📒 Lacquer Ledger: three or more orders this round, so no income tax is due",
    );
  else logs.push("🏛️ No profit, no income tax due");
  // vatPaid runs for the whole voyage (the endgame adds it to the total
  // taxes paid), so it is labeled as the running total it is.
  if (state.vatPaid > 0)
    logs.push(`🧾 VAT paid so far this voyage: ${state.vatPaid} Gold`);

  state.modifierFlags = {};
  state.activeBoonId = null;
  state.phase2DemandTags = [];
  state.revealedIntel = [];
  state.roundRevenue = 0;
  state.roundCosts = 0;
  state.maintenanceCosts = 0;
  state.materialCosts = 0;
  state.workerWages = 0;
  state.otherCosts = 0;
  state.currentRound++;
  if (state.currentRound > state.maxRounds) {
    settleOutstandingDebts(state, logs);
    endGame(state, logs);
    return;
  }
  logs.push(`\n🔄=== Preparing for Round ${state.currentRound} ===`);
  state.phase = 0;
  state.purchaseCount = 0;
  state.orderCount = 0;
  state.resourceCards = [];
  state.customerCards = [];
  state.purchasedCards = [];
  state.completedOrders = [];
  // [HORIZON 02] A Horizon round opens on the Sea Chart; choosing the port
  // of call is what leads into the Boon draft.
  if (state.mode === "horizon") startCharting(state, logs, ctx);
  else startBoonDrafting(state, logs);
}

export function completePhase2(state: GameState, logs: string[]) {
  if (state.orderCount === 0) logs.push("⏭️ Trade Transaction skipped");
  else
    logs.push(
      `✅ Trade Transaction ended, completed ${state.orderCount} trade${state.orderCount === 1 ? "" : "s"}`,
    );
  startPhase3(state, logs);
}

function startPhase3(state: GameState, logs: string[]) {
  state.phase = 3;
  logs.push("\n👥=== Processing Artisan Production ===");
  processProduction(state, logs);
}

// Pays wages then maintenance in one confirmed step (the financial aid
// request, if a captain needed one, has already happened by the time this
// is called), bankrupting only if either still can't be covered. Replaces
// the old split where wages were deducted the instant Phase 3 started and
// only maintenance waited for a click, since that split left no room for
// a captain to react before wages alone could force a bankruptcy.
//
// [HORIZON 03, 04] On a Horizon Voyage two things join the end of it. A Jade
// Cicada aboard turns the first bankruptcy into a 0 Gold survival, covering
// whatever is left of this settlement's bills. Then, on the last round of a
// leg, the Imperial Assessment is settled: a failure that impounds ends the
// voyage here, and a pass before the final leg offers a choice of curios
// before the Shipyard.
export function finishSettlement(state: GameState, logs: string[]) {
  logs.push("\n💰=== Paying Artisan Wages ===");
  let saved = false;
  const wageResult = payWages(state, logs, false);
  if (wageResult === "bankruptcy") {
    if (!spendJadeCicada(state, "wages", logs)) {
      logs.push("💥 Reputation collapsed, forced bankruptcy!");
      return goBankrupt(state, logs);
    }
    saved = true;
  }
  logs.push(`\n🔧=== Round ${state.currentRound} · Phase 3: Settlement ===`);
  if (saved) {
    // The Cicada's creditors have already taken everything, so the round's
    // maintenance is waived with the rest of the bills. Named in the log
    // rather than left to a "no Gold left" line.
    logs.push(
      "🪲 The Jade Cicada's creditors waive this round's ship maintenance as well.",
    );
  } else {
    const maintResult = payMaintenance(state, logs, false);
    if (
      maintResult === "bankruptcy" &&
      !spendJadeCicada(state, "maintenance", logs)
    ) {
      logs.push("⚠️ Funds depleted! Cannot continue sailing...");
      return goBankrupt(state, logs);
    }
  }
  const assessment = currentAssessment(state);
  const verdict = settleAssessment(state, logs);
  if (verdict === "failed" && impoundsOnFail(state)) {
    impound(state, logs);
    return;
  }
  if (
    verdict === "passed" &&
    assessment &&
    !assessment.final &&
    dealCurioOffer(state, logs)
  ) {
    return;
  }
  startPhase4(state, logs);
}

// Bankruptcy ends this captain's voyage immediately, exactly as an impound
// does, so outstanding loans are settled here too. Without this call the
// server never hears the loan close: the lender is never credited what the
// purse could cover, and a Backer's pledge is neither returned nor called.
function goBankrupt(state: GameState, logs: string[]) {
  settleOutstandingDebts(state, logs);
  state.gameOver = true;
  state.phase = "bankruptcy";
  state.outcome = "bankrupt";
}

// [HORIZON 03] A failed Assessment on Open Waters or Monsoon Season. The
// voyage ends on the endgame screen with the impounded outcome, rather than in
// a terminal phase of its own, so the server's roster and conclusion checks
// (which know "endgame" and "bankruptcy") need nothing new to recognise it.
// Loans are settled exactly as they would be at the end of the final round,
// since the lender is owed the same either way.
// [FLEET 04] Exported, unchanged, so a fleet that fails its shared Assessment
// impounds each captain's ship through this same ending.
export function impound(state: GameState, logs: string[]) {
  logs.push("⛓️ The assessor impounds your ship. The voyage ends here.");
  settleOutstandingDebts(state, logs);
  state.gameOver = true;
  state.phase = "endgame";
  state.outcome = "impounded";
  logs.push("\n" + "=".repeat(50));
  logs.push(`🎮 ${APP_NAME} · Voyage Impounded`);
  logs.push(`💰 Final Funds: ${state.money} Gold`);
  logs.push(`🏆 Final Reputation: ${state.score}`);
  logs.push("=".repeat(50));
}

// [HORIZON 04] Keeps the chosen curio and moves on to the Shipyard. A choice
// that was never offered changes nothing. [HORIZON 07] The Pilgrim's opening
// choice is the one exception: it opens the voyage's first Sea Chart instead.
export function chooseCurio(
  state: GameState,
  id: string,
  logs: string[],
  ctx?: GameContext,
) {
  if (!takeCurio(state, id, logs)) return;
  if (state.originCurioDraft) {
    state.originCurioDraft = false;
    startCharting(state, logs, ctx);
    return;
  }
  startPhase4(state, logs);
}

function startPhase4(state: GameState, logs: string[]) {
  state.phase = 4;
  logs.push(
    `\n🚢=== Round ${state.currentRound} · Phase 4: Shipyard & Modules ===`,
  );
}

export function skipUpgrade(
  state: GameState,
  logs: string[],
  ctx?: GameContext,
) {
  logs.push("⏭️ Skipped Shipyard Actions");
  endRound(state, logs, ctx);
}

// The single lookup behind both the Endgame log line below and the
// Endgame screen's rating badge (see GamePhasePanel.tsx), so the two
// never drift the way they briefly did before this was pulled out: the
// screen was missing the "defaulted on a loan" case entirely, still
// showing a captain's score tier as if nothing had happened.
// MERCHANT_RATINGS is ordered highest threshold first, so the first
// match scanning down the list is always the correct tier.
export function merchantRatingForScore(score: number): MerchantRating {
  return (
    MERCHANT_RATINGS.find((r) => score >= r.minScore) ??
    MERCHANT_RATINGS[MERCHANT_RATINGS.length - 1]
  );
}

function endGame(state: GameState, logs: string[]) {
  state.gameOver = true;
  state.phase = "endgame";
  // [HORIZON 03] The ending the server crowns and grants merits from. A
  // default reaches this screen too, which is why it needs saying.
  state.outcome = state.defaultedDebt ? "defaulted" : "completed";
  logs.push("\n" + "=".repeat(50));
  logs.push(`🎮 ${APP_NAME} · Game Over!`);
  logs.push(`💰 Final Funds: ${state.money} Gold`);
  logs.push(`🏆 Final Reputation: ${state.score}`);
  logs.push(`🧾 Total Taxes Paid: ${state.vatPaid + state.incomeTaxPaid} Gold`);
  let rating: string;
  if (state.defaultedDebt) {
    rating = "💥 Defaulted on a Loan";
  } else {
    const r = merchantRatingForScore(state.score);
    rating = `${r.icon} ${r.label}`;
  }
  logs.push(`📈 Rating: ${rating}`);
  logs.push("=".repeat(50));
}

export function restartGame(
  state: GameState,
  logs: string[],
  startingGoldBonus: number = 0,
  renownLevel: number = 1,
  voyageEpoch: number = 0,
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
  voyage: {
    mode?: VoyageMode;
    solo?: boolean;
    origin?: OriginId;
    seal?: number;
    seedBase?: string;
    dailyKey?: string | null;
  } = {
    mode: state.mode,
    solo: state.solo,
    // [HORIZON 07] A restart keeps the origin the captain sailed in with,
    // the same way it keeps the room's tier; the lobby can change it before
    // the next start.
    origin: state.origin ?? undefined,
  },
) {
  const fresh = createInitialGameState(
    startingGoldBonus,
    renownLevel,
    voyageEpoch,
    difficulty,
    // [HORIZON 07] Preserve the captain's origin when the caller does not
    // name a new one, so a room restart never quietly rerolls who they are.
    // [HORIZON 08, 09] The seal and seed identity ride along for the same
    // reason: a restart in a daily or sealed room must not quietly become an
    // unsealed or reseeded voyage.
    {
      ...voyage,
      origin: voyage.origin ?? state.origin ?? undefined,
      seal: voyage.seal ?? state.seal,
      seedBase: voyage.seedBase ?? state.seedBase,
      dailyKey: voyage.dailyKey ?? state.dailyKey,
    },
  );
  Object.assign(state, fresh);
  logs.length = 0;
  showWelcome(state, logs);
}

// [HORIZON 01] The voyage setting sail: what every client runs when the room
// starts. A Horizon Voyage rolls its Assessments and curio order first, and
// announces where the assessor will be waiting.
export function beginVoyage(
  state: GameState,
  ctx: GameContext,
  logs: string[],
) {
  if (state.mode === "horizon") {
    rollHorizonVoyage(state, ctx);
    // [HORIZON 07] The chosen origin's loadout and rule take effect before
    // the first chart is drawn, so its starting goods and Gold are already
    // aboard when the first port is picked.
    applyOrigin(state, logs);
    logs.push("\n⚖️=== The Emperor's Assessments ===");
    for (const a of state.assessments) {
      logs.push(
        `• Round ${a.round}${a.final ? " (final)" : ""}: ${describeDemand(a.demand)}`,
      );
    }
    // [HORIZON 07] The Pilgrim opens on a two curio choice instead of the
    // chart; choosing one sails on into the chart below.
    if (state.phase === "curio_draft") return;
    // [HORIZON 02] The first round opens on the chart too.
    startCharting(state, logs, ctx);
    return;
  }
  startBoonDrafting(state, logs);
}

export function showWelcome(state: GameState, logs: string[]) {
  state.phase = 0;
  logs.push("=".repeat(50));
  logs.push(`⚓ Welcome to ${APP_NAME}!`);
  logs.push("🚢 Sail across ports, build your business empire!");
  logs.push("👥 Hire artisans to craft valuable goods for higher profits!");
  logs.push("=".repeat(50));
}

// [HORIZON 02] Leaves the chart for the Boon draft. The Sea Chart's Set
// Sail button and the generic Next fallback both run this, and with no port
// chosen it sails with the first offered one, so a click can never strand
// the room on a phase whose only exit is a choice.
// [HORIZON 06] A stop's Tiding is answered before the ship sails: a pending
// story holds the helm, because its card is the one thing on this screen a
// captain must read before the round begins.
export function setSail(state: GameState, logs: string[]) {
  if (state.phase !== "chart") return;
  if (!state.portOfCall) {
    const options = chartOptions(state);
    const first = options[0];
    // With a real choice on the table, say the course was taken by default
    // rather than letting the first card look like the captain's own pick.
    if (first && options.length > 1)
      logs.push(
        `⚓ No port was chosen, so the ship sails for ${first.port}, the first on the chart.`,
      );
    if (first) choosePortOfCall(state, first.port, logs);
  }
  if (!state.portOfCall || pendingTiding(state)) return;
  startBoonDrafting(state, logs);
}

export function nextPhase(state: GameState, ctx: GameContext, logs: string[]) {
  if (state.phase === "chart") {
    // [HORIZON 02] Sails as if Set Sail were pressed with the first card
    // selected, rather than letting the generic Next button stall the room.
    setSail(state, logs);
  } else if (state.phase === 1) completePhase1(state, logs);
  // No refunds here: this generic fallback is only reached via the
  // control bar "Next Phase" button / Ctrl+N, which a captain who has
  // actually posted a barter offer wouldn't use without first visiting the
  // Barter phase panel itself (whose own "Finish Barter" button passes
  // the real refund list, see GamePhasePanel.tsx).
  else if (state.phase === "barter") completeBarterPhase(state, [], logs);
  else if (state.phase === "worker_mgmt") startPhase2(state, ctx, logs);
  else if (state.phase === 2) completePhase2(state, logs);
  else if (state.phase === 3) {
    if (!state.pirateAttackResolved) resolvePirateAttack(state, logs);
    else finishSettlement(state, logs);
  } else if (state.phase === 4) skipUpgrade(state, logs, ctx);
}

// A captain joining a room for the first time should drop into the voyage
// wherever the room currently is rather than back at round 1, otherwise
// they'd never be able to ready up for the same checkpoint as everyone
// else (see the ready check protocol in src/server/realtime.ts). This runs
// the same setup calls a normal transition would, just once, up front, so
// a fresh captain lands on a fully formed phase (cards generated, etc.)
// instead of an empty one.
export function snapToCheckpoint(
  state: GameState,
  ctx: GameContext,
  round: number,
  phaseStr: string,
  logs: string[],
): void {
  state.currentRound = round;
  // [HORIZON 03] A captain landing mid voyage still needs the Assessments
  // everyone else rolled at the start; the roll is idempotent and seeded.
  rollHorizonVoyage(state, ctx);
  // Apply the captain's starting Origin once so late joiners receive their
  // starting Gold/equipment just like captains who launched from phase 0.
  if (state.mode === "horizon" && !state.originApplied) {
    applyOrigin(state, logs);
  }
  switch (phaseStr) {
    case "chart":
      startCharting(state, logs, ctx);
      return;
    case "5":
      startBoonDrafting(state, logs);
      return;
    case "1":
      startPhase1(state, ctx, logs);
      return;
    case "barter":
      state.phase = "barter";
      return;
    case "worker_mgmt":
      state.phase = "worker_mgmt";
      return;
    case "2":
      startPhase2(state, ctx, logs);
      return;
    case "3":
      startPhase3(state, logs);
      return;
    case "4":
      startPhase4(state, logs);
      return;
    default:
      return;
  }
}

// Human readable label for the current phase (for the multiplayer status
// panel and the player detail popup). Takes just the two fields it needs
// rather than a full GameState so it can also describe the lighter weight
// snapshot used for someone else's detail popup.
export function phaseLabel(state: {
  phase: GameState["phase"];
  currentRound: GameState["currentRound"];
}): string {
  switch (state.phase) {
    case 0:
      return "In Harbor";
    case "chart":
      return `R${state.currentRound} · Sea Chart`;
    case 5:
      return "Boon Draft";
    case 1:
      return `R${state.currentRound} · Port Purchase`;
    case "barter":
      return `R${state.currentRound} · Barter`;
    case "worker_mgmt":
      return `R${state.currentRound} · Artisan Management`;
    case 2:
      return `R${state.currentRound} · Trade Transaction`;
    case 3:
      return `R${state.currentRound} · Settlement`;
    case 4:
      return `R${state.currentRound} · Shipyard`;
    case "module_draft":
      return "Module Draft";
    case "module_swap":
      return "Module Swap";
    case "curio_draft":
      return "Curio Draft";
    case "bankruptcy":
      return "Bankrupt";
    case "endgame":
      return "Voyage Complete";
    default:
      return "Sailing";
  }
}

// [BILINGUAL] The same label in Chinese, read by every screen that can run
// in the harbor's other tongue. Kept beside the English one so the two
// can never drift phase by phase.
function phaseLabelZh(state: {
  phase: GameState["phase"];
  currentRound: GameState["currentRound"];
}): string {
  switch (state.phase) {
    case 0:
      return "停泊港内";
    case "chart":
      return `第${state.currentRound}回合 · 海图`;
    case 5:
      return "福缘抽取";
    case 1:
      return `第${state.currentRound}回合 · 港口采购`;
    case "barter":
      return `第${state.currentRound}回合 · 易物`;
    case "worker_mgmt":
      return `第${state.currentRound}回合 · 匠人管理`;
    case 2:
      return `第${state.currentRound}回合 · 交易阶段`;
    case 3:
      return `第${state.currentRound}回合 · 结算`;
    case 4:
      return `第${state.currentRound}回合 · 船坞`;
    case "module_draft":
      return "船只模块抽取";
    case "module_swap":
      return "船只模块更换";
    case "curio_draft":
      return "珍玩抽选";
    case "bankruptcy":
      return "破产";
    case "endgame":
      return "航程结束";
    default:
      return "航行中";
  }
}

export function phaseLabelFor(
  state: {
    phase: GameState["phase"];
    currentRound: GameState["currentRound"];
  },
  locale: "en" | "zh",
): string {
  return locale === "zh" ? phaseLabelZh(state) : phaseLabel(state);
}
