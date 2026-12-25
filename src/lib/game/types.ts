// =====================================================================
// PortMasters 2: Jade Horizon: game state types
// =====================================================================
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  ITEMS,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  STARTING_STOCK,
  WORKER_TYPE_IDS,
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
  // [HORIZON 02] The Sea Chart: the choice of port of call that opens every
  // round of a Horizon Voyage. A classic voyage never reaches it.
  | "chart"
  | "barter"
  | "worker_mgmt"
  | "module_draft"
  | "module_swap"
  // [HORIZON 04] The choice of three Jade Curios after a passed Assessment.
  // Personal, like module_draft: never a room checkpoint.
  | "curio_draft"
  | "bankruptcy"
  | "endgame";

// [HORIZON 07] The phases a captain can step aside from for the Pilgrim's
// opening curio choice and come back to exactly as they were: every phase
// of a round under way. Not the lobby, a curio choice itself, or a voyage
// that is already over.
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

// [HORIZON 03] How a voyage ended, carried to the server on the game:status
// heartbeat so the voyage conclusion crowns and grants merits from it rather
// than guessing from the phase. Null while the voyage is still sailing.
// "completed" is the only ending that can be crowned or counts as solvent; a
// loan default reaches the endgame screen like a completed voyage does, which
// is exactly why the phase alone was never enough.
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

// [HORIZON 03] What an Imperial Assessment asks for. Stored as rolled, before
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
  // [HORIZON 07] Only on the Uncrowned Emperor's own Assessments: the second
  // demand on offer, or null once the captain has chosen. Its presence is
  // also what raises the demand (see scaledDemand in ./engine/horizon), so a
  // Fleet Voyage, whose Tribute offers no choice, drops the field whole.
  terms?: { other: AssessmentDemand | null };
};

