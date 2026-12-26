// PortMasters 2: Jade Horizon: game state types
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEMS,
  MODULES,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  STARTING_STOCK,
  WORKER_TYPE_IDS,
  canCraft,
  normalizeOrigin,
  type Boon,
  type EdictId,
  type Module,
  type OriginId,
  type WorkerTypeId,
} from "./constants";
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_VOYAGE_MODE,
  difficultyConfig,
  normalizeVoyageMode,
  type Difficulty,
  type VoyageMode,
} from "./difficulty";
import { eligibleBoons, eligibleModules } from "./pools";
import {
  normalizeSeal,
  sealMaintenanceSurcharge,
  sealStartingGoldPenalty,
} from "./seals";

type Phase =
  | 0 // welcome
  | 1 // port purchase
  | 2 // trade orders
  | 3 // maintenance / settlement
  | 4 // shipyard
  | 5 // boon drafting
  // The Sea Chart: the choice of port of call that opens every
  // round of a Horizon Voyage. A classic voyage never reaches it.
  | "chart"
  | "barter"
  | "worker_mgmt"
  | "module_draft"
  | "module_swap"
  // The choice of three Jade Curios after a passed Assessment.
  // Personal, like module_draft: never a room checkpoint.
  | "curio_draft"
  | "bankruptcy"
  | "endgame";

const RESUMABLE_PHASES: readonly Phase[] = [
  1,
  2,
  3,
  4,
  5,
  "chart",
  "barter",
  "worker_mgmt",
  "module_draft",
  "module_swap",
];

export function isResumablePhase(value: unknown): value is Phase {
  return (RESUMABLE_PHASES as readonly unknown[]).includes(value);
}

export type VoyageOutcome =
  "completed" | "bankrupt" | "defaulted" | "impounded";

const VOYAGE_OUTCOMES: readonly VoyageOutcome[] = [
  "completed",
  "bankrupt",
  "defaulted",
  "impounded",
];

export function normalizeVoyageOutcome(value: unknown): VoyageOutcome | null {
  return VOYAGE_OUTCOMES.includes(value as VoyageOutcome)
    ? (value as VoyageOutcome)
    : null;
}

// What an Imperial Assessment asks for. Stored as rolled, before
// Under Watch or the Imperial Writ adjust it; scaledDemand in
// ./engine/horizon applies those at the moment they matter.
export type AssessmentDemand =
  | { kind: "tribute"; gold: number }
  | {
      kind: "levy";
      port: string;
      resources: { type: string; required: number }[];
      reward: number;
    }
  | { kind: "feat"; feat: "orders"; count: number }
  | { kind: "feat"; feat: "hold_gold"; gold: number };

export type Assessment = {
  leg: number;
  round: number;
  final: boolean;
  demand: AssessmentDemand;
  edict: EdictId;
  result?: "passed" | "failed";
  // The Uncrowned Emperor can choose between two demands.
  terms?: { other: AssessmentDemand | null };
};

export type ChartTrait =
  | "market_day"
  | "shipyard"
  | "guild_hall"
  | "customs_house"
  | "pirate_waters"
  | "temple"
  | "mirage"
  | "divine_wind"
  | "dry_island";

export const WANDERING_TRAITS: readonly ChartTrait[] = [
  "market_day",
  "shipyard",
  "guild_hall",
  "customs_house",
  "pirate_waters",
  "temple",
];

// The ports whose trait never changes, whichever leg charts them.
export const STANDING_TRAITS: Readonly<Record<string, ChartTrait>> = {
  "Dengzhou Port": "mirage",
  "Hakata Port": "divine_wind",
  "Hormuz Port": "dry_island",
};

export const CHART_TRAITS: readonly ChartTrait[] = [
  ...WANDERING_TRAITS,
  ...Object.values(STANDING_TRAITS),
];

// Display copy for the chart cards and the log. The effects themselves live
// in the functions that charge them, never here.
export const CHART_TRAIT_INFO: Record<
  ChartTrait,
  { name: string; icon: string; desc: string; nameZh?: string; descZh?: string }
> = {
  market_day: {
    name: "Market Day",
    icon: "🎪",
    desc: "Two extra cargo lots are offered at this port.",
    nameZh: "集市日",
    descZh: "本港市场多出两批货物。",
  },
  shipyard: {
    name: "Shipyard",
    icon: "🛠️",
    desc: "Ship upgrades cost 25% less here, and the Ship Module draft offers up to four choices.",
    nameZh: "船坞",
    descZh: "在此升级船只便宜25%，船只模块抽选最多有4个选项。",
  },
  guild_hall: {
    name: "Guild Hall",
    icon: "🏘️",
    desc: "Artisans hired here arrive skilled.",
    nameZh: "会馆",
    descZh: "在此雇得的匠人，一到手便是熟练匠。",
  },
  customs_house: {
    name: "Customs House",
    icon: "🧾",
    desc: "Rumors are free here, and the income tax rate rises by 5 percentage points.",
    nameZh: "税关",
    descZh: "牙行密语免费，所得税高出五个百分点。",
  },
  pirate_waters: {
    name: "Pirate Waters",
    icon: "🏴‍☠️",
    desc: "Raid odds rise by 10 percentage points before reductions, and orders pay 20% more.",
    nameZh: "海盗水域",
    descZh: "各项减免之前，海盗袭扰概率高出十个百分点；订单报酬多两成。",
  },
  temple: {
    name: "Temple",
    icon: "⛩️",
    desc: "Pay to shed a Burden, buy a Jade Curio from up to two choices, or do both. The Pilgrim sheds a Burden for free.",
    nameZh: "庙宇",
    descZh:
      "付费卸下一重负担，或从最多两件玉制珍玩中买下一件，也可两样都办。朝圣香客卸下负担免费。",
  },
  mirage: {
    name: "The Mirage",
    icon: "🌁",
    desc: "A city shimmers above the sea, and a Tiding always waits here.",
    nameZh: "海市蜃楼",
    descZh: "海上浮现楼阁幻影，此港必有一则见闻等候。",
  },
  divine_wind: {
    name: "Divine Wind",
    icon: "🌪️",
    desc: "The storm that sank two invasion fleets still guards this bay: no pirate raid can reach you here.",
    nameZh: "神风",
    descZh: "昔日倾覆两支远征舰队的风暴仍守着这片海湾，海盗袭扰不到此处。",
  },
  dry_island: {
    name: "Dry Island",
    icon: "🏜️",
    desc: "Every jar of water is shipped in, so maintenance costs 5 Gold more, and orders pay 10% more.",
    nameZh: "无水之岛",
    descZh: "岛上滴水皆由船运，维护费多5金币，订单报酬多一成。",
  },
};

