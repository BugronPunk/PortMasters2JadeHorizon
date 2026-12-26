import type { LogLine } from "../logEntry";
import {
  MERCHANT_RATINGS,
  type MerchantRating,
  type OriginId,
} from "../constants";
import type { Difficulty, VoyageMode } from "../difficulty";
import {
  createInitialGameState,
  isResumablePhase,
  type GameContext,
  type GameState,
} from "../types";
import { settleOutstandingDebts } from "./aid";
import { carryWind, startBoonDrafting } from "./boons";
import {
  chartOptions,
  choosePortOfCall,
  currentAssessment,
  dealCurioOffer,
  impoundsOnFail,
  pendingTerms,
  pendingTiding,
  rollHorizonVoyage,
  settleAssessment,
  spendJadeCicada,
  startCharting,
  takeCurio,
  openingAssessmentLine,
} from "./horizon";
import { startPhase1 } from "./market";
import { startPhase2 } from "./orders";
import { applyOrigin } from "./origins";
import {
  calcIncomeTax,
  cicadaWaives,
  incomeTaxModuleFactor,
  incomeTaxRate,
  lacquerLedgerWaives,
} from "./pricing";
import { payMaintenance, payWages, processProduction } from "./workers";

function endRound(state: GameState, logs: LogLine[], ctx?: GameContext) {
  logs.push({ key: "round.header", params: { round: state.currentRound } });
  logs.push({ key: "round.revenue", params: { gold: state.roundRevenue } });
  // Wages and maintenance are included in roundCosts. Freight is the residual.
  const totalCost = state.roundCosts;
  const freight =
    totalCost -
    state.materialCosts -
    state.workerWages -
    state.maintenanceCosts -
    state.otherCosts;
  logs.push({ key: "round.totalCost", params: { gold: totalCost } });
  logs.push({
    key: "round.maintenance",
    params: { gold: state.maintenanceCosts },
  });
  logs.push({ key: "round.materials", params: { gold: state.materialCosts } });
  logs.push({ key: "round.freight", params: { gold: freight } });
  if (state.otherCosts > 0)
    logs.push({ key: "round.otherCosts", params: { gold: state.otherCosts } });
  logs.push({ key: "round.wages", params: { gold: state.workerWages } });
  const preTax = state.roundRevenue - totalCost;
  logs.push({ key: "round.preTaxProfit", params: { gold: preTax } });
  const tax = calcIncomeTax(state, preTax);
  if (tax > 0) {
    state.money -= tax;
    state.incomeTaxPaid += tax;
    // Log the actual rate before rounding the charge to whole Gold.
    const rate = Number(
      (incomeTaxRate(state) * incomeTaxModuleFactor(state) * 100).toFixed(1),
    );
    logs.push({ key: "tax.income", params: { percent: rate, gold: tax } });
  } else if (preTax > 0 && lacquerLedgerWaives(state))
    logs.push({ key: "tax.lacquer" });
  else if (preTax > 0 && cicadaWaives(state)) logs.push({ key: "tax.cicada" });
  else if (preTax > 0) logs.push({ key: "tax.tooSmall" });
  else logs.push({ key: "tax.noProfit" });
  if (state.vatPaid > 0)
    logs.push({ key: "tax.vatSoFar", params: { gold: state.vatPaid } });

  const blowing = state.activeBoonId;
  clearRoundLedger(state);
  state.currentRound++;
  if (state.currentRound > state.maxRounds) {
    // There is no next Sea Chart to expire the final stop's Temple locks.
    state.templeUsedRound = null;
    state.templeRiteRound = null;
    settleOutstandingDebts(state, logs);
    endGame(state, logs);
    return;
  }
  logs.push({ key: "round.preparing", params: { round: state.currentRound } });
  carryWind(state, blowing);
  state.phase = 0;
  clearRoundBoards(state);
  if (state.mode === "horizon") startCharting(state, logs, ctx);
  else startBoonDrafting(state, logs);
}

export function clearRoundLedger(state: GameState): void {
  state.modifierFlags = {};
  state.activeBoonId = null;
  state.windBoonId = null;
  state.phase2DemandTags = [];
  state.revealedIntel = [];
  state.roundRevenue = 0;
  state.roundCosts = 0;
  state.maintenanceCosts = 0;
  state.materialCosts = 0;
  state.workerWages = 0;
  state.roundProduction = {};
  state.otherCosts = 0;
}

export function clearRoundBoards(state: GameState): void {
  state.purchaseCount = 0;
  state.orderCount = 0;
  state.resourceCards = [];
  state.customerCards = [];
  state.purchasedCards = [];
  state.completedOrders = [];
}

export function completePhase2(state: GameState, logs: LogLine[]) {
  if (state.phase !== 2) return;
  if (state.orderCount === 0) logs.push({ key: "trade.skipped" });
  else logs.push({ key: "trade.ended", params: { n: state.orderCount } });
  startPhase3(state, logs);
}