// [HORIZON 02] The one trait a chart port may carry for the voyage, read by
// the functions that price what it touches. The first six wander: a leg deals
// them to its ports afresh, and most ports get none. The last three belong to
// one port each and are always in force there (see STANDING_TRAITS).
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
    desc: "Ship upgrades cost 25% less here, and the module draft offers four choices.",
    nameZh: "船坞",
    descZh: "在此升级船只便宜四分之一，船只模块抽取提供四个选项。",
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
    desc: "Rumors are free here, and income tax is 5 points higher.",
    nameZh: "税关",
    descZh: "牙行密语免费，所得税高出五个百分点。",
  },
  pirate_waters: {
    name: "Pirate Waters",
    icon: "🏴‍☠️",
    desc: "Raid odds are 10 points higher before reductions, and orders pay 20% more.",
    nameZh: "海盗水域",
    descZh: "各项减免之前，海盗袭扰概率高出十个百分点；订单报酬多两成。",
  },
  temple: {
    name: "Temple",
    icon: "⛩️",
    desc: "Pay to shed a Burden, buy a Jade Curio from a choice of two, or do both.",
    nameZh: "庙宇",
    descZh: "花些钱卸下一重负担，买下两件玉制珍玩之一，或两样都办。",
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

// [HORIZON 02] One card of a chart column: the port, the ports reachable
// from it next round, and the Tiding that waits there, if one does. The
// chart draws where a port leads, and always says it in words as well.
export type ChartPort = {
  port: string;
  leads: string[];
  // [HORIZON 06] The Tiding at this stop, by id (see ./tidings). Rolled with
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

// [FLEET 05] The Formation hook (docs/FLEET_PLAN.md, section 6). Only a
// Fleet Voyage sets it, once a round as the fleet sets sail; Classic and
// Horizon never do, and every reader (sailingTogether and fleetSpreadWide in
// ./engine/core) treats a missing hook as a lone ship, so nothing changes for
// them. It carries the voyage epoch because a restart merges the fresh save
// over the old one, which would otherwise leave an old voyage's hook behind.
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

// [FLEET 06] The Fleet Role hook (docs/FLEET_PLAN.md, section 7). Only a
// Fleet Voyage sets it, once a round from the fleet's roster and orders;
// Classic and Horizon never do, and every reader treats a missing hook as no
// role at all, so nothing changes for them. It holds the round's effects
// rather than the role's name, so the engine never needs to know what a role
// is called or which one the captain holds. It carries the voyage epoch for
// the same reason as the Formation hook.
export type FleetRoleHook = {
  epoch: number;
  round: number;
  // Extra cargo lots at this round's market, on top of every other source.
  extraCargoLots: number;
  // Whether this round's boon reroll costs nothing (Signal Flags).
  freeReroll: boolean;
  // What an escort costs this captain, as a multiplier of the usual rate.
  escortScale: number;
  // One time order effects already applied to this save, by key, so a
  // reload cannot apply the same order twice.
  appliedOrders: string[];
};

// [FLEET 07] The Red Sails hook (docs/FLEET_PLAN.md, section 8). Only a Fleet
// Voyage sets it, once a round from the shared level the server keeps. It
// carries the round's consequences, not the level itself, so the engine only
// asks whether raids happen, which port a Blockade closed and whether an
// escort covers the port. Missing outside Fleet, where every reader keeps the
// behaviour it had before the Red Sails existed.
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

// [FLEET 09] The Fleet Talents hook (docs/FLEET_PLAN.md, section 9). Only a
// Fleet Voyage sets it, once a round from the Talents the fleet has bought;
// Classic and Horizon never do, and every reader keeps the answer the engine
// gave before the Talents existed. It carries the round's effects rather
// than the Talents' names, so the engine never needs to know what a branch
// is called. It carries the voyage epoch for the same reason as the hooks
// above.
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

// [FLEET 10] The Fleet Tidings hook (docs/FLEET_PLAN.md, section 10). Only a
// Fleet Voyage sets it, and only on the captain the fleet's tiding named as
// its volunteer. It carries the one consequence the engine needs, whether
// this round's Port Purchase is skipped; missing everywhere else, where the
// engine buys exactly as it always did. It carries the voyage epoch for the
// same reason as the hooks above.
export type FleetTidingsHook = {
  epoch: number;
  round: number;
  skipPurchase: boolean;
};

// [FLEET 11] The Fleet Ensign hook (docs/FLEET_PLAN.md, section 11). Only a
// Fleet Voyage under the Thin Purses Ensign sets it, and only once per
// voyage: the starting Gold its rule takes. The epoch guards against a
// second deduction after a restart, and its absence reads as no Ensign,
// which is what every Classic and Horizon save carries.
type FleetEnsignHook = {
  epoch: number;
  startPenalty: number;
};

// ========== [HORIZON 06] Tidings ==========
// A Tiding is a short story at a chart stop with a choice, resolved before
// the round's Boon draft opens. Its content lives in ./tidings; these types
// describe the effect language the engine applies, and the record kept so a
// reload cannot resolve the same story twice.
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

// [HORIZON 07] What the draws inside an outcome would read at this moment,
// for the Pilgrim's exact odds (see tidingDraws in ./engine/horizon): the
// hold a loss is taken from, the Burdens carried oldest first, and how many
// Jade Curios a won curio is drawn from.
export type TidingDraws = {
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
  // [HORIZON 07] An answer only this origin has. Nobody else is shown it, and
  // the engine refuses it from anyone else.
  origin?: OriginId;
};

// [BILINGUAL] The Chinese of every story, choice and outcome is kept in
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
  // [BILINGUAL] The same account in Chinese. Absent on saves written before
  // the bilingual pass; the card then falls back to English.
  resultZh?: string;
};

// Every port in the catalogue, for the save normalizer below.
const ALL_PORTS: readonly string[] = [
  ...PORTS_TIER0,
  ...PORTS_TIER1,
  ...PORTS_TIER2,
];

type ResourceRef = {
  type: string;
  required?: number;
  quantity?: number;
  price?: number;
  materialCost?: number;
  materialDetails?: string;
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
  // Set only on the extra order a captain conjures with Broker's Favor (see
  // callBrokersFavor in engine.ts). completeOrder reads it to take the
  // Broker's commission off this order's reward; every other order leaves it
  // undefined and is unaffected.
  isBrokerFavor?: boolean;
  // Set only on the Emperor's scheduled commission (see the mandate injection
  // in startPhase2 and MANDATE_TEMPLATES in ./difficulty). Purely a marker for
  // the trade board's styling; the order settles like any other, except that it
  // carries isProductOrder: false so no VAT is charged on an imperial levy.
  isMandate?: boolean;
  // [HORIZON 03] Set only on an Assessment's Levy: the mandatory delivery the
  // assessor checks at the end of settlement. It settles exactly like a
  // mandate (isMandate is set too, and it is never charged VAT); this flag is
  // what the check looks for among the round's completed orders.
  isLevy?: boolean;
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

// A loan between two captains. The same shape is used on both sides: the
// borrower's `debts` list and the lender's `loansGiven` list each hold one
// of these per outstanding loan, kept in sync through the aid:* socket
// events (see src/lib/useAid.ts) rather than any shared server record,
// the same trust model bartering already uses for cross player state.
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
  // The room's difficulty tier (see src/lib/game/difficulty.ts), stamped onto
  // this state when the voyage is created and refreshed from the room on every
  // load, so the engine derives voyage length, market breadth, and raid odds
  // from a single room wide source. Every captain in a room carries their own
  // copy of the same room value, which is what keeps their conclusion aligned.
  difficulty: Difficulty;
  // [HORIZON 08] The room's Jade Seal, 0 for none (see src/lib/game/seals.ts).
  // Stamped on at creation and refreshed from the room on load, the same way
  // difficulty is, so every captain in a sealed room sails the same hardship.
  seal: number;
  // The room's voyage epoch (see Room.voyageEpoch in prisma/schema.prisma),
  // stamped onto this state when the voyage is created and folded into the
  // deterministic seed so a restart (which bumps the epoch) rerolls every
  // captain's market, orders, and Broker intel into a brand new voyage.
  voyageEpoch: number;
  // [HORIZON 09, 10] The deterministic seed identity this voyage was born
  // with: "roomId:userId" in an ordinary harbor, "daily:<dayKey>" for the
  // Daily Voyage, or a room level base for a shared chart. Kept on the state
  // itself so every draw the engine makes, including the ones that have no
  // GameContext in hand (boon drafts, module drafts, Salvage Crane refunds,
  // raid rolls), reproduces exactly on a reload and matches every other
  // captain's daily run.
  seedBase: string;
  // [HORIZON 10] The UTC day this voyage belongs to when it is a Daily
  // Voyage, null otherwise. It travels on the state so the engine can tell a
  // daily run from an ordinary one: a daily grants its rotating origin even
  // to a captain whose Renown has not opened it yet, and the endgame can ask
  // for today's board without threading the room through every screen.
  dailyKey: string | null;
  // The round's ledger, read by the round end settlement and reset there:
  // roundCosts is the round's whole bill, and materialCosts, workerWages,
  // maintenanceCosts and otherCosts break parts of it out. otherCosts holds
  // the Horizon costs that are neither cargo nor freight (Tiding losses and
  // temple purchases), so the settlement's Freight line stays freight instead
  // of absorbing them. vatPaid and incomeTaxPaid are never reset; they run
  // for the whole voyage.
  materialCosts: number;
  workerWages: number;
  maintenanceCosts: number;
  otherCosts: number;
  vatPaid: number;
  incomeTaxPaid: number;
  roundRevenue: number;
  roundCosts: number;
  // Every artisan the captain employs, keyed by type (see WORKER_TYPES in
  // ./constants). One record rather than a field per type, so a charter that
  // brings new artisans needs no new state field and no new migration: the
  // roster normalizer below fills in whatever key a save predates. This
  // replaced the three separate weavers / masterWeavers / sachetMakers arrays.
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
  // [MANIFEST 10: Ages of the Ledger] Direct bonus Renown banked this
  // voyage from successful Age of the Lender backings. Added once at
  // voyage conclusion; zero on saves from before Ages.
  ageLenderRenown: number;
  // [MANIFEST 10: Ages of the Ledger] Completed barter trades that have
  // already collected the Age of the Trader Reputation bonus this voyage.
  ageTraderTrades: number;
  // [MANIFEST 02: Word on the Docks] Trade orders completed across the whole
  // voyage, never reset per round the way orderCount is, only by a fresh
  // voyage (createInitialGameState). completeOrder increments this alongside
  // orderCount; it's what the milestone race below actually watches.
  totalOrdersCompleted: number;
  // [MANIFEST 02: Word on the Docks] Set once, by completeOrder, the instant
  // totalOrdersCompleted crosses WORD_ON_THE_DOCKS_THRESHOLD, since the pure
  // engine has no way to call socket.emit itself. GameRoom.tsx relays it as
  // a docks:claim report and clears it, the same convention
  // _pendingDebtSettlements/_draftChoices/_newModule already use for an
  // engine function that needs the React layer to act on its behalf.
  _pendingDocksClaim?: { total: number };
  gameOver: boolean;
  modifierFlags: Record<string, number>;
  // [HORIZON 05] The boon drafted for this round, kept by id so Trade Lines
  // can count it as one piece of its line. Cleared at the end of the round
  // alongside modifierFlags, and always null on a classic voyage.
  activeBoonId: string | null;
  phase2DemandTags: string[];
  revealedIntel: IntelItem[];
  intelCost: number;
  // [MANIFEST 01: The Harbor Pulse] A per good price nudge for this round's
  // Phase 1, keyed by raw good, derived room wide from what the whole harbor
  // bought last round (see computeHarborPulse in src/lib/game/harborPulse.ts)
  // and delivered on the same phase:advance broadcast that already carries
  // every captain into Phase 1 together. Read by genResourceCard in
  // ./engine/market.ts as one more multiplier; replaced every round, and
  // empty on round 1 since there is no prior round to react to.
  harborPulse: Record<string, number>;
  // [MANIFEST 03: Tidewatch Alerts] Flips true, once, the moment the whole
  // room's combined Reputation crosses TIDEWATCH_SURGE_THRESHOLD (see the
  // game:status handler in src/server/realtime.ts, which is where every
  // captain's Reputation is already visible). Read by startPhase1 to add one
  // extra card to this captain's board from the next round onward; never
  // flips back, and never touches maxRounds, difficulty, or which tier's
  // content is visible, all of which stay the host's own choice.
  tidewatchSurge: boolean;
  // The captain's persistent Renown level (see src/lib/game/legacy.ts),
  // copied onto the voyage state so the engine can gate Renown locked skills
  // like Broker's Favor without reaching back into account data. Personal to
  // each captain, exactly like money, so it never touches the shared room
  // seed. Refreshed from the captain's legacy on every load / restart.
  renownLevel: number;
  // Broker's Favor is a once per voyage skill (unlocks at Renown Level 5, see
  // BROKERS_FAVOR_UNLOCK_LEVEL). Flipped true the moment it is used and reset
  // only by starting a fresh voyage (createInitialGameState / restartGame),
  // never in endRound, which is what keeps it to one use per game rather than
  // one per round.
  brokersFavorUsed: boolean;
  equippedModules: Module[];
  // Each round's boon and module draft pools, fixed once rolled (see
  // startBoonDrafting / startModuleDrafting in engine.ts) so reopening the
  // draft screen, backing out, or reloading the page never rerolls them.
  // The only way to get a new pool mid round is the corresponding swap
  // action below, each capped at one use per round.
  boonChoices: Boon[];
  boonSwapUsed: boolean;
  _draftChoices?: Module[];
  moduleSwapUsed: boolean;
  _newModule?: Module;
  // Reset every round in startBoonDrafting, same as boonSwapUsed/
  // moduleSwapUsed above. Resolved once per round, in Phase 3, before the
  // wages and maintenance settlement: either the raid roll, which can take
  // every Gold on hand, or a guaranteed safe escort for a share of it (see
  // ./engine/pirates.ts for the odds and the fee).
  pirateAttackResolved: boolean;
  escortHired: boolean;
  // Set when a corrupt broker leaked this captain's position (Monsoon only,
  // see purchaseIntel). The rumor itself is always delivered and always true;
  // the leak only raises this round's raid odds, once, and is announced in
  // the log rather than hidden. Reset every round in startBoonDrafting.
  brokerTippedPirates: boolean;
  // Loans currently owed to other captains (debts) and by other captains
  // to this one (loansGiven). Settled voluntarily at any time, or forced
  // at the end of the final round (see settleOutstandingDebts in engine/aid.ts).
  debts: Loan[];
  loansGiven: Loan[];
  // Set only by settleOutstandingDebts, when a forced repayment at the end
  // of the final round still couldn't fully cover what was owed. Drives the
  // endgame screen's outcome instead of the normal merchant rank.
  defaultedDebt: boolean;
  // [HORIZON 01] The room's voyage mode and whether it is a solo voyage,
  // stamped on at creation and refreshed from the room on every load, the
  // same way difficulty is. A solo voyage skips the barter phase and the
  // systems that need a second captain.
  mode: VoyageMode;
  solo: boolean;
  // [HORIZON 07] The captain's chosen origin for this voyage, and whether its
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
  // opening choice is made, already set up for the room's checkpoint. Null
  // when the choice opens the voyage, which leads to the first Sea Chart.
  originDraftResume: Phase | null;
  // [HORIZON 07] The Wind Keeper's boon from last round, still blowing beside
  // the one drafted this round (see carryWind in ./engine/boons). Null for
  // every other captain.
  windBoonId: string | null;
  // [HORIZON 07] True while the Fallen Prince chooses which curio to hand
  // over, so curioChoices lists pieces aboard rather than pieces on offer.
  curioTribute: boolean;
  // [HORIZON 03] How the voyage ended (see VoyageOutcome above), set at the
  // moment it ends and null until then.
  outcome: VoyageOutcome | null;
  // [HORIZON 02] The current leg's Sea Chart, rolled when the leg begins. Null
  // on a classic voyage, which never charts a course.
  chart: VoyageChart | null;
  // The port chosen from this round's chart column, cleared as each new round
  // opens. Its trait applies for the round, and the market is held there.
  portOfCall: string | null;
  // Every port actually sailed, in round order, for the Almanac.
  route: RouteStep[];
  // [FLEET 05] Where this ship sails relative to its fleet this round. Absent
  // from every save outside a Fleet Voyage (see FormationHook above).
  formation?: FormationHook;
  // [FLEET 06] This ship's role and this round's Fleet Orders, as effects.
  // Absent from every save outside a Fleet Voyage (see FleetRoleHook above).
  fleetRole?: FleetRoleHook;
  // [FLEET 07] This round's Red Sails consequences. Absent from every save
  // outside a Fleet Voyage (see FleetRedSailsHook above).
  redSails?: FleetRedSailsHook;
  // [FLEET 09] This round's Fleet Talents, as effects. Absent from every
  // save outside a Fleet Voyage (see FleetTalentHook above).
  fleetTalents?: FleetTalentHook;
  // [FLEET 10] This round's Fleet Tiding, as its one effect on this ship.
  // Absent from every save outside a Fleet Voyage, and from every captain
  // the tiding did not name as its volunteer (see FleetTidingsHook above).
  fleetTidings?: FleetTidingsHook;
  // [FLEET 11] The starting Gold this voyage's Ensign took, once per voyage.
  // Absent from every save outside a Fleet Voyage, and from every voyage
  // under an Ensign that takes no starting Gold (see FleetEnsignHook above).
  fleetEnsign?: FleetEnsignHook;
  // [HORIZON 02] The Temple's curio choice while the chart is open. Empty
  // everywhere else.
  templeCurioChoices: string[];
  // The round in which the captain already committed to a Temple stop (bought
  // a curio or shed a Burden), locking the port of call for the rest of
  // that round so the captain cannot switch ports or reopen the tray.
  templeUsedRound: number | null;
  // [HORIZON 03] The voyage's Imperial Assessments, one per leg, rolled once
  // as a Horizon Voyage begins (see rollHorizonVoyage) and empty on a classic
  // voyage, which is what keeps every edict and Assessment rule off it.
  assessments: Assessment[];
  // [HORIZON 04] Jade Curios held, by id, in the order they were won.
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
  // [HORIZON 03] Burdens carried, by id (see BURDENS in ./constants).
  burdens: string[];
  // [HORIZON 03] Tribute a captain failed to pay on Fair Winds, where a
  // failure does not end the voyage. It falls due in full at the next
  // Assessment, on top of that Assessment's own demand, so letting a Tribute
  // lapse never costs less than paying it. Zero when nothing is owed.
  tributeArrears: number;
  // [HORIZON 06] Every Tiding resolved this voyage, in order. A round's own
  // record both keeps the chart from offering its story twice and gives the
  // chart screen the resolved card to show.
  tidingHistory: TidingRecord[];
  // Paid rumors bought this round, reset as each round's market opens. Read
  // by the Celadon Lantern, which makes the first one free.
  rumorsThisRound: number;
  // Transient: a signal for the React layer to relay over the aid:repay
  // socket event and then clear, since the pure engine functions that
  // populate it (settleOutstandingDebts) have no way to call socket.emit
  // themselves. Same convention as _draftChoices/_newModule above.
  _pendingDebtSettlements?: {
    lenderId: string;
    lenderName: string;
    amount: number;
    debtId: string;
  }[];
};

// The hold every voyage starts with: a key for every good in the catalogue,
// carrying the founding stock where there is any and zero otherwise. Built
// rather than hand written, because a hand written literal is what let charter
// goods start life absent, and an absent key is what turned a purchase into
// NaN (see normalizeInventory below and addOwnedAmount in ./engine).
function initialInventory(): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const item of ITEMS) inv[item] = STARTING_STOCK[item] ?? 0;
  return inv;
}