// One card of a chart column: the port, the ports reachable
// from it next round, and the Tiding that waits there, if one does. The
// chart draws where a port leads, and always says it in words as well.
export type ChartPort = {
  port: string;
  leads: string[];
  // The Tiding at this stop, by id (see ./tidings). Rolled with
  // the chart on the same stream, so a reload never moves or rerolls it.
  tiding?: string;
};

// One leg's whole chart, rolled once when the leg begins on the `chart`
// stream. Columns line up with the leg's rounds; the final column holds the
// Assessment port alone.
export type VoyageChart = {
  leg: number;
  rounds: number[];
  columns: ChartPort[][];
  traits: Record<string, ChartTrait>;
};

// One port actually sailed, kept for the Almanac's route page.
type RouteStep = {
  round: number;
  port: string;
};

// Formation bonuses use this round or the previous round for Spread.
export type FormationHook = {
  epoch: number;
  round: number;
  // Ships at this captain's port this round, this captain included.
  ships: number;
  // The seed every ship at that port shares for this round's raid roll.
  raidSeed: string;
  // Whether the fleet stood at three or more ports this round, which shows
  // one extra card on next round's chart.
  wide: boolean;
};

export type FleetRoleHook = {
  epoch: number;
  round: number;
  // Extra cargo lots at this round's market, on top of every other source.
  extraCargoLots: number;
  // Whether this round's boon reroll costs nothing (Signal Flags).
  freeReroll: boolean;
  // What an escort costs this captain, as a multiplier of the usual rate.
  escortScale: number;
  // The Treasury determines its contribution only when the Fleet settles.
  openStores?: boolean;
  // One time order effects already applied to this save, by key, so a
  // reload cannot apply the same order twice.
  appliedOrders: string[];
};

export type FleetRedSailsHook = {
  epoch: number;
  round: number;
  // Whether the Red Sails are high enough for pirates to roll this round.
  raids: boolean;
  // The port a Blockade has closed for this round, if any.
  closedPort: string | null;
  // Whether a Warship's hired escort covers every ship at this captain's
  // port this round.
  escortCover: boolean;
  // Whether that Warship is at this port and has yet to hire one, so the
  // captain can wait for it before risking the crossing. Missing from saves
  // written before the hook carried it.
  escortNear?: boolean;
};

// Ignore Fleet effects from earlier voyages and rounds.
export type FleetTalentHook = {
  epoch: number;
  round: number;
  // Extra cargo lots at this round's market (Commerce I).
  extraCargoLots: number;
  // VAT as a multiplier of the usual charge (Commerce III).
  vatScale: number;
  // Points cut from a convoy's raid odds per extra ship, 0 for the usual
  // cut (Seamanship II).
  formationCut: number;
  // The freight floor, or 0 for none (Seamanship III).
  freightFloor: number;
  // Whether this round's raid is driven off (Seamanship IV).
  raidWard: boolean;
  // Edict price effects as a multiplier (Diplomacy II).
  edictScale: number;
};

export type FleetTidingsHook = {
  epoch: number;
  round: number;
  skipPurchase: boolean;
};

// Ensigns last for the voyage.
type FleetEnsignHook = {
  epoch: number;
  startPenalty: number;
};

export type TidingEffect =
  // A signed amount: positive pays the captain, negative charges the hold.
  | { kind: "gold"; amount: number }
  | { kind: "reputation"; amount: number }
  // A haul of one good, drawn from the pool, for the quantity given.
  | { kind: "goods"; pool: readonly string[]; qty: number }
  // Up to this many pieces taken out of the hold, one at a time, each drawn
  // evenly from the goods of the pool still aboard, so a loss can be a mix.
  | { kind: "lose_goods"; pool: readonly string[]; qty: number }
  | { kind: "burden"; burden: string }
  // Lifts one Burden, the first one carried, if any.
  | { kind: "lift_one_burden" }
  | { kind: "skilled_worker"; worker: WorkerTypeId }
  // A Jade Curio not yet aboard, drawn from the voyage's own tier.
  | { kind: "curio" };

// What the draws inside an outcome would read at this moment,
// for the Pilgrim's exact odds (see tidingDraws in ./engine/horizon): the
// hold a loss is taken from, the Burdens carried oldest first, and how many
// Jade Curios a won curio is drawn from.
export type TidingDraws = {
  gold: number;
  casketGold: number;
  held: Readonly<Record<string, number>>;
  burdens: readonly string[];
  curios: number;
};

export type TidingOutcome = {
  // Relative weight within the choice. The odds word shown to the captain is
  // derived from this and the choice's other weights, never hidden.
  weight: number;
  // The line the ledger records when this outcome lands.
  text: string;
  effects: TidingEffect[];
};

export type TidingChoice = {
  id: string;
  label: string;
  outcomes: TidingOutcome[];
  // A payment that buys something its effects do not show, such as safety,
  // so it must be covered in full like any other priced choice.
  priced?: boolean;
  // An answer only this origin has. Nobody else is shown it, and
  // the engine refuses it from anyone else.
  origin?: OriginId;
};

// The Chinese of every story, choice and outcome is kept in
// tidings.zh.ts under the same ids.
export type Tiding = {
  id: string;
  title: string;
  text: string;
  // The legs this story may appear on, and the content tier whose goods it
  // may name. Both gates are checked when a chart rolls its markers.
  legs: readonly number[];
  tier: number;
  choices: TidingChoice[];
};

