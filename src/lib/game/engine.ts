// Game engine public entry point (barrel). Import from here rather than from
// ./engine/* modules unless you are inside ./engine/.
//
// The engine lives in ./engine/*, one module per subsystem. Dependency flow
// is one way: core has no dependencies; pricing builds on core; market on
// core and pricing; orders and plan on those; workers, barter, pirates and
// aid are leaves; horizon imports only core and the content tables, and
// never another subsystem, since pricing, market, orders, workers, boons and
// pirates all read activeChartTrait from it; lifecycle sits on top and is
// imported by nothing else.

// Primitives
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

// Pricing, taxes and wages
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
  hireQuote,
  incomeTaxRate,
  lacquerLedgerWaives,
  maintenanceDue,
  maintenanceExtras,
  minFreight,
  type ExpectedPrice,
  type PriceBreakdown,
} from "./engine/pricing";

// Phase 1: the port market
export {
  applyHarborPulse,
  applyTidewatchSurge,
  completePhase1,
  portCheapens,
  purchaseCard,
  startPhase1,
  tallyPurchasesByResource,
} from "./engine/market";

// Phase 2: the trade manifest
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

// Marking lots and orders before paying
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

// Barter
export {
  acceptBarterOffer,
  completeBarterPhase,
  postBarterOffer,
  refundBarterOffer,
  settleBarterTrade,
} from "./engine/barter";

// Artisans
export {
  assignTask,
  fireWorker,
  hireWorker,
  payMaintenance,
  payWages,
  batchSize,
  processProduction,
} from "./engine/workers";

// Boons and ship modules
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

// Pirates and escorts
export {
  escortAvailable,
  escortCost,
  hireEscort,
  raidChance,
  raidRisk,
  raidsTwice,
  raidOutcome,
  resolvePirateAttack,
} from "./engine/pirates";

// Horizon Voyages: Sea Chart, Assessments, Jade Curios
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

// Captain Origins
export {
  PILGRIM_CURIO_CHOICES,
  PRINCE_CURIOS,
  applyOrigin,
  originGoldDelta,
} from "./engine/origins";

// Cross captain Gold: loans, backing, convoy ventures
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

// Voyage lifecycle and phase orchestration
export {
  beginVoyage,
  chooseCurio,
  completePhase2,
  finishOriginDraft,
  finishSettlement,
  merchantRatingForScore,
  phaseLabel,
  phaseLabelFor,
  restartGame,
  setSail,
  showWelcome,
  skipUpgrade,
  snapToCheckpoint,
} from "./engine/lifecycle";