// Repairs a hold read back from a save. Guarantees a key for every catalogued
// good, and coerces anything non numeric to zero: a hold damaged before the
// catalogue existed stored NaN, which JSON writes as null and which would
// otherwise stay poisoned for the life of the account. Unknown but valid
// entries are preserved rather than dropped, so a good retired from the
// catalogue never silently deletes a captain's cargo.
export function normalizeInventory(raw: unknown): Record<string, number> {
  const src = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const item of ITEMS) {
    const v = src[item];
    out[item] = typeof v === "number" && Number.isFinite(v) ? v : 0;
  }
  for (const [key, v] of Object.entries(src)) {
    if (key in out) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[key] = v;
  }
  return out;
}

function emptyWorkerRoster(): Record<WorkerTypeId, Worker[]> {
  return Object.fromEntries(
    WORKER_TYPE_IDS.map((id) => [id, [] as Worker[]]),
  ) as unknown as Record<WorkerTypeId, Worker[]>;
}

// Accepts whatever a save actually holds and returns a complete roster: any
// artisan type the save predates comes back empty rather than undefined, and a
// save written before the roster existed is read from the three separate
// arrays it used to carry. Deliberately tolerant, since this runs on every
// load and a malformed roster should cost a captain their artisans, not their
// whole voyage.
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
  for (const id of WORKER_TYPE_IDS) {
    if (Array.isArray(src[id])) roster[id] = src[id] as Worker[];
  }
  if (legacy) {
    if (!Array.isArray(src.weaver) && Array.isArray(legacy.weavers))
      roster.weaver = legacy.weavers;
    if (!Array.isArray(src.master) && Array.isArray(legacy.masterWeavers))
      roster.master = legacy.masterWeavers;
    if (!Array.isArray(src.sachet_maker) && Array.isArray(legacy.sachetMakers))
      roster.sachet_maker = legacy.sachetMakers;
  }
  return roster;
}