// One resolved story. The outcome index plus the choice id is enough to
// recover the exact line, and it is what keeps a reload from rerolling.
type TidingRecord = {
  round: number;
  port: string;
  tiding: string;
  choice: string;
  outcome: number;
  // What the outcome actually did, in plain words, for the resolved card.
  result: string;
  // Older saves have only the story and outcome identifiers for Chinese.
  resultZh?: string;
};

// Every port in the catalogue, for the save normalizer below.
const ALL_PORTS: readonly string[] = [
  ...PORTS_TIER0,
  ...PORTS_TIER1,
  ...PORTS_TIER2,
];

// Saved Assessments and ledger entries share this schema. Reject duplicate
// goods before the order board checks a captain's stock one line at a time.
export function isAssessmentDemand(value: unknown): value is AssessmentDemand {
  if (!value || typeof value !== "object") return false;
  const d = value as Record<string, unknown>;
  const whole = (n: unknown, min = 0): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= min;
  switch (d.kind) {
    case "tribute":
      return whole(d.gold);
    case "feat":
      return d.feat === "orders"
        ? whole(d.count, 1)
        : d.feat === "hold_gold" && whole(d.gold);
    case "levy": {
      if (
        typeof d.port !== "string" ||
        !ALL_PORTS.includes(d.port) ||
        !whole(d.reward) ||
        !Array.isArray(d.resources) ||
        d.resources.length === 0
      )
        return false;
      const goods = new Set<string>();
      for (const r of d.resources) {
        if (
          !ITEMS.includes(r?.type) ||
          !whole(r.required, 1) ||
          goods.has(r.type)
        )
          return false;
        goods.add(r.type);
      }
      return true;
    }
    default:
      return false;
  }
}

type ResourceRef = {
  type: string;
  required?: number;
  quantity?: number;
  price?: number;
  materialCost?: number;
};

export type ResourceCard = {
  id: number;
  port: string;
  resources: ResourceRef[];
  totalCost: number;
  isProductCard: boolean;
};

export type OrderCard = {
  id: number;
  demandPort: string;
  resources: ResourceRef[];
  reward: number;
  totalItems: number;
  isProductOrder: boolean;
  isBrokerFavor?: boolean;
  isMandate?: boolean;
  isLevy?: boolean;
  // A delivered ticket may stay on screen until the harbor advances. Its
  // actual proceeds cannot be quoted again from the remaining cargo.
  receipt?: {
    payout: number;
    freight: number;
    audit: number;
    reputation: number;
  };
};

export type IntelItem = {
  item: string;
  port: string;
  // The id of the one Phase 2 order this rumor overwrote in startPhase2.
  // It stays undefined until that phase deals its board, and the trade
  // manifest reads it to badge only that exact card.
  orderId?: number;
};

export type Worker = {
  task: string | null;
  producedCount: number;
  isSkilled: boolean;
};

type Loan = {
  id: string;
  counterpartyId: string;
  counterpartyName: string;
  amount: number;
};

