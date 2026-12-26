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
  | "chart"
  | "barter"
  | "worker_mgmt"
  | "module_draft"
  | "module_swap"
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

// Store unscaled demands. Under Watch and Imperial Writ apply at collection.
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

export type ChartPort = {
  port: string;
  leads: string[];
  tiding?: string;
};

// Persist the entire leg so reloading cannot reroll the route.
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
  // Track applied orders to prevent replay on reconnect.
  appliedOrders: string[];
};

export type FleetRedSailsHook = {
  epoch: number;
  round: number;
  // Whether the Red Sails are high enough for pirates to roll this round.
  raids: boolean;
  // The port a Blockade has closed for this round, if any.
  closedPort: string | null;
  escortCover: boolean;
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
  // Percentage points per additional ship. Zero selects the usual reduction.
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
  // Draw each loss uniformly from the eligible types still aboard.
  | { kind: "lose_goods"; pool: readonly string[]; qty: number }
  | { kind: "burden"; burden: string }
  // Lifts one Burden, the first one carried, if any.
  | { kind: "lift_one_burden" }
  | { kind: "skilled_worker"; worker: WorkerTypeId }
  // A Jade Curio not yet aboard, drawn from the voyage's own tier.
  | { kind: "curio" };

// Live draw inputs for the Pilgrim's odds. Burdens are oldest first.
export type TidingDraws = {
  gold: number;
  casketGold: number;
  held: Readonly<Record<string, number>>;
  burdens: readonly string[];
  curios: number;
};

export type TidingOutcome = {
  weight: number;
  // The line the ledger records when this outcome lands.
  text: string;
  effects: TidingEffect[];
};

export type TidingChoice = {
  id: string;
  label: string;
  outcomes: TidingOutcome[];
  // Require payment in full even when the benefit is implicit, such as safety.
  priced?: boolean;
  origin?: OriginId;
};

export type Tiding = {
  id: string;
  title: string;
  text: string;
  legs: readonly number[];
  tier: number;
  choices: TidingChoice[];
};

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

// Reject duplicate goods because the board checks stock one line at a time.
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
  // Show actual proceeds after delivery changes the hold.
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
  helperReputationEarned: number;
  ageLenderRenown: number;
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
  // Keep purchases for missed pulse reports until the next draft settles.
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
  // Replaced picks still count as seen this round.
  _draftTaken?: string[];
  moduleSwapUsed: boolean;
  _newModule?: Module;
  pirateAttackResolved: boolean;
  escortHired: boolean;
  // Capture the crossing before further loans or Fleet decisions.
  roundCrossing?: {
    result: "escort" | "covered" | "clear" | "raid" | "bulkheads" | "arrows";
    delta: number;
  };
  // A Monsoon broker leak raises raid odds once per round.
  brokerTippedPirates: boolean;
  // Escrow must survive the loss of the in memory Barter board.
  barterEscrow?: { id: string; item: string; amount: number }[];
  // Settled trades and loans may be delivered again after reconnecting.
  tradeReceipts?: string[];
  debts: Loan[];
  loansGiven: Loan[];
  defaultedDebt: boolean;
  mode: VoyageMode;
  solo: boolean;
  origin: OriginId | null;
  originApplied: boolean;
  // The leg whose free Free Trader boon reroll has been used, 0 for none.
  originRerollLeg: number;
  originCurioDraft: boolean;
  // Return a late Pilgrim to this phase after the opening choice.
  originDraftResume: Phase | null;
  windBoonId: string | null;
  // The Fallen Prince chooses from held Curios when paying Tribute.
  curioTribute: boolean;
  outcome: VoyageOutcome | null;
  chart: VoyageChart | null;
  // Retain Sound the Shoals across chart rebuilds and Fleet settings changes.
  fleetShoals?: {
    epoch: number;
    round: number;
    from: string;
    to: string;
    renown: number;
  };
  portOfCall: string | null;
  // Every port actually sailed, in round order, for the Almanac.
  route: RouteStep[];
  formation?: FormationHook;
  fleetRole?: FleetRoleHook;
  redSails?: FleetRedSailsHook;
  fleetTalents?: FleetTalentHook;
  fleetTidings?: FleetTidingsHook;
  fleetEnsign?: FleetEnsignHook;
  // Transfers received during layup survive the rejoining allowance reset.
  fleetLayupPurse?: number;
  // Apply only the difference from the last cumulative Fleet receipt.
  fleetDebits?: {
    epoch: number;
    sequence: number;
    gold: number;
    goods: Record<string, number>;
    // An earlier layup has no final settlement or rejoin to pay this refund.
    refund?: number;
  };
  templeCurioChoices: string[];
  templeUsedRound: number | null;
  // The rite and the Curio purchase are independent, each once per stop.
  templeRiteRound: number | null;
  assessments: Assessment[];
  // Jade Curios held, by id, in the order they were won.
  curios: string[];
  curioDeck: string[];
  curioChoices: string[];
  // Spent Curios stay aboard.
  curiosSpent: string[];
  // Burdens carried, by id (see BURDENS in ./constants).
  burdens: string[];
  // Unpaid Fair Winds Tribute is added to the next Assessment.
  tributeArrears: number;
  // A resolved Tiding cannot be offered again that round.
  tidingHistory: TidingRecord[];
  rumorsThisRound: number;
  // Repayments already deducted, awaiting acknowledgement from the server.
  _pendingDebtSettlements?: {
    lenderId: string;
    lenderName: string;
    amount: number;
    debtId: string;
  }[];
};