// [HORIZON] Repairs the Horizon fields of a save read back from the server.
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
  game.solo = Boolean(room.solo ?? raw.solo);
  // [HORIZON 08] The room is the source of truth for the seal, the same way
  // it is for difficulty and mode. A save that predates seals reads as none.
  game.seal = normalizeSeal(room.seal ?? raw.seal);
  // [HORIZON 09, 10] The seed identity is refreshed from the room when the
  // caller knows it, so a daily room or a shared chart rewritten by a later
  // feature still reproduces its own voyage. An older save without one keeps
  // its stored base, or falls back to the local placeholder.
  game.seedBase =
    typeof room.seedBase === "string" && room.seedBase.length > 0
      ? room.seedBase
      : typeof raw.seedBase === "string" && raw.seedBase.length > 0
        ? raw.seedBase
        : "local";
  // [HORIZON 10] The day key follows the room the same way, and a save from
  // before daily voyages reads as an ordinary voyage.
  game.dailyKey =
    typeof room.dailyKey === "string" && room.dailyKey.length > 0
      ? room.dailyKey
      : typeof raw.dailyKey === "string" && raw.dailyKey.length > 0
        ? raw.dailyKey
        : null;
  // [HORIZON 07] A save written before origins existed reads as the Free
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
  game.windBoonId = ids([raw.windBoonId], BOONS)[0] ?? null;
  game.curioTribute = raw.curioTribute === true;
  game.outcome = normalizeVoyageOutcome(raw.outcome);
  game.curios = ids(raw.curios, CURIOS);
  game.curioDeck = ids(raw.curioDeck, CURIOS);
  game.curioChoices = ids(raw.curioChoices, CURIOS);
  // [HORIZON 07] A Pilgrim who joined a voyage already under way used to
  // have the opening choice dealt and then passed over: the Gold was paid,
  // both pieces left the deck, and no curio came aboard. A save caught that
  // way still holds the two pieces, so the choice is opened now and leads
  // back to the phase the captain was on. Anything else left of it is
  // cleared, so it can never turn a later choice toward the Sea Chart.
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
  game.curiosSpent = ids(raw.curiosSpent, CURIOS);
  game.burdens = ids(raw.burdens, BURDENS);
  // A save from before arrears existed owes nothing.
  game.tributeArrears =
    typeof raw.tributeArrears === "number" &&
    Number.isFinite(raw.tributeArrears) &&
    raw.tributeArrears > 0
      ? Math.floor(raw.tributeArrears)
      : 0;
  // [HORIZON 06] A record has to name a real round, a known port, and a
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
  // [HORIZON 02] A chart has to be complete to be trustworthy: every column
  // non empty, every card a known port with known leads, every trait one the
  // game knows. Anything less is dropped, and ensureChart rerolls the same leg
  // from the same seed the next time one is needed, so a damaged save costs
  // a redraw rather than a crash.
  const isKnownPort = (value: unknown): value is string =>
    typeof value === "string" && ALL_PORTS.includes(value);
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
  game.templeCurioChoices = ids(raw.templeCurioChoices, CURIOS);
  game.templeUsedRound =
    typeof raw.templeUsedRound === "number" &&
    Number.isFinite(raw.templeUsedRound)
      ? raw.templeUsedRound
      : null;
  // An Assessment has to carry everything the assessor, the status panel,
  // and the Levy board will read later, not just a recognisable shape. A
  // damaged save that slipped a demand with no resources, or a Tribute with
  // no figure, through this filter would crash the first screen that tried
  // to show it, so anything incomplete is dropped instead.
  const isDemand = (value: unknown): value is AssessmentDemand => {
    if (!value || typeof value !== "object") return false;
    const demand = value as Record<string, unknown>;
    if (demand.kind === "tribute")
      return typeof demand.gold === "number" && Number.isFinite(demand.gold);
    if (demand.kind === "levy") {
      if (
        typeof demand.port !== "string" ||
        typeof demand.reward !== "number" ||
        !Number.isFinite(demand.reward) ||
        !Array.isArray(demand.resources)
      )
        return false;
      return demand.resources.every((r) => {
        if (!r || typeof r !== "object") return false;
        const res = r as Record<string, unknown>;
        return (
          typeof res.type === "string" &&
          typeof res.required === "number" &&
          Number.isFinite(res.required)
        );
      });
    }
    if (demand.kind === "feat") {
      if (demand.feat === "orders")
        return (
          typeof demand.count === "number" && Number.isFinite(demand.count)
        );
      if (demand.feat === "hold_gold")
        return typeof demand.gold === "number" && Number.isFinite(demand.gold);
    }
    return false;
  };
  const isAssessment = (value: unknown): value is Assessment => {
    if (!value || typeof value !== "object") return false;
    const a = value as Record<string, unknown>;
    if (
      typeof a.round !== "number" ||
      !Number.isFinite(a.round) ||
      typeof a.leg !== "number" ||
      !Number.isFinite(a.leg) ||
      typeof a.final !== "boolean" ||
      !EDICTS.some((e) => e.id === a.edict) ||
      (a.result !== undefined && a.result !== "passed" && a.result !== "failed")
    )
      return false;
    return isDemand(a.demand);
  };
  game.assessments = Array.isArray(raw.assessments)
    ? (raw.assessments as unknown[]).filter(isAssessment)
    : [];
  // A second demand this code cannot read costs the choice, not the
  // Assessment: the demand already standing is kept.
  for (const a of game.assessments) {
    if (a.terms === undefined) continue;
    const other: unknown = (a.terms as { other?: unknown } | null)?.other;
    if (other !== null && !isDemand(other)) a.terms = { other: null };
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
  }
}

