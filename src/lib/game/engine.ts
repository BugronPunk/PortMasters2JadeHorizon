// =====================================================================
// PortMasters 2: Jade Horizon: Lords of the Silk Road game engine
//
// Ported faithfully from the original single player build. Wording, log
// messages, balance, and phase flow follow that build wherever this project
// has not deliberately fixed or extended them.
//
// [ONLINE EXTENSION] The one behavioral addition is a seedable PRNG
// (mulberry32) used for the session economy. Port market cards, trade
// orders, and the Broker's intel pool are generated deterministically from
// (roomId + userId + voyageEpoch + round), so each captain has their own
// market, orders, and intel: reproducible on reload, different from every
// other captain, and rerolled into a brand new voyage whenever the host
// restarts (which bumps voyageEpoch, see prisma/schema.prisma and
// src/lib/useGameSession.ts). Each captain's gold, reputation, inventory,
// workers, and personal luck (Salvage Crane refunds, Tax Evasion audits,
// boon offerings) are their own too.
//
// One new gameplay skill, Broker's Favor, is layered on top of the faithful
// port: a Renown gated, once per voyage guaranteed buyer (see
// callBrokersFavor). It draws with a captain's own live randomness, so it
// stays personal and never perturbs their seeded market.
//
// =====================================================================
// This file is now a barrel. The engine itself lives in ./engine/*, one
// module per subsystem, matching how ./backing.ts, ./convoy.ts and the
// rest of this directory were already organized. Nothing moved between
// subsystems and no behavior changed; the split is purely about where
// the code sits.
//
// The barrel exists so that the dozens of files importing
// `@/lib/game/engine` never had to change, and so that this stays the one
// public entry point to the engine. Import from here, not from the
// individual modules, unless you are inside ./engine/ yourself.
//
// The dependency flow is one way and worth preserving:
//
//   core            no dependencies, used by nearly everything
//   pricing         core
//   market          core, pricing
//   orders          core, pricing, market
//   plan            core, pricing, market, orders, horizon
//   workers         core, pricing
//   barter          core
//   pirates         core
//   aid             owns the shared helper Reputation ceiling
//   backingState    aid
//   convoyState     no engine dependencies
//   boons           market
//   horizon         core (the Sea Chart, Assessments and Jade Curios,
//                   [HORIZON 02, 03, 04]). It NEVER imports a subsystem
//                   back: pricing, market, orders, workers, boons and
//                   pirates all read activeChartTrait from it, so a
//                   horizon import of any of them would close a cycle.
//   lifecycle       imports from nearly all of the above, and nothing
//                   imports from it
//
// Only lifecycle sits at the top, because only lifecycle sequences the
// others. Adding an import that points back down into it would create the
// first cycle in the engine, so please don't.
// =====================================================================

// ========== Primitives ==========
// addOwnedAmount is intentionally absent: it was private to the engine
// before the split and stays private to it now.
export {
  activeEdict,
  canPay,
  fleetEscortCoversPort,
  fleetEscortNear,
  getOwnedAmount,
  hasCurio,
  hasModule,
  moduleSlots,
  hasOrigin,
  lineCounts,
  lineLit,
  sailsInFleet,
  lineThresholds,
} from "./engine/core";

// ========== Pricing, taxes and wages ==========
export {
  brokersFavorCommission,
  calcIncomeTax,
  calcTransportCost,
  calcVAT,
  explainCardPrice,
  explainExpectedPrice,
  explainTransportCost,
  explainVAT,
  getCardFinalCost,
  getHireCost,
  incomeTaxRate,
  lacquerLedgerWaives,
  maintenanceDue,
  maintenanceExtras,
  minFreight,
  type ExpectedPrice,
  type PriceBreakdown,
} from "./engine/pricing";

// ========== Phase 1: the port market ==========
export {
  applyHarborPulse,
  applyTidewatchSurge,
  completePhase1,
  portCheapens,
  purchaseCard,
  startPhase1,
  tallyPurchasesByResource,
} from "./engine/market";

// ========== Phase 2: the trade manifest ==========
export {
  callBrokersFavor,
  claimWordOnTheDocksReward,
  completeOrder,
  isGuaranteedOrder,
  purchaseIntel,
  quoteOrder,
  type OrderQuote,
  rumorQuote,
  rumorUnitCost,
  startPhase2,
} from "./engine/orders";