export type GameState = {
  inventory: Record<string, number>;
  money: number;
  score: number;
  currentRound: number;
  maxRounds: number;
  difficulty: Difficulty;
  // The room's Jade Seal, 0 for none (see src/lib/game/seals.ts).
  // Stamped on at creation and refreshed from the room on load, the same way
  // difficulty is, so every captain in a sealed room sails the same hardship.
  seal: number;
  // A host restart invalidates data from older epochs.
  voyageEpoch: number;
  // A captain's snapshots within one voyage. Legacy saves start at zero.
  saveRevision?: number;
  // The decision already submitted to the ready gate, before its advance.
  pendingReady?: { round: number; phase: string; boonId?: string };
  // Keep the same seed across reloads and reconnects.
  seedBase: string;
  // The Daily Voyage seed depends on the UTC day.
  dailyKey: string | null;
  // Cleared at the end of each round.
  materialCosts: number;
  workerWages: number;
  roundProduction?: Record<string, number>;
  maintenanceCosts: number;
  otherCosts: number;
  vatPaid: number;
  incomeTaxPaid: number;
  roundRevenue: number;
  roundCosts: number;
  workers: Record<WorkerTypeId, Worker[]>;
  fixedCost: number;
  shipLevel: number;
  shipUpgradeCost: number[];
  shipUpgradePenalty: number;
  maintenancePenalty: number;
  phase: Phase;
  resourceCards: ResourceCard[];
  customerCards: OrderCard[];
  purchasedCards: number[];
  completedOrders: number[];
  purchaseCount: number;
  orderCount: number;
  // Reputation already earned this voyage from lending and backing, kept
  // so both can share one ceiling (see helperReputationCapFor).
  helperReputationEarned: number;
  // Direct bonus Renown banked this
  // voyage from successful Age of the Lender backings. Added once at
  // voyage conclusion; zero on saves from before Ages.
  ageLenderRenown: number;
  // Completed barter trades that have
  // already collected the Age of the Trader Reputation bonus this voyage.
  ageTraderTrades: number;
  totalOrdersCompleted: number;
  // Pending claim until the harbor confirms a winner.
  _pendingDocksClaim?: { total: number };
  // A replay after a missed broadcast must credit the winner only once.
  docksRewardClaimed?: boolean;
  gameOver: boolean;
  modifierFlags: Record<string, number>;
  // Cleared with modifierFlags at round end.
  activeBoonId: string | null;
  phase2DemandTags: string[];
  revealedIntel: IntelItem[];
  intelCost: number;
  // Price adjustment by good from the previous purchase phase.
  harborPulse: Record<string, number>;
  // The previous board is cleared before the next draft. Retain the raw
  // purchases until that draft settles, in case the room loses a report.
  pulseReport?: { round: number; tally: Record<string, number> };
  // Once triggered, the surge adds one lot to each future market.
  tidewatchSurge: boolean;
  // Renown level at load or restart.
  renownLevel: number;
  // One use per voyage.
  brokersFavorUsed: boolean;
  equippedModules: Module[];
  // Persist both drafts so reloading cannot reroll them.
  boonChoices: Boon[];
  boonSwapUsed: boolean;
  _draftChoices?: Module[];
  // Confirmed picks from this round's module draft stay seen even after
  // the captain replaces them and they become eligible again.
  _draftTaken?: string[];
  moduleSwapUsed: boolean;
  _newModule?: Module;
  pirateAttackResolved: boolean;
  escortHired: boolean;
  // Settlement can stay open for loans and Fleet decisions. Remember what
  // happened at the crossing before those change the purse or escort cover.
  roundCrossing?: {
    result: "escort" | "covered" | "clear" | "raid" | "bulkheads" | "arrows";
    delta: number;
  };
  // A Monsoon broker leak raises raid odds once per round.
  brokerTippedPirates: boolean;
  // The board lives in memory on the server. The stock actually set aside
  // belongs in the captain's save, including when the board disappears.
  barterEscrow?: { id: string; item: string; amount: number }[];
  // Settled trades and loans may be delivered again after reconnecting.
  tradeReceipts?: string[];
  // Loans currently owed to other captains (debts) and by other captains
  // to this one (loansGiven). Settled voluntarily at any time, or forced
  // at the end of the final round (see settleOutstandingDebts in engine/aid.ts).
  debts: Loan[];
  loansGiven: Loan[];
  // Set only by settleOutstandingDebts, when a forced repayment at the end
  // of the final round still couldn't fully cover what was owed. Drives the
  // endgame screen's outcome instead of the normal merchant rank.
  defaultedDebt: boolean;
  // The room's voyage mode and whether it is a solo voyage,
  // stamped on at creation and refreshed from the room on every load, the
  // same way difficulty is. A solo voyage skips the barter phase and the
  // systems that need a second captain.
  mode: VoyageMode;
  solo: boolean;
  // The captain's chosen origin for this voyage, and whether its
  // starting loadout has been applied. Every Horizon Voyage carries one; a
  // classic voyage carries none and ignores every origin rule. originApplied
  // keeps the loadout from being granted twice if a start is replayed.
  origin: OriginId | null;
  originApplied: boolean;
  // The leg whose free Free Trader boon reroll has been used, 0 for none.
  originRerollLeg: number;
  // True while the Pilgrim's opening choice of two Jade Curios is on screen,
  // so choosing one opens the Sea Chart rather than the Shipyard.
  originCurioDraft: boolean;
  // The phase a Pilgrim who joined the voyage late returns to once the
  // opening choice is made. A fresh Boon or order board waits for this
  // choice. Null at voyage start, which leads to the first Sea Chart.
  originDraftResume: Phase | null;
  // The Wind Keeper's boon from last round, still blowing beside
  // the one drafted this round (see carryWind in ./engine/boons). Null for
  // every other captain.
  windBoonId: string | null;
  // True while the Fallen Prince chooses which curio to hand
  // over, so curioChoices lists pieces aboard rather than pieces on offer.
  curioTribute: boolean;
  // How the voyage ended (see VoyageOutcome above), set at the
  // moment it ends and null until then.
  outcome: VoyageOutcome | null;
  // The current leg's Sea Chart, rolled when the leg begins. Null
  // on a classic voyage, which never charts a course.
  chart: VoyageChart | null;
  // Sound the Shoals changes one card per leg. Keep its result separately
  // from the active Role so a disabled Fleet or a rebuilt chart retains it.
  fleetShoals?: {
    epoch: number;
    round: number;
    from: string;
    to: string;
    renown: number;
  };
  // The port chosen from this round's chart column, cleared as each new round
  // opens. Its trait applies for the round, and the market is held there.
  portOfCall: string | null;
  // Every port actually sailed, in round order, for the Almanac.
  route: RouteStep[];
  // Where this ship sails relative to its fleet this round. Absent
  // from every save outside a Fleet Voyage (see FormationHook above).
  formation?: FormationHook;
  // This ship's role and this round's Fleet Orders, as effects.
  // Absent from every save outside a Fleet Voyage (see FleetRoleHook above).
  fleetRole?: FleetRoleHook;
  // This round's Red Sails consequences. Absent from every save
  // outside a Fleet Voyage (see FleetRedSailsHook above).
  redSails?: FleetRedSailsHook;
  // This round's Fleet Talents, as effects. Absent from every
  // save outside a Fleet Voyage (see FleetTalentHook above).
  fleetTalents?: FleetTalentHook;
  // This round's Fleet Tiding, as its one effect on this ship.
  // Absent from every save outside a Fleet Voyage, and from every captain
  // the tiding did not name as its volunteer (see FleetTidingsHook above).
  fleetTidings?: FleetTidingsHook;
  // The starting Gold this voyage's Ensign took, once per voyage.
  // Absent from every save outside a Fleet Voyage, and from every voyage
  // under an Ensign that takes no starting Gold (see FleetEnsignHook above).
  fleetEnsign?: FleetEnsignHook;
  // Balance left after bankruptcy. Transfers received while laid up
  // survive the reset to the Fleet's rejoining allowance.
  fleetLayupPurse?: number;
  // Cumulative Fleet transfers already taken from this purse and hold.
  // A reconnect reapplies only the difference from the latest receipt.
  fleetDebits?: {
    epoch: number;
    sequence: number;
    gold: number;
    goods: Record<string, number>;
    // An earlier layup has no final settlement or rejoin to pay this refund.
    refund?: number;
  };
  // The Temple's curio choice while the chart is open. Empty
  // everywhere else.
  templeCurioChoices: string[];
  // The round in which the captain already committed to a Temple stop (bought
  // a curio or shed a Burden), locking the port of call for the rest of
  // that round so the captain cannot switch ports or reopen the tray.
  templeUsedRound: number | null;
  // The rite and the Curio purchase are independent, each once per stop.
  templeRiteRound: number | null;
  // The voyage's Imperial Assessments, one per leg, rolled once
  // as a Horizon Voyage begins (see rollHorizonVoyage) and empty on a classic
  // voyage, which is what keeps every edict and Assessment rule off it.
  assessments: Assessment[];
  // Jade Curios held, by id, in the order they were won.
  curios: string[];
  // The voyage's seeded draw order for curio offers, rolled with the
  // Assessments. Each offer takes the first three entries not already held
  // and removes them, so a curio shown once is never offered again.
  curioDeck: string[];
  // The offer on screen during curio_draft, kept so a reload shows the same
  // three rather than rolling new ones.
  curioChoices: string[];
  // Once per voyage curios already used up (the Jade Cicada, the Imperial
  // Writ). They stay on the shelf, marked spent.
  curiosSpent: string[];
  // Burdens carried, by id (see BURDENS in ./constants).
  burdens: string[];
  // Tribute a captain failed to pay on Fair Winds, where a
  // failure does not end the voyage. It falls due in full at the next
  // Assessment, on top of that Assessment's own demand, so letting a Tribute
  // lapse never costs less than paying it. Zero when nothing is owed.
  tributeArrears: number;
  // Every Tiding resolved this voyage, in order. A round's own
  // record both keeps the chart from offering its story twice and gives the
  // chart screen the resolved card to show.
  tidingHistory: TidingRecord[];
  // Paid rumors bought this round, reset as each round's market opens. Read
  // by the Celadon Lantern, which makes the first one free.
  rumorsThisRound: number;
  // Repayments already deducted, awaiting acknowledgement from the server.
  _pendingDebtSettlements?: {
    lenderId: string;
    lenderName: string;
    amount: number;
    debtId: string;
  }[];
};