export type GameContext = {
  // Per captain deterministic seed identity, "roomId:userId" (see
  // src/lib/useGameSession.ts). Combined with the per voyage epoch on
  // GameState, this gives every captain their own market, orders, and Broker
  // intel, reproducible on reload but different from every other captain and
  // rerolled whenever the host restarts the voyage.
  seedBase: string;
  // [HORIZON 10] A shared chart replaces the captain specific part of the
  // chart seed with a room level one, so every captain in the harbor sees the
  // same ports and Tidings. Every other stream keeps using seedBase, so the
  // markets and order boards stay personal. Undefined is a personal chart,
  // which is how every room sailed before the setting existed.
  chartSeedBase?: string;
};

// startingGoldBonus comes from the captain's persistent Renown level (see
// src/lib/game/legacy.ts and useGameSession.ts's START_FRESH handling)
// so a captain with a long track record starts every fresh voyage a
// little ahead, never behind. Defaults to 0 for any caller that doesn't
// know the captain's Renown yet, so every existing call site keeps
// working unchanged.
// renownLevel defaults to 1 (Broker's Favor locked) for any caller that
// doesn't know the captain's Renown yet, mirroring startingGoldBonus above,
// so every existing call site keeps working unchanged.
// voyageEpoch defaults to 0 (the room's first voyage) for the same reason;
// callers that know the room's current epoch pass it so a fresh voyage is
// seeded distinctly from the ones before it.
// difficulty defaults to the entry tier (see DEFAULT_DIFFICULTY) so any caller
// that doesn't yet know the room's tier still produces a valid state; callers
// that know it pass it so maxRounds, starting Gold, and maintenance all follow
// the room's chosen tier.
// voyage defaults to a classic room voyage for the same reason: every caller
// that predates Horizon Voyages keeps producing exactly the state it did.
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
    // [HORIZON 10] Set only by a Daily Voyage, which carries its UTC day key.
    dailyKey?: string | null;
  } = {},
): GameState {
  const cfg = difficultyConfig(difficulty);
  const mode = normalizeVoyageMode(voyage.mode ?? DEFAULT_VOYAGE_MODE);
  // [HORIZON 08] A seal's starting Gold penalty applies before the voyage
  // begins, once, and stacks with every seal below it.
  const seal = normalizeSeal(voyage.seal ?? 0);
  return {
    inventory: initialInventory(),
    // [HORIZON 09] In a Horizon Voyage, Renown unlocks content rather than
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
    solo: Boolean(voyage.solo),
    // [HORIZON 07] A Horizon Voyage always carries an origin; a classic one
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
    // [HORIZON 08] The seal's maintenance surcharge is part of the voyage's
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
    // Explicitly undefined, not simply omitted: restartGame resets a voyage
    // via Object.assign(state, fresh), which only overwrites keys fresh
    // actually has. An omitted key isn't one of those, so a transient
    // signal left set from the voyage just abandoned (mid module draft,
    // say) would otherwise survive the restart untouched and misread by
    // the new voyage (startModuleDrafting treats a defined
    // _draftChoices as "already rolled" and skips rolling a fresh pool).
    _pendingDocksClaim: undefined,
    _draftChoices: undefined,
    _newModule: undefined,
    _pendingDebtSettlements: undefined,
  };
}