function startPhase3(state: GameState, logs: LogLine[]) {
  state.phase = 3;
  logs.push({ key: "crew.production" });
  processProduction(state, logs);
}

// Settle wages and maintenance before testing an Assessment.
export function finishSettlement(state: GameState, logs: LogLine[]) {
  if (state.phase !== 3 || state.gameOver) return;
  logs.push({ key: "crew.wagesHeader" });
  let saved = false;
  const wageResult = payWages(state, logs);
  if (wageResult === "bankruptcy") {
    if (!spendJadeCicada(state, "wages", logs)) {
      logs.push({ key: "bankrupt.reputation" });
      return goBankrupt(state, logs);
    }
    saved = true;
  }
  logs.push({
    key: "settlement.header",
    params: { round: state.currentRound },
  });
  if (saved) {
    logs.push({ key: "settlement.maintenanceWaived" });
  } else {
    const maintResult = payMaintenance(state, logs);
    if (
      maintResult === "bankruptcy" &&
      !spendJadeCicada(state, "maintenance", logs)
    ) {
      logs.push({ key: "bankrupt.funds" });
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

// Both failure endings settle loans so lenders and backers receive the remaining funds.
function goBankrupt(state: GameState, logs: LogLine[]) {
  settleOutstandingDebts(state, logs);
  state.gameOver = true;
  state.phase = "bankruptcy";
  state.outcome = "bankrupt";
}

export function impound(state: GameState, logs: LogLine[]) {
  logs.push({ key: "end.impounded" });
  settleOutstandingDebts(state, logs);
  state.gameOver = true;
  state.phase = "endgame";
  state.outcome = "impounded";
  logs.push({ key: "divider.spaced" });
  logs.push({ key: "end.impoundedTitle" });
  logs.push({ key: "end.funds", params: { gold: state.money } });
  logs.push({ key: "end.reputation", params: { reputation: state.score } });
  logs.push({ key: "divider" });
}

export function chooseCurio(
  state: GameState,
  id: string,
  logs: LogLine[],
  ctx?: GameContext,
) {
  if (!takeCurio(state, id, logs)) return;
  if (state.originCurioDraft) {
    finishOriginDraft(state, logs, ctx);
    return;
  }
  startPhase4(state, logs);
}

// A late Pilgrim resumes the room checkpoint after choosing a Curio.
export function finishOriginDraft(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
) {
  state.originCurioDraft = false;
  state.curioChoices = [];
  const resume = state.originDraftResume;
  state.originDraftResume = null;
  if (resume !== null) {
    state.phase = resume;
    if (resume === 5 && !state.boonChoices.length)
      startBoonDrafting(state, logs);
    if (resume === 2 && !state.customerCards.length)
      startPhase2(state, ctx ?? { seedBase: state.seedBase }, logs);
    return;
  }
  startCharting(state, logs, ctx);
}

function startPhase4(state: GameState, logs: LogLine[]) {
  state.phase = 4;
  logs.push({ key: "shipyard.header", params: { round: state.currentRound } });
}

export function skipUpgrade(
  state: GameState,
  logs: LogLine[],
  ctx?: GameContext,
) {
  if (state.phase !== 4 || state.gameOver) return;
  logs.push({ key: "shipyard.skipped" });
  endRound(state, logs, ctx);
}

// Ratings are ordered by descending score threshold.
export function merchantRatingForScore(score: number): MerchantRating {
  return (
    MERCHANT_RATINGS.find((r) => score >= r.minScore) ??
    MERCHANT_RATINGS[MERCHANT_RATINGS.length - 1]
  );
}

function endGame(state: GameState, logs: LogLine[]) {
  state.gameOver = true;
  state.phase = "endgame";
  state.outcome = state.defaultedDebt ? "defaulted" : "completed";
  logs.push({ key: "divider.spaced" });
  logs.push({ key: "end.title" });
  logs.push({ key: "end.funds", params: { gold: state.money } });
  logs.push({ key: "end.reputation", params: { reputation: state.score } });
  logs.push({
    key: "end.taxes",
    params: { gold: state.vatPaid + state.incomeTaxPaid },
  });
  logs.push(
    state.defaultedDebt
      ? { key: "end.defaulted" }
      : {
          key: "end.rating",
          params: { rating: merchantRatingForScore(state.score).label },
        },
  );
  logs.push({ key: "divider" });
}

export function restartGame(
  state: GameState,
  logs: LogLine[],
  startingGoldBonus: number = 0,
  renownLevel: number = state.renownLevel,
  voyageEpoch: number = state.voyageEpoch,
  difficulty: Difficulty = state.difficulty,
  voyage: {
    mode?: VoyageMode;
    solo?: boolean;
    origin?: OriginId;
    seal?: number;
    seedBase?: string;
    dailyKey?: string | null;
  } = {},
) {
  const fresh = createInitialGameState(
    startingGoldBonus,
    renownLevel,
    voyageEpoch,
    difficulty,
    {
      mode: voyage.mode ?? state.mode,
      solo: voyage.solo ?? state.solo,
      origin: voyage.origin ?? state.origin ?? undefined,
      seal: voyage.seal ?? state.seal,
      seedBase: voyage.seedBase ?? state.seedBase,
      dailyKey:
        voyage.dailyKey === undefined ? state.dailyKey : voyage.dailyKey,
    },
  );
  // Optional effects (including Fleet hooks) can be absent on a fresh
  // voyage. Drop them while keeping the state reference held by the UI.
  for (const key of Object.keys(state))
    if (!Object.hasOwn(fresh, key)) Reflect.deleteProperty(state, key);
  Object.assign(state, fresh);
  logs.length = 0;
  showWelcome(state, logs);
}

export function beginVoyage(
  state: GameState,
  ctx: GameContext,
  logs: LogLine[],
) {
  if (state.phase !== 0 || state.gameOver) return;
  if (state.mode === "horizon") {
    rollHorizonVoyage(state, ctx);
    applyOrigin(state, logs, ctx);
    logs.push({ key: "assessments.title" });
    for (const a of state.assessments)
      logs.push(openingAssessmentLine(state, a));
    if (state.originCurioDraft) return;
    startCharting(state, logs, ctx);
    return;
  }
  startBoonDrafting(state, logs);
}

export function showWelcome(state: GameState, logs: LogLine[]) {
  state.phase = 0;
  logs.push({ key: "divider" });
  logs.push({ key: "welcome.title" });
  logs.push({ key: "welcome.sail" });
  logs.push({ key: "welcome.hire" });
  logs.push({ key: "divider" });
}

// Use the first port if no course was chosen. Pending Tidings and terms block departure.
export function setSail(state: GameState, logs: LogLine[]) {
  if (state.phase !== "chart") return;
  if (!state.portOfCall) {
    const options = chartOptions(state);
    const first = options[0];
    if (first && options.length > 1)
      logs.push({ key: "chart.noPortChosen", params: { port: first.port } });
    if (first) choosePortOfCall(state, first.port, logs);
  }
  if (!state.portOfCall || pendingTiding(state) || pendingTerms(state)) return;
  startBoonDrafting(state, logs);
}

// Initialize the current checkpoint once when joining a voyage in progress.
export function snapToCheckpoint(
  state: GameState,
  ctx: GameContext,
  round: number,
  phaseStr: string,
  logs: LogLine[],
): void {
  state.currentRound = round;
  rollHorizonVoyage(state, ctx);
  if (state.mode === "horizon" && !state.originApplied) {
    applyOrigin(state, logs, ctx);
  }
  // The Incense Clock changes the draft, and the Teahouse Token and
  // Imperial Writ change the order board. Deal these after the choice.
  if (state.originCurioDraft && (phaseStr === "5" || phaseStr === "2")) {
    state.originDraftResume = phaseStr === "5" ? 5 : 2;
    return;
  }
  enterCheckpointPhase(state, ctx, phaseStr, logs);
  if (state.originCurioDraft && isResumablePhase(state.phase)) {
    state.originDraftResume = state.phase;
    state.phase = "curio_draft";
  }
}

function enterCheckpointPhase(
  state: GameState,
  ctx: GameContext,
  phaseStr: string,
  logs: LogLine[],
): void {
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

type PhaseStatus = { phase: string | number; currentRound: number };

export function phaseLabel(state: PhaseStatus): string {
  return phaseLabelFor(state, "en");
}

export function phaseLabelFor(
  { phase, currentRound }: PhaseStatus,
  locale: "en" | "zh",
): string {
  const zh = locale === "zh";
  const round = zh ? `第${currentRound}回合` : `R${currentRound}`;
  switch (String(phase)) {
    case "0":
      return zh ? "停泊港内" : "In Harbor";
    case "chart":
      return `${round} · ${zh ? "海图" : "Sea Chart"}`;
    case "5":
      return zh ? "福缘抽取" : "Boon Draft";
    case "1":
      return `${round} · ${zh ? "港口采购" : "Port Purchase"}`;
    case "barter":
      return `${round} · ${zh ? "易物" : "Barter"}`;
    case "worker_mgmt":
      return `${round} · ${zh ? "匠人管理" : "Artisan Management"}`;
    case "2":
      return `${round} · ${zh ? "交易阶段" : "Trade Transaction"}`;
    case "3":
      return `${round} · ${zh ? "结算" : "Settlement"}`;
    case "4":
      return `${round} · ${zh ? "船坞" : "Shipyard"}`;
    case "module_draft":
      return zh ? "船只模块抽取" : "Module Draft";
    case "module_swap":
      return zh ? "船只模块更换" : "Module Swap";
    case "curio_draft":
      return zh ? "珍玩抽选" : "Curio Draft";
    case "bankruptcy":
      return zh ? "破产" : "Bankrupt";
    case "endgame":
      return zh ? "航程结束" : "Voyage Ended";
    default:
      return zh ? "航行中" : "Sailing";
  }
}