// The hold every voyage starts with: a key for every good in the catalogue,
// carrying the founding stock where there is any and zero otherwise. Built
// from the catalogue so a new good can never start absent, which would turn
// a purchase into NaN (see normalizeInventory below).
function initialInventory(): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const item of ITEMS) inv[item] = STARTING_STOCK[item] ?? 0;
  return inv;
}

// Repairs a hold read back from a save. Guarantees a key for every catalogued
// good, and coerces anything non numeric to zero. Unknown but valid entries
// are preserved rather than dropped, so a good retired from the catalogue
// never silently deletes a captain's cargo.
export function normalizeInventory(raw: unknown): Record<string, number> {
  const src = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const item of ITEMS) {
    const v = src[item];
    out[item] =
      typeof v === "number" && Number.isFinite(v)
        ? Math.max(0, Math.floor(v))
        : 0;
  }
  for (const [key, v] of Object.entries(src)) {
    if (key in out) continue;
    if (typeof v === "number" && Number.isFinite(v))
      out[key] = Math.max(0, Math.floor(v));
  }
  return out;
}

function emptyWorkerRoster(): Record<WorkerTypeId, Worker[]> {
  return Object.fromEntries(
    WORKER_TYPE_IDS.map((id) => [id, [] as Worker[]]),
  ) as unknown as Record<WorkerTypeId, Worker[]>;
}

// Accepts whatever a save actually holds and returns a complete roster: any
// artisan type missing from the save comes back empty, and older saves using
// the three separate arrays are migrated. Deliberately tolerant: a malformed
// roster should cost a captain their artisans, not their whole voyage.
export function normalizeWorkerRoster(
  raw: unknown,
  legacy?: {
    weavers?: Worker[];
    masterWeavers?: Worker[];
    sachetMakers?: Worker[];
  },
): Record<WorkerTypeId, Worker[]> {
  const roster = emptyWorkerRoster();
  const src = (raw ?? {}) as Partial<Record<string, Worker[]>>;
  const fallback: Partial<Record<WorkerTypeId, Worker[]>> = {
    weaver: legacy?.weavers,
    master: legacy?.masterWeavers,
    sachet_maker: legacy?.sachetMakers,
  };
  for (const id of WORKER_TYPE_IDS) {
    const list = Array.isArray(src[id]) ? src[id] : fallback[id];
    if (!Array.isArray(list)) continue;
    for (const w of list) {
      if (!w || typeof w !== "object" || Array.isArray(w)) continue;
      roster[id].push({
        task:
          typeof w.task === "string" && canCraft(id, w.task) ? w.task : null,
        producedCount:
          Number.isSafeInteger(w.producedCount) && w.producedCount > 0
            ? w.producedCount
            : 0,
        isSkilled: w.isSkilled === true,
      });
    }
  }
  return roster;
}

// The Temple offers the next two unowned pieces in the original deck order.
// A Tiding at that same port can grant one of them before the shop opens.
export function templeTrayFor(game: GameState): string[] {
  return game.curioDeck.filter((id) => !game.curios.includes(id)).slice(0, 2);
}

// These stored prices follow one fitting apiece. The Shipyard and legacy
// save repair use the same amounts so a replacement leaves no extra charge.
export function setModuleCosts(game: GameState, id: string, fitted: boolean) {
  if (id === "bulk_hauler") game.shipUpgradePenalty = fitted ? 15 : 0;
  if (id === "overdrive_engine") game.maintenancePenalty = fitted ? 10 : 0;
  if (id === "brokers_network") game.intelCost = fitted ? 2 : 5;
}

// Preserve the order of the saved choices, but use current rules, names and
// translations. Older saves can contain duplicates or obsolete entries.
function restoreCards<T extends { id: string }>(
  value: unknown,
  catalog: T[],
): T[] {
  if (!Array.isArray(value)) return [];
  const cards = new Set<T>();
  for (const entry of value) {
    const card = catalog.find((c) => c.id === entry?.id);
    if (card) cards.add(card);
  }
  return [...cards];
}