function initialInventory(): Record<string, number> {
  const inv: Record<string, number> = {};
  for (const item of ITEMS) inv[item] = STARTING_STOCK[item] ?? 0;
  return inv;
}

// Preserve cargo even when its type has left the catalog.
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

// Older saves store the first three trades in separate arrays.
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

// A Tiding at this port can grant a Curio before the Temple opens.
export function templeTrayFor(game: GameState): string[] {
  return game.curioDeck.filter((id) => !game.curios.includes(id)).slice(0, 2);
}

export function refreshModuleCosts(game: GameState) {
  const fitted = game.equippedModules.map((mod) => mod.id);
  game.shipUpgradePenalty = fitted.includes("bulk_hauler") ? 15 : 0;
  game.maintenancePenalty = fitted.includes("overdrive_engine") ? 10 : 0;
  game.intelCost = fitted.includes("brokers_network") ? 2 : 5;
}

// Keep the saved order but load current rules and translations.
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
    // Disabling Fleet must preserve receipts for a later reconnect.
    if (game.mode === "classic" || game.solo) {
      delete game.fleetEnsign;
      delete game.fleetDebits;
    }
  }
  game.seal = normalizeSeal(room.seal ?? raw.seal);
  game.seedBase =
    typeof room.seedBase === "string" && room.seedBase.length > 0
      ? room.seedBase
      : typeof raw.seedBase === "string" && raw.seedBase.length > 0
        ? raw.seedBase
        : "local";
  // An explicit null from the room clears a stale Daily Voyage restriction.
  const day = room.dailyKey === undefined ? raw.dailyKey : room.dailyKey;
  game.dailyKey = typeof day === "string" && day.length ? day : null;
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
  refreshModuleCosts(game);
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
  const curioIds = (value: unknown) => [...new Set(ids(value, CURIOS))];
  game.curios = curioIds(raw.curios);
  game.curiosSpent = curioIds(raw.curiosSpent);
  game.curioDeck = curioIds(raw.curioDeck);
  game.curioChoices = curioIds(raw.curioChoices).filter(
    (id) =>
      game.curios.includes(id) === game.curioTribute &&
      !game.curiosSpent.includes(id),
  );
  // Reopen an unfinished Pilgrim choice on a late join.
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
  // Keep unknown story IDs so retired Tidings cannot replay.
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
  // Rebuild the whole chart if any column is missing.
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
  // A locked Temple with a visible tray means a rite in older saves.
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
  // Keep the original demand if the alternate is unreadable.
  for (const a of game.assessments) {
    if (a.terms === undefined) continue;
    const other: unknown = (a.terms as { other?: unknown } | null)?.other;
    if (other !== null && !isAssessmentDemand(other)) a.terms = { other: null };
  }
  // A classic voyage never carries Horizon state, whatever a save claims.
  if (game.mode === "classic") {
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
  const cfg = difficultyConfig(game.difficulty);
  game.maxRounds = cfg.rounds;
  game.fixedCost = cfg.maintenance + sealMaintenanceSurcharge(game.seal);
}

export type GameContext = {
  // Per captain seed. The voyage epoch changes on restart.
  seedBase: string;
  // Shared charts use the room seed. Markets and orders stay personal.
  chartSeedBase?: string;
};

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
  const seal = mode === "horizon" ? normalizeSeal(voyage.seal ?? 0) : 0;
  return {
    inventory: initialInventory(),
    // Horizon Renown unlocks content without granting starting Gold.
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
  };
}