// ========== Marking lots and orders before paying ==========
export {
  cargoChange,
  goodsShort,
  levyGoods,
  levyLossFrom,
  lotShort,
  planDeliveries,
  planPurchases,
  type DeliveryPlan,
  type PurchasePlan,
} from "./engine/plan";

// ========== Barter ==========
export {
  acceptBarterOffer,
  completeBarterPhase,
  postBarterOffer,
  refundBarterOffer,
  settleBarterTrade,
} from "./engine/barter";

// ========== Artisans ==========
export {
  assignTask,
  fireWorker,
  hireWorker,
  payMaintenance,
  payWages,
  processProduction,
} from "./engine/workers";

// ========== Boons and ship modules ==========
export {
  applyBoon,
  boonDraftPool,
  boonDraftSize,
  boonRerollCost,
  equipModule,
  finalizeModuleSwap,
  handleModuleSelect,
  moduleDraftPool,
  moduleDraftSize,
  moduleSwapFreshCount,
  selectBoon,
  maxShipLevel,
  shipUpgradePrice,
  skipBoon,
  startBoonDrafting,
  startModuleDrafting,
  swapBoonChoices,
  swapModuleChoices,
  upgradeShip,
  type BoonDraftPool,
  type LaterTier,
  type ModuleDraftPool,
} from "./engine/boons";

// ========== Pirates and escorts ==========
export {
  escortAvailable,
  escortCost,
  hireEscort,
  raidChance,
  raidOutcome,
  resolvePirateAttack,
} from "./engine/pirates";

// ========== Horizon Voyages: Sea Chart, Assessments, Jade Curios ==========
export {
  DRAGON_KING_TOLL,
  FINAL_ASSESSMENT_REPUTATION,
  IMPERIAL_WRIT_SCALE,
  MARKET_DAY_EXTRA_LOTS,
  TEMPLE_CURIO_COST,
  TEMPLE_SHED_COST,
  UNDER_WATCH_SCALE,
  activeChartTrait,
  arrearsDue,
  assessmentDues,
  assessmentGoldNeeded,
  assessorPortForLeg,
  chartLeads,
  chartNewPortsForLeg,
  chartOptions,
  chartPortsForLeg,
  chartPreview,
  choosePortOfCall,
  chooseTerms,
  courseLockedThisRound,
  currentAssessment,
  dealCurioOffer,
  demandScale,
  describeDemand,
  describeDues,
  dragonKingDue,
  ensureChart,
  isAssessmentChartRound,
  nextAssessment,
  openTerms,
  pendingTerms,
  pendingTiding,
  portGoods,
  resolveTiding,
  rollHorizonVoyage,
  scaledDemand,
  settleAssessment,
  shedBurdenAtTemple,
  startCharting,
  takeTempleCurio,
  templeCurioCost,
  templeShedCost,
  termsOffered,
  tidingDoneThisRound,
  tidingChoicesFor,
  tidingDraws,
} from "./engine/horizon";

// ========== Captain Origins ==========
export {
  PILGRIM_CURIO_CHOICES,
  PRINCE_CURIOS,
  applyOrigin,
  originGoldDelta,
} from "./engine/origins";

// ========== Cross captain Gold: loans, backing, convoy ventures ==========
export {
  clearRedirectedLoan,
  grantLoan,
  receiveLoan,
  receiveRepayment,
  repayLoan,
  settleOutstandingDebts,
} from "./engine/aid";
export {
  pledgeBacking,
  receiveBackedCoverage,
  receiveBackingOutcome,
} from "./engine/backingState";
export {
  contributeToVenture,
  receiveVentureSettlement,
} from "./engine/convoyState";

// ========== Voyage lifecycle and phase orchestration ==========
export {
  beginVoyage,
  chooseCurio,
  completePhase2,
  finishOriginDraft,
  finishSettlement,
  merchantRatingForScore,
  nextPhase,
  phaseLabel,
  phaseLabelFor,
  restartGame,
  setSail,
  showWelcome,
  skipUpgrade,
  snapToCheckpoint,
} from "./engine/lifecycle";