// Repairs the Horizon fields of a save read back from the server.
// A save written before Horizon Voyages existed carries none of them and
// comes back as a classic voyage with every list empty; a damaged one keeps
// whatever entries are still recognisable and drops the rest, so a bad save
// costs a captain a curio rather than the whole voyage. The mode and the solo
// flag are not read from the save at all: the room is the source of truth for
// both, the same reason difficulty is refreshed from it on load.
export function normalizeHorizonFields(
  game: GameState,
  room: {
    mode?: unknown;
    solo?: unknown;
    seal?: unknown;
    seedBase?: unknown;
    dailyKey?: unknown;
    fleetActive?: boolean;
  },
): void {
  const raw = game as unknown as Record<string, unknown>;
  const ids = (value: unknown, known: readonly { id: string }[]) =>
    Array.isArray(value)
      ? (value as unknown[]).filter(
          (v): v is string =>
            typeof v === "string" && known.some((k) => k.id === v),
        )
      : [];
  game.mode = normalizeVoyageMode(room.mode ?? raw.mode);
  game.solo = game.mode === "horizon" && Boolean(room.solo ?? raw.solo);
  if (game.mode === "classic" || game.solo || room.fleetActive === false) {
    delete game.formation;
    delete game.fleetRole;
    delete game.redSails;
    delete game.fleetTalents;
    delete game.fleetTidings;
    // A temporary switch-off ends active benefits. Keep records of settled
    // transfers and the opening penalty if this shared harbor re-enables Fleet.
    if (game.mode === "classic" || game.solo) {
      delete game.fleetEnsign;
      delete game.fleetDebits;
    }
  }
  // The room is the source of truth for the seal, the same way
  // it is for difficulty and mode. A save that predates seals reads as none.
  game.seal = normalizeSeal(room.seal ?? raw.seal);
  // The seed identity is refreshed from the room when the
  // caller knows it, so a daily room or a shared chart rewritten by a later
  // feature still reproduces its own voyage. An older save without one keeps
  // its stored base, or falls back to the local placeholder.
  game.seedBase =
    typeof room.seedBase === "string" && room.seedBase.length > 0
      ? room.seedBase
      : typeof raw.seedBase === "string" && raw.seedBase.length > 0
        ? raw.seedBase
        : "local";
  // The day key follows the room the same way, and a save from
  // before daily voyages reads as an ordinary voyage.
  game.dailyKey =
    typeof room.dailyKey === "string" && room.dailyKey.length > 0
      ? room.dailyKey
      : typeof raw.dailyKey === "string" && raw.dailyKey.length > 0
        ? raw.dailyKey
        : null;
  // A save written before origins existed reads as the Free
  // Trader, the origin whose rule costs nothing to grant mid voyage. A classic
  // voyage never carries one at all.
  game.origin = game.mode === "horizon" ? normalizeOrigin(raw.origin) : null;
  game.originApplied = Boolean(raw.originApplied);
  game.originRerollLeg =
    typeof raw.originRerollLeg === "number" &&
    Number.isFinite(raw.originRerollLeg)
      ? raw.originRerollLeg
      : 0;
  game.originCurioDraft = Boolean(raw.originCurioDraft);
  game.originDraftResume = isResumablePhase(raw.originDraftResume)
    ? raw.originDraftResume
    : null;
  const active = BOONS.find((b) => b.id === raw.activeBoonId);
  const wind =
    game.origin === "wind_keeper" && raw.windBoonId !== active?.id
      ? BOONS.find((b) => b.id === raw.windBoonId)
      : undefined;
  // Keep flags from saves that predate Boon IDs. Never replay instant Gold.
  if (raw.activeBoonId || raw.windBoonId) {
    game.modifierFlags = {
      ...wind?.modifiers,
      ...active?.modifiers,
      ...(game.modifierFlags?.bills_waived ? { bills_waived: 1 } : {}),
    };
  }
  game.activeBoonId = active?.id ?? null;
  game.windBoonId = wind?.id ?? null;
  game.boonChoices = restoreCards(raw.boonChoices, eligibleBoons(game));
  // A ship can retain extra fittings after surrendering Luban's Rule.
  game.equippedModules = restoreCards(raw.equippedModules, MODULES);
  for (const mod of game.equippedModules) setModuleCosts(game, mod.id, true);
  if (raw._draftChoices !== undefined) {
    game._draftChoices = restoreCards(raw._draftChoices, eligibleModules(game));
  }
  game._newModule = game._draftChoices?.find(
    (mod) => mod.id === game._newModule?.id,
  );
  if (game.phase === "module_swap" && !game._newModule)
    game.phase = "module_draft";
  game.curioTribute = raw.curioTribute === true;
  game.outcome = normalizeVoyageOutcome(raw.outcome);
  // One piece per voyage, even if a damaged save lists it twice. A stale
  // offer must leave only choices the captain can still confirm, or the
  // empty tray's way forward if none remain.
  const curioIds = (value: unknown) => [...new Set(ids(value, CURIOS))];
  game.curios = curioIds(raw.curios);
  game.curiosSpent = curioIds(raw.curiosSpent);
  game.curioDeck = curioIds(raw.curioDeck);
  game.curioChoices = curioIds(raw.curioChoices).filter(
    (id) =>
      game.curios.includes(id) === game.curioTribute &&
      !game.curiosSpent.includes(id),
  );
  // A Pilgrim who joined a voyage already under way: if the opening choice
  // was dealt but never made, the save still holds two pieces, so reopen the
  // choice and lead back to the phase the captain was on. Anything else left
  // of it is cleared.
  if (
    game.mode === "horizon" &&
    game.originCurioDraft &&
    game.phase !== "curio_draft"
  ) {
    if (game.curioChoices.length > 0 && isResumablePhase(game.phase)) {
      game.originDraftResume = game.phase;
      game.phase = "curio_draft";
    } else {
      game.originCurioDraft = false;
      game.originDraftResume = null;
    }
  }
  // Each Burden counts once for the Minister. Tidings lift the oldest first.
  game.burdens = [...new Set(ids(raw.burdens, BURDENS))];
  // A save from before arrears existed owes nothing.
  game.tributeArrears =
    typeof raw.tributeArrears === "number" &&
    Number.isFinite(raw.tributeArrears) &&
    raw.tributeArrears > 0
      ? Math.floor(raw.tributeArrears)
      : 0;
  // A record has to name a real round, a known port, and a
  // plausible outcome index. Its tiding and choice ids are kept as strings:
  // the content table may grow, and an unknown story simply never resolves
  // again rather than taking the save down with it.
  const isTidingRecord = (value: unknown): value is TidingRecord => {
    if (!value || typeof value !== "object") return false;
    const r = value as Record<string, unknown>;
    return (
      typeof r.round === "number" &&
      Number.isFinite(r.round) &&
      r.round >= 1 &&
      typeof r.port === "string" &&
      ALL_PORTS.includes(r.port) &&
      typeof r.tiding === "string" &&
      r.tiding.length > 0 &&
      r.tiding.length <= 60 &&
      typeof r.choice === "string" &&
      r.choice.length > 0 &&
      r.choice.length <= 60 &&
      typeof r.outcome === "number" &&
      Number.isInteger(r.outcome) &&
      r.outcome >= 0 &&
      typeof r.result === "string" &&
      r.result.length <= 400 &&
      (r.resultZh === undefined ||
        (typeof r.resultZh === "string" && r.resultZh.length <= 400))
    );
  };
  game.tidingHistory = Array.isArray(raw.tidingHistory)
    ? (raw.tidingHistory as unknown[]).filter(isTidingRecord)
    : [];
  game.rumorsThisRound =
    typeof raw.rumorsThisRound === "number" &&
    Number.isFinite(raw.rumorsThisRound)
      ? raw.rumorsThisRound
      : 0;
  // A chart has to be complete to be trustworthy: every column
  // non empty, every card a known port with known leads, every trait one the
  // game knows. Anything less is dropped, and ensureChart rerolls the same leg
  // from the same seed the next time one is needed, so a damaged save costs
  // a redraw rather than a crash.
  const isKnownPort = (value: unknown): value is string =>
    typeof value === "string" && ALL_PORTS.includes(value);
  const shoals = game.fleetShoals;
  if (
    game.mode === "classic" ||
    game.solo ||
    !shoals ||
    shoals.epoch !== game.voyageEpoch ||
    !Number.isInteger(shoals.round) ||
    shoals.round < 1 ||
    shoals.round > game.currentRound ||
    !Number.isInteger(shoals.renown) ||
    shoals.renown < 1 ||
    !isKnownPort(shoals.from) ||
    !isKnownPort(shoals.to)
  )
    delete game.fleetShoals;
  const isChartPort = (value: unknown): value is ChartPort => {
    if (!value || typeof value !== "object") return false;
    const c = value as Record<string, unknown>;
    return (
      isKnownPort(c.port) &&
      Array.isArray(c.leads) &&
      c.leads.every(isKnownPort) &&
      (c.tiding === undefined ||
        (typeof c.tiding === "string" &&
          c.tiding.length > 0 &&
          c.tiding.length <= 60))
    );
  };
  const isChart = (value: unknown): value is VoyageChart => {
    if (!value || typeof value !== "object") return false;
    const c = value as Record<string, unknown>;
    if (
      typeof c.leg !== "number" ||
      !Number.isFinite(c.leg) ||
      c.leg < 1 ||
      !Array.isArray(c.rounds) ||
      !c.rounds.every((r) => typeof r === "number" && Number.isFinite(r)) ||
      !Array.isArray(c.columns) ||
      c.columns.length === 0 ||
      !c.columns.every(
        (col) => Array.isArray(col) && col.length > 0 && col.every(isChartPort),
      ) ||
      !c.traits ||
      typeof c.traits !== "object"
    )
      return false;
    return Object.entries(c.traits as Record<string, unknown>).every(
      ([port, trait]) =>
        isKnownPort(port) && CHART_TRAITS.includes(trait as ChartTrait),
    );
  };
  game.chart = isChart(raw.chart) ? raw.chart : null;
  game.portOfCall = isKnownPort(raw.portOfCall) ? raw.portOfCall : null;
  const isRouteStep = (value: unknown): value is RouteStep => {
    if (!value || typeof value !== "object") return false;
    const r = value as Record<string, unknown>;
    return (
      typeof r.round === "number" &&
      Number.isFinite(r.round) &&
      isKnownPort(r.port)
    );
  };
  game.route = Array.isArray(raw.route)
    ? (raw.route as unknown[]).filter(isRouteStep)
    : [];
  game.templeCurioChoices = curioIds(raw.templeCurioChoices);
  if (
    game.phase === "chart" &&
    game.templeCurioChoices.some((id) => game.curios.includes(id))
  ) {
    game.templeCurioChoices = templeTrayFor(game);
  }
  game.templeUsedRound =
    typeof raw.templeUsedRound === "number" &&
    Number.isFinite(raw.templeUsedRound)
      ? raw.templeUsedRound
      : null;
  // An older save with a locked Temple and a tray still on offer can
  // only have used the rite. A purchase would have closed the tray.
  game.templeRiteRound =
    raw.templeRiteRound === game.currentRound ||
    (raw.templeRiteRound === undefined &&
      game.templeUsedRound === game.currentRound &&
      game.templeCurioChoices.length > 0)
      ? game.currentRound
      : null;
  const isAssessment = (value: unknown): value is Assessment => {
    if (!value || typeof value !== "object") return false;
    const a = value as Record<string, unknown>;
    if (
      typeof a.round !== "number" ||
      !Number.isInteger(a.round) ||
      a.round < 1 ||
      typeof a.leg !== "number" ||
      !Number.isInteger(a.leg) ||
      a.leg < 1 ||
      typeof a.final !== "boolean" ||
      !EDICTS.some((e) => e.id === a.edict) ||
      (a.result !== undefined && a.result !== "passed" && a.result !== "failed")
    )
      return false;
    return isAssessmentDemand(a.demand);
  };
  game.assessments = Array.isArray(raw.assessments)
    ? (raw.assessments as unknown[]).filter(isAssessment)
    : [];
  // A second demand this code cannot read costs the choice, not the
  // Assessment: the demand already standing is kept.
  for (const a of game.assessments) {
    if (a.terms === undefined) continue;
    const other: unknown = (a.terms as { other?: unknown } | null)?.other;
    if (other !== null && !isAssessmentDemand(other)) a.terms = { other: null };
  }
  // A classic voyage never carries Horizon state, whatever a save claims.
  if (game.mode === "classic") {
    // A classic voyage has no seals, no chart, and no origins, whatever a
    // save claims; every one of those systems is a Horizon rule.
    game.seal = 0;
    game.dailyKey = null;
    game.origin = null;
    game.originApplied = false;
    game.originRerollLeg = 0;
    game.originCurioDraft = false;
    game.originDraftResume = null;
    game.windBoonId = null;
    game.curioTribute = false;
    game.assessments = [];
    game.curios = [];
    game.curioDeck = [];
    game.curioChoices = [];
    game.curiosSpent = [];
    game.burdens = [];
    game.tributeArrears = 0;
    game.tidingHistory = [];
    game.chart = null;
    game.portOfCall = null;
    game.route = [];
    game.templeCurioChoices = [];
    game.templeUsedRound = null;
    game.templeRiteRound = null;
  }
  // The loader refreshes difficulty from the room before this repair. Its
  // schedule and base upkeep must travel together even on a stale save.
  const cfg = difficultyConfig(game.difficulty);
  game.maxRounds = cfg.rounds;
  game.fixedCost = cfg.maintenance + sealMaintenanceSurcharge(game.seal);
}

export type GameContext = {
  // Per captain deterministic seed identity, "roomId:userId" (see
  // src/lib/useGameSession.ts). Combined with the per voyage epoch on
  // GameState, this gives every captain their own market, orders, and Broker
  // intel, reproducible on reload but different from every other captain and
  // rerolled whenever the host restarts the voyage.
  seedBase: string;
  // A shared chart replaces the captain specific part of the
  // chart seed with a room level one, so every captain in the harbor sees the
  // same ports, and the same Tidings as anyone of equal Renown. Every other stream keeps using seedBase, so the
  // markets and order boards stay personal. Undefined is a personal chart,
  // which is how every room sailed before the setting existed.
  chartSeedBase?: string;
};

// startingGoldBonus comes from the captain's persistent Renown level (see
// src/lib/game/legacy.ts and useGameSession.ts's START_FRESH handling).
// renownLevel defaults to 1 (Broker's Favor locked). voyageEpoch defaults
// to 0 (the room's first voyage). difficulty defaults to DEFAULT_DIFFICULTY
// and voyage to a classic room voyage, so callers that do not know the
// room's settings still produce a valid state.
export function createInitialGameState(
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
    // Set only by a Daily Voyage, which carries its UTC day key.
    dailyKey?: string | null;
  } = {},
): GameState {
  const cfg = difficultyConfig(difficulty);
  const mode = normalizeVoyageMode(voyage.mode ?? DEFAULT_VOYAGE_MODE);
  // A seal's starting Gold penalty applies before the voyage
  // begins, once, and stacks with every seal below it.
  const seal = mode === "horizon" ? normalizeSeal(voyage.seal ?? 0) : 0;
  return {
    inventory: initialInventory(),
    // In a Horizon Voyage, Renown unlocks content rather than
    // starting Gold: the Almanac's pages are the reward for a long record, and
    // a veteran's purse opens level with a first timer's. A classic voyage
    // keeps the Gold bonus it has always paid.
    money:
      cfg.startingGold +
      (mode === "horizon" ? 0 : startingGoldBonus) -
      sealStartingGoldPenalty(seal),
    difficulty,
    seal,
    seedBase: voyage.seedBase ?? "local",
    dailyKey: mode === "horizon" ? (voyage.dailyKey ?? null) : null,
    mode,
    solo: mode === "horizon" && Boolean(voyage.solo),
    // A Horizon Voyage always carries an origin; a classic one
    // carries none, so nothing about its start can shift.
    origin: mode === "horizon" ? normalizeOrigin(voyage.origin) : null,
    originApplied: false,
    originRerollLeg: 0,
    originCurioDraft: false,
    originDraftResume: null,
    windBoonId: null,
    curioTribute: false,
    outcome: null,
    chart: null,
    portOfCall: null,
    route: [],
    templeCurioChoices: [],
    templeUsedRound: null,
    templeRiteRound: null,
    assessments: [],
    curios: [],
    curioDeck: [],
    curioChoices: [],
    curiosSpent: [],
    burdens: [],
    tributeArrears: 0,
    tidingHistory: [],
    rumorsThisRound: 0,
    renownLevel,
    brokersFavorUsed: false,
    voyageEpoch,
    score: 0,
    currentRound: 1,
    maxRounds: cfg.rounds,
    materialCosts: 0,
    workerWages: 0,
    maintenanceCosts: 0,
    otherCosts: 0,
    vatPaid: 0,
    incomeTaxPaid: 0,
    roundRevenue: 0,
    roundCosts: 0,
    workers: emptyWorkerRoster(),
    // The seal's maintenance surcharge is part of the voyage's
    // fixed cost from the first round, not a settlement adjustment, so every
    // screen that quotes upkeep shows the sealed figure.
    fixedCost: cfg.maintenance + sealMaintenanceSurcharge(seal),
    shipLevel: 0,
    shipUpgradeCost: [15, 25, 40],
    shipUpgradePenalty: 0,
    maintenancePenalty: 0,
    phase: 0,
    resourceCards: [],
    customerCards: [],
    purchasedCards: [],
    completedOrders: [],
    purchaseCount: 0,
    orderCount: 0,
    helperReputationEarned: 0,
    ageLenderRenown: 0,
    ageTraderTrades: 0,
    totalOrdersCompleted: 0,
    gameOver: false,
    modifierFlags: {},
    activeBoonId: null,
    phase2DemandTags: [],
    revealedIntel: [],
    intelCost: 5,
    harborPulse: {},
    tidewatchSurge: false,
    equippedModules: [],
    boonChoices: [],
    boonSwapUsed: false,
    moduleSwapUsed: false,
    pirateAttackResolved: false,
    escortHired: false,
    brokerTippedPirates: false,
    debts: [],
    loansGiven: [],
    defaultedDebt: false,
    // Explicitly undefined, not omitted: restartGame resets a voyage via
    // Object.assign(state, fresh), which only overwrites keys fresh has, so a
    // transient signal from the voyage just abandoned would survive and
    // misread by the new voyage (e.g. a defined _draftChoices makes
    // startModuleDrafting skip rolling a fresh pool).
    _pendingDocksClaim: undefined,
    _draftChoices: undefined,
    _draftTaken: undefined,
    _newModule: undefined,
    _pendingDebtSettlements: undefined,
  };
}
