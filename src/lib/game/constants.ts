// =====================================================================
// PortMasters 2: Jade Horizon
// Game constants. Balance, descriptions, and overall wording come from the
// original PortMasters build this project branches from, with the fixes and
// small clarity edits made since. The project's own name is updated wherever
// it appears in the text (see README.md).
// =====================================================================

import {
  HORIZON_LEGS,
  difficultyConfig,
  horizonAssessmentRounds,
  unlockedTierFor,
  type Difficulty,
  type DifficultyConfig,
  type VoyageMode,
} from "./difficulty";

// Single source of truth for the project's display name. Every screen,
// log line, and metadata tag that shows the game's name should pull from
// this constant rather than hardcoding the string, so a future rebrand
// only has to happen in one place.
export const APP_NAME = "PortMasters 2";
export const APP_EDITION = "Jade Horizon";
export const APP_TAGLINE = "Lords of the Silk Road";

export const ICONS: Record<string, string> = {
  Gold: "💰",
  Hemp: "🧶",
  Silk: "👘",
  Tea: "🍵",
  "Linen Clothes": "👔",
  "Cotton Clothes": "👕",
  Brocade: "👗",
  Sachet: "🌸",
  "Porcelain Clay": "🧱",
  "Copper Ore": "⛏️",
  "Celadon Ware": "🫖",
  "Bronze Mirror": "🪞",
  Spices: "🌶️",
  Pearls: "🦪",
  "Foreign Balm": "🧴",
  "Pearl String": "📿",
};

export const COLORS: Record<string, string> = {
  Gold: "#D4A017",
  Hemp: "#8B7355",
  Silk: "#DC143C",
  Tea: "#228B22",
  "Linen Clothes": "#D2691E",
  "Cotton Clothes": "#4169E1",
  Brocade: "#8B008B",
  Sachet: "#FF1493",
  "Porcelain Clay": "#8FA5B6",
  "Copper Ore": "#B87333",
  "Celadon Ware": "#6FA292",
  "Bronze Mirror": "#8C7853",
  Spices: "#C1440E",
  Pearls: "#9AA7B1",
  "Foreign Balm": "#C99B6E",
  "Pearl String": "#B9A0E0",
};

// [MANIFEST 16: Colorblind Safe Palette] The set above puts Silk (a
// crimson red) and Tea (a forest green) close enough on the color wheel
// that a red green colorblind captain, the most common form by far, would
// struggle to tell them apart at a glance in the same list. This is a
// second, complete mapping for the same set of goods, built around the
// design technique that actually works for red green colorblindness:
// separate every color by lightness and saturation as well as by hue,
// never by hue alone, and keep any two colors that would clash under
// protanopia or deuteranopia (reds, greens, and browns collapsing toward
// each other) as far apart as possible. Anchored on the Okabe and Ito
// palette, a widely cited set of hues confirmed distinguishable under
// every common form of color vision deficiency. Selecting it changes
// nothing about game rules, balance, or what any other captain sees, only
// how one captain's own client renders a color already being shown to
// them anyway; see useColorPreference in src/lib/useColorPreference.ts
// for where a player turns it on.
export const COLORS_COLORBLIND_SAFE: Record<string, string> = {
  Gold: "#E8A33D",
  Hemp: "#A67C52",
  Silk: "#CC79A7",
  Tea: "#009E73",
  "Linen Clothes": "#0072B2",
  "Cotton Clothes": "#56B4E9",
  Brocade: "#D55E00",
  Sachet: "#F0E442",
  "Porcelain Clay": "#7A93A6",
  "Copper Ore": "#B5651D",
  "Celadon Ware": "#4FA98C",
  "Bronze Mirror": "#7D6852",
  Spices: "#B33F1E",
  Pearls: "#A8B4BD",
  "Foreign Balm": "#C99B6E",
  "Pearl String": "#7B6FA6",
};

// =====================================================================
// Content tiers. The founding trade (tier 0) is what every voyage starts
// with; each charter a difficulty schedules opens the next tier of goods,
// ports, and artisans (see tierUnlock in ./difficulty). Fair Winds never
// leaves tier 0, which is what keeps the entry tier exactly the game it
// has always been.
//
// Tier 2 is the final charter: spices and pearls with their finished goods,
// ports, artisans, boons, and modules. Every tier is authored and priced, so
// a difficulty that unlocks it gains a complete slice of the trade rather
// than an empty label.
// =====================================================================
export const RESOURCES_TIER0 = ["Hemp", "Silk", "Tea"] as const;
export const RESOURCES_TIER1 = ["Porcelain Clay", "Copper Ore"] as const;
export const RESOURCES_TIER2 = ["Spices", "Pearls"] as const;
export const RESOURCES = [
  ...RESOURCES_TIER0,
  ...RESOURCES_TIER1,
  ...RESOURCES_TIER2,
] as const;

export const PRODUCTS_TIER0 = [
  "Linen Clothes",
  "Cotton Clothes",
  "Brocade",
  "Sachet",
] as const;
export const PRODUCTS_TIER1 = ["Bronze Mirror", "Celadon Ware"] as const;
export const PRODUCTS_TIER2 = ["Foreign Balm", "Pearl String"] as const;
export const PRODUCTS = [
  ...PRODUCTS_TIER0,
  ...PRODUCTS_TIER1,
  ...PRODUCTS_TIER2,
] as const;
// Every tradable good across every tier, unlocked or not. This is the
// catalogue the cargo hold is built from, so a key exists for each good from
// the moment a voyage starts and no write can ever land on an absent key.
export const ITEMS = [...RESOURCES, ...PRODUCTS] as const;

// The stock a captain begins a voyage with. Anything not named here starts at
// zero; the hold is filled in from ITEMS rather than listed by hand, so a good
// a charter introduces is always represented.
export const STARTING_STOCK: Record<string, number> = {
  Hemp: 8,
  Silk: 5,
  Tea: 3,
};

// Anything a captain can put up for barter: Gold plus every raw material
// and finished good. Kept separate from RESOURCES/PRODUCTS (rather than
// folding Gold into one of those) so the existing buying/inventory
// listings that iterate those two arrays don't suddenly pick up Gold.
export const BARTER_ITEMS = ["Gold", ...RESOURCES, ...PRODUCTS] as const;
export const PORTS_TIER0 = [
  "Quanzhou Port",
  "Guangzhou Port",
  "Ningbo Port",
  "Yangzhou Port",
  "Hangzhou Port",
] as const;
export const PORTS_TIER1 = ["Fuzhou Port", "Goryeo Port"] as const;
export const PORTS_TIER2 = ["Srivijaya Port", "Dashi Port"] as const;

export const RECIPES: Record<
  string,
  { materials: Record<string, number>; value: number; worker_type: string }
> = {
  "Linen Clothes": { materials: { Hemp: 2 }, value: 15, worker_type: "weaver" },
  "Cotton Clothes": {
    materials: { Hemp: 2, Silk: 1 },
    value: 35,
    worker_type: "weaver",
  },
  Brocade: { materials: { Silk: 3 }, value: 60, worker_type: "master" },
  Sachet: {
    materials: { Silk: 1, Tea: 2 },
    value: 80,
    worker_type: "sachet_maker",
  },
  "Bronze Mirror": {
    materials: { "Copper Ore": 3 },
    value: 45,
    worker_type: "coppersmith",
  },
  "Celadon Ware": {
    materials: { "Porcelain Clay": 3 },
    value: 65,
    worker_type: "potter",
  },
  "Foreign Balm": {
    materials: { Spices: 2, Silk: 1 },
    value: 85,
    worker_type: "perfumer",
  },
  "Pearl String": {
    materials: { Pearls: 2, Silk: 1 },
    value: 105,
    worker_type: "jeweler",
  },
};

export const COMMODITIES: Record<
  string,
  { ports: string[]; basePrice: [number, number] }
> = {
  Hemp: { ports: ["Quanzhou Port", "Ningbo Port"], basePrice: [3, 6] },
  Silk: { ports: ["Hangzhou Port", "Yangzhou Port"], basePrice: [6, 10] },
  Tea: { ports: ["Guangzhou Port", "Quanzhou Port"], basePrice: [10, 14] },
  "Porcelain Clay": {
    ports: ["Quanzhou Port", "Fuzhou Port"],
    basePrice: [8, 12],
  },
  "Copper Ore": {
    ports: ["Guangzhou Port", "Goryeo Port"],
    basePrice: [10, 15],
  },
  Spices: { ports: ["Srivijaya Port", "Dashi Port"], basePrice: [14, 20] },
  Pearls: {
    ports: ["Guangzhou Port", "Srivijaya Port"],
    basePrice: [16, 24],
  },
};

export const PRODUCT_PRICES: Record<string, [number, number]> = {
  "Linen Clothes": [30, 42],
  "Cotton Clothes": [50, 65],
  Brocade: [70, 90],
  Sachet: [95, 120],
  "Bronze Mirror": [55, 72],
  "Celadon Ware": [78, 100],
  "Foreign Balm": [100, 130],
  "Pearl String": [125, 160],
};

// Relative draw weights for the port market, not probabilities: the engine
// normalizes them across whichever resources are currently unlocked (see
// genResourceCard). Weights rather than fixed probabilities is what keeps the
// founding trio at exactly 0.40 / 0.35 / 0.25 while tier 0 is all that is
// open, so Fair Winds draws precisely the market it always did, while the
// newer goods stay rarer than the staples once a charter opens.
export const RESOURCE_WEIGHTS: Record<string, number> = {
  Hemp: 40,
  Silk: 35,
  Tea: 25,
  "Porcelain Clay": 14,
  "Copper Ore": 12,
  Spices: 8,
  Pearls: 6,
};

// The artisan roster. Each type belongs to a content tier and is only
// hirable once that tier's charter has opened. WAGES is derived from this
// rather than repeated, so a wage can never drift between the two.
export type WorkerTypeId =
  | "weaver"
  | "master"
  | "sachet_maker"
  | "coppersmith"
  | "potter"
  | "perfumer"
  | "jeweler";

export type WorkerType = {
  id: WorkerTypeId;
  label: string;
  plural: string;
  icon: string;
  wage: number;
  tier: number;
};

export const WORKER_TYPES: WorkerType[] = [
  {
    id: "weaver",
    label: "Weaver",
    plural: "Weavers",
    icon: "👩‍🔧",
    wage: 8,
    tier: 0,
  },
  {
    id: "master",
    label: "Master Weaver",
    plural: "Master Weavers",
    icon: "👩‍🎨",
    wage: 12,
    tier: 0,
  },
  {
    id: "sachet_maker",
    label: "Sachet Maker",
    plural: "Sachet Makers",
    icon: "🌸",
    wage: 20,
    tier: 0,
  },
  {
    id: "coppersmith",
    label: "Coppersmith",
    plural: "Coppersmiths",
    icon: "🪞",
    wage: 12,
    tier: 1,
  },
  {
    id: "potter",
    label: "Potter",
    plural: "Potters",
    icon: "🫖",
    wage: 14,
    tier: 1,
  },
  {
    id: "perfumer",
    label: "Perfumer",
    plural: "Perfumers",
    icon: "🧴",
    wage: 18,
    tier: 2,
  },
  {
    id: "jeweler",
    label: "Jeweler",
    plural: "Jewelers",
    icon: "📿",
    wage: 24,
    tier: 2,
  },
];

export const WORKER_TYPE_IDS: WorkerTypeId[] = WORKER_TYPES.map((w) => w.id);

export function workerType(id: string): WorkerType | undefined {
  return WORKER_TYPES.find((w) => w.id === id);
}

export const WAGES: Record<string, number> = Object.fromEntries(
  WORKER_TYPES.map((w) => [w.id, w.wage]),
);

// Reputation a captain gains for lending Gold to another captain short on
// funds, scaled to the amount so a token loan doesn't pay the same as
// bailing someone out completely. Floored at 1 so even a small loan is
// worth something.
export const AID_REPUTATION_PER_GOLD = 1 / 5;

// The most Reputation one captain can earn in a single voyage from helping
// others, counting lending (AID_REPUTATION_PER_GOLD above) and backing
// (BACKING_REPUTATION_PER_GOLD below) together.
//
// Why there is a ceiling at all: without one this was the only exploit in
// the game that needed no tampering. Two captains agree in chat, one
// requests a large loan, the other grants it and banks a fifth of it as
// Reputation, and the borrower hands the Gold straight back. aid:post
// accepts any whole number, so the pair could repeat that until Reputation
// stopped meaning anything. Capping the total rather than a single loan is
// what closes it: splitting one large loan into ten small ones earns
// exactly the same.
//
// Why it is derived rather than written down: a sixteen round Monsoon
// voyage offers twice the chances to help that an eight round Fair Winds
// one does, and holds far more Gold by its midpoint. One fixed number for
// all three tiers is either mean to the long voyage or generous to the
// short one. Scaling with the tier's own length lets the ceiling breathe,
// and means a tier added later gets a sensible allowance without anyone
// remembering to come back here.
//
// The base covers a captain who is generous early in a short voyage; the
// per round term is what a long voyage adds on top. At the shipped tiers
// that works out to 96, 120 and 144, each worth five times its own number
// in Gold lent, or ten times in Gold pledged and returned whole.
//
// On the longest tier this does pass 100, the Successful Merchant rating.
// That is deliberate and not the loophole it looks like: Reputation earned
// this way requires Gold, and Gold has to be traded for first. A captain
// cannot lend their way up the ladder without having earned the stake to
// lend, so the ladder still measures trading.
const HELPER_REPUTATION_BASE = 48;
const HELPER_REPUTATION_PER_ROUND = 6;

export function helperReputationCapFor(difficulty: unknown): number {
  return (
    HELPER_REPUTATION_BASE +
    HELPER_REPUTATION_PER_ROUND * difficultyConfig(difficulty).rounds
  );
}

// [HORIZON 05] Trade Lines: seven families of boons, modules, and curios. A
// Horizon Voyage counts every equipped module and held curio for the whole
// voyage, plus the boon drafted this round. Two pieces light a line and three
// light its capstone. A classic voyage never counts or reads any of it, so
// its drafts, prices, and settlement are untouched.
export type TradeLineId =
  "loom" | "kiln" | "freight" | "broker" | "southern_seas" | "crew" | "ledger";

export type TradeLine = {
  id: TradeLineId;
  name: string;
  icon: string;
  light: string;
  capstone: string;
  tone: string;
};

export const TRADE_LINES: TradeLine[] = [
  {
    id: "loom",
    name: "Loom",
    icon: "🧵",
    light: "Hemp and Silk cost 1 Gold less per unit.",
    capstone: "Brocade and Sachet orders pay 15% more.",
    tone: "border-rose-500/30 text-rose-200",
  },
  {
    id: "kiln",
    name: "Kiln",
    icon: "🏮",
    light: "Porcelain Clay and Copper Ore cost 1 Gold less per unit.",
    capstone: "Celadon Ware and Bronze Mirror orders pay 15% more.",
    tone: "border-orange-500/30 text-orange-200",
  },
  {
    id: "freight",
    name: "Freight",
    icon: "⚓",
    light:
      "Every order's freight is 2 Gold cheaper, never below its minimum, before module discounts.",
    capstone: "No order's freight exceeds 10 Gold before any Edict changes it.",
    tone: "border-sky-500/30 text-sky-200",
  },
  {
    id: "broker",
    name: "Broker",
    icon: "🕵️",
    light: "Broker rumors cost 2 Gold less.",
    capstone: "Orders backed by a revealed tip pay 15% more.",
    tone: "border-violet-500/30 text-violet-200",
  },
  {
    id: "southern_seas",
    name: "Southern Seas",
    icon: "🧭",
    light: "Pirate raid risk is 10% lower.",
    capstone: "Foreign Balm and Pearl String orders pay 15% more.",
    tone: "border-cyan-500/30 text-cyan-200",
  },
  {
    id: "crew",
    name: "Crew",
    icon: "🛠️",
    light: "Wages are 10% lower.",
    capstone: "Every working artisan makes one extra item each round.",
    tone: "border-amber-500/30 text-amber-200",
  },
  {
    id: "ledger",
    name: "Ledger",
    icon: "📜",
    light: "Income tax is 2 points lower.",
    capstone: "VAT is halved.",
    tone: "border-emerald-500/30 text-emerald-200",
  },
];

export function tradeLineById(id: TradeLineId): TradeLine {
  return TRADE_LINES.find((l) => l.id === id)!;
}

// [HORIZON 07] Captain Origins: who a captain is before the voyage begins.
// An origin is a starting loadout plus one lasting rule, chosen per captain
// and per voyage. Every origin here is Open unless its unlock level says
// otherwise; the Almanac (09) later turns Renown into a content ladder, but
// origins already gate on the same number.
export type OriginId =
  | "free_trader"
  | "silk_heiress"
  | "shipwrights_daughter"
  | "smuggler"
  | "imperial_clerk"
  | "pilgrim";

export type Origin = {
  id: OriginId;
  name: string;
  icon: string;
  // What the captain starts the voyage with, in plain player words.
  loadout: string;
  // The lasting rule, in plain player words.
  rule: string;
  // The Renown level that unlocks this origin.
  unlockLevel: number;
};

export const ORIGINS: Origin[] = [
  {
    id: "free_trader",
    name: "The Free Trader",
    icon: "🧭",
    loadout: "The standard start",
    rule: "The first boon reroll each leg is free, unless a Jade Seal sets a price.",
    unlockLevel: 1,
  },
  {
    id: "silk_heiress",
    name: "The Silk Heiress",
    icon: "🧵",
    loadout: "A skilled Master Weaver, 6 extra Silk, 30 Gold less",
    rule: "Loom line bonuses need one fewer piece.",
    unlockLevel: 1,
  },
  {
    id: "shipwrights_daughter",
    name: "The Shipwright's Daughter",
    icon: "🛠️",
    loadout: "Ship level 1, 25 Gold less",
    rule: "Ship upgrades cost 10 Gold less before the Shipyard discount, and module drafts offer four choices.",
    unlockLevel: 2,
  },
  {
    id: "smuggler",
    name: "The Smuggler",
    icon: "🏴‍☠️",
    loadout: "Ship level 1 with Smuggler's Hold installed",
    rule: "Raid chance is 5 points higher before reductions, and rumors cost 1 Gold.",
    unlockLevel: 4,
  },
  {
    id: "imperial_clerk",
    name: "The Imperial Clerk",
    icon: "📜",
    loadout: "20 Gold less",
    rule: "Assessments demand 15% less.",
    unlockLevel: 6,
  },
  {
    id: "pilgrim",
    name: "The Pilgrim",
    icon: "🏺",
    loadout: "A Jade Curio chosen from two, 30 Gold less",
    rule: "Tidings show exact odds, and Temples shed Burdens for free.",
    unlockLevel: 8,
  },
];

export function originById(id: OriginId): Origin {
  return ORIGINS.find((o) => o.id === id)!;
}

// Anything unknown, missing, or written by a save that predates origins reads
// as the Free Trader, the one origin that changes nothing about the start.
export function normalizeOrigin(value: unknown): OriginId {
  return ORIGINS.some((o) => o.id === value)
    ? (value as OriginId)
    : "free_trader";
}

export function originUnlocked(id: OriginId, renownLevel: number): boolean {
  return renownLevel >= originById(id).unlockLevel;
}

export type Boon = {
  id: string;
  name: string;
  icon: string;
  desc: string;
  // [HORIZON 05] The Trade Line this boon belongs to. Only a Horizon Voyage
  // reads it, so a classic draft is unchanged. Absent is the same as null.
  line?: TradeLineId | null;
  modifiers: Record<string, number>;
};

export const BOONS_TIER0: Boon[] = [
  {
    id: "silk_wind",
    name: "Silk Winds",
    icon: "🌬️",
    desc: "Freight on orders carrying Silk, Cotton Clothes, Brocade or Sachet is halved this round, down to the freight minimum.",
    line: "loom",
    modifiers: { transport_silk_discount: 0.5 },
  },
  {
    id: "favorable_tides",
    name: "Favorable Tides",
    icon: "🌊",
    desc: "Freight is 4 Gold cheaper on every order this round, never below 5 Gold (3 with the Tide Table), before module discounts.",
    line: "freight",
    modifiers: { transport_flat_discount: 4 },
  },
  {
    id: "merchant_charm",
    name: "Merchant's Charm",
    icon: "✨",
    desc: "15% discount on all port purchases this round.",
    line: "ledger",
    modifiers: { purchase_discount: 0.15 },
  },
  {
    id: "artisan_inspiration",
    name: "Artisan's Inspiration",
    icon: "🔨",
    desc: "Every working artisan produces +1 extra item this round.",
    line: "crew",
    modifiers: { worker_bonus_production: 1 },
  },
  {
    id: "emergency_loan",
    name: "Emergency Loan",
    icon: "💰",
    desc: "Gain 40 Gold immediately. No strings attached.",
    line: "ledger",
    modifiers: { instant_gold: 40 },
  },
  {
    id: "tax_shelter",
    name: "Tax Shelter",
    icon: "📜",
    desc: "Income tax rate is 5% this round, before port and Trade Line modifiers.",
    line: "ledger",
    modifiers: { income_tax_override: 0.05 },
  },
  {
    id: "hemp_monopoly",
    name: "Hemp Monopoly",
    icon: "🧶",
    desc: "Hemp purchase prices reduced by 2 Gold per unit this round.",
    line: "loom",
    modifiers: { hemp_price_reduction: 2 },
  },
  {
    id: "master_apprentice",
    name: "Master's Apprentice",
    icon: "🎓",
    desc: "All artisan wages are halved this round.",
    line: "crew",
    modifiers: { hire_discount: 0.5 },
  },
];

// Drafted only once the first charter has opened, so they can lean on the
// goods it brings without ever appearing in a voyage that has no use for them.
export const BOONS_TIER1: Boon[] = [
  {
    id: "farsight",
    name: "Farsight",
    icon: "🔮",
    desc: "Reveals one Broker's rumor for free this round.",
    line: "broker",
    modifiers: { free_intel: 1 },
  },
  {
    id: "kiln_and_forge_guild",
    name: "Kiln and Forge Guild",
    icon: "🏮",
    desc: "Celadon Ware & Bronze Mirror orders pay 15% more this round.",
    line: "kiln",
    modifiers: { charter_order_bonus: 0.15 },
  },
  {
    id: "frontier_tariff_relief",
    name: "Frontier Tariff Relief",
    icon: "🧾",
    desc: "VAT on finished goods is halved this round.",
    line: "ledger",
    modifiers: { vat_discount: 0.5 },
  },
];

export const BOONS_TIER2: Boon[] = [
  {
    id: "exotic_treasures",
    name: "Exotic Treasures",
    icon: "💎",
    desc: "Foreign Balm & Pearl String orders pay 15% more this round.",
    line: "southern_seas",
    modifiers: { exotic_order_bonus: 0.15 },
  },
  {
    id: "deep_sea_escort_pact",
    name: "Deep Sea Escort Pact",
    icon: "🛡️",
    desc: "Escort cost halved; pirate risk halved this round.",
    line: "southern_seas",
    modifiers: { escort_discount: 0.5, pirate_risk_discount: 0.5 },
  },
  {
    id: "merchants_converge",
    name: "Merchants Converge",
    icon: "🛍️",
    desc: "One extra trade order appears on this round's board.",
    line: "broker",
    modifiers: { extra_order: 1 },
  },
];

export const BOONS: Boon[] = [...BOONS_TIER0, ...BOONS_TIER1, ...BOONS_TIER2];

export type Module = {
  id: string;
  name: string;
  icon: string;
  desc: string;
  // [HORIZON 05] The Trade Line this module belongs to, read only on a
  // Horizon Voyage. Absent is the same as null.
  line?: TradeLineId | null;
};

export const MODULES_TIER0: Module[] = [
  {
    id: "smugglers_hold",
    name: "Smuggler's Hold",
    icon: "🏴‍☠️",
    desc: "Port purchases cost 15% less. Income Tax is 20% higher.",
    line: "ledger",
  },
  {
    id: "bulk_hauler",
    name: "Bulk Hauler Rigging",
    icon: "🏗️",
    desc: "Freight is 1 Gold cheaper per item. Ship upgrades cost 15 Gold more.",
    line: "freight",
  },
  {
    id: "artisans_workshop",
    name: "Artisan's Workshop",
    icon: "🛠️",
    desc: "Artisans produce +1 item. Wages +20%.",
    line: "crew",
  },
  {
    id: "tax_evasion",
    name: "Tax Evasion Ledger",
    icon: "📕",
    desc: "Income Tax & VAT halved. 15% chance to lose 20 Gold on order complete (Audit).",
    line: "ledger",
  },
  {
    id: "silk_monopoly",
    name: "Silk Road Monopoly",
    icon: "👘",
    desc: "Orders carrying Silk, Cotton Clothes, Brocade or Sachet ship free and pay 20% more.",
    line: "loom",
  },
  {
    id: "brokers_network",
    name: "Broker's Network",
    icon: "🕵️",
    desc: "Rumors cost 2 Gold each, and every purchase reveals up to 2.",
    line: "broker",
  },
  {
    id: "salvage_crane",
    name: "Salvage Crane",
    icon: "♻️",
    desc: "30% chance to refund an order's freight when you complete it.",
    line: "freight",
  },
  {
    id: "overdrive_engine",
    name: "Overdrive Engine",
    icon: "⚙️",
    desc: "Freight is 5 Gold cheaper per order. Maintenance costs 10 Gold more.",
    line: "freight",
  },
];

// Drafted only once the first charter has opened, same as BOONS_TIER1.
export const MODULES_TIER1: Module[] = [
  {
    id: "bureau_token",
    name: "Maritime Bureau Token",
    icon: "🎫",
    desc: "Charter goods (Porcelain Clay, Copper Ore and their products) pay +10% on orders.",
    line: "kiln",
  },
  {
    id: "kiln_cellar",
    name: "Kiln Cellar",
    icon: "🔥",
    desc: "Porcelain Clay and Copper Ore cost 2 Gold less per unit.",
    line: "kiln",
  },
  {
    id: "ocean_relay",
    name: "Ocean Interpreter",
    icon: "📡",
    desc: "Broker's Whisper reveals 1 extra rumor at no extra cost.",
    line: "broker",
  },
];

export const MODULES_TIER2: Module[] = [
  {
    id: "foreign_quarter_pass",
    name: "Foreign Quarter Pass",
    icon: "🪪",
    desc: "Spices and Pearls cost 3 Gold less per unit.",
    line: "southern_seas",
  },
  {
    id: "persian_dome_compass",
    name: "Persian Dome Compass",
    icon: "🧿",
    desc: "Pirate raid risk reduced by 30%.",
    line: "southern_seas",
  },
  {
    id: "fleet_of_treasures",
    name: "Fleet of Treasures",
    icon: "⛵",
    desc: "Freight on Foreign Balm & Pearl String orders is 3 Gold cheaper per unit.",
    line: "southern_seas",
  },
];

export const MODULES: Module[] = [
  ...MODULES_TIER0,
  ...MODULES_TIER1,
  ...MODULES_TIER2,
];

// [HORIZON 04, 05] Jade Curios: treasures kept for a whole Horizon Voyage, won
// by passing an Imperial Assessment (see docs/HORIZON_PLAN.md). Shaped like
// MODULES, plus the Trade Line each belongs to (counted by Feature 05) and the
// content tier whose goods it needs, so a voyage that never opens that tier is
// never offered it. Each effect is read where the matching module or boon
// effect already is, through hasCurio in ./engine/core, so what a screen
// quotes and what settlement charges stay one calculation.
export type CurioLine = TradeLineId;

export type Curio = {
  id: string;
  name: string;
  icon: string;
  desc: string;
  line: CurioLine | null;
  tier: number;
};

export const CURIOS: Curio[] = [
  {
    id: "weavers_thimble",
    name: "Weaver's Thimble",
    icon: "🪡",
    desc: "Every Weaver and Master Weaver you hire arrives skilled.",
    line: "loom",
    tier: 0,
  },
  {
    id: "silkworm_basket",
    name: "Silkworm Basket",
    icon: "🧺",
    desc: "Silk costs 1 Gold less per unit at the port market.",
    line: "loom",
    tier: 0,
  },
  {
    id: "dragon_kiln_ember",
    name: "Dragon Kiln Ember",
    icon: "🔥",
    desc: "Celadon Ware and Bronze Mirror orders pay 10% more.",
    line: "kiln",
    tier: 1,
  },
  {
    id: "glaziers_seal",
    name: "Glazier's Seal",
    icon: "🏺",
    desc: "Every Potter and Coppersmith you hire arrives skilled.",
    line: "kiln",
    tier: 1,
  },
  {
    id: "tide_table",
    name: "Tide Table",
    icon: "📅",
    desc: "Freight floors at 3 Gold instead of 5 before module discounts.",
    line: "freight",
    tier: 0,
  },
  {
    id: "lacquered_hull",
    name: "Lacquered Hull",
    icon: "🛶",
    desc: "Ship maintenance costs 4 Gold less every round.",
    line: "freight",
    tier: 0,
  },
  {
    id: "celadon_lantern",
    name: "Celadon Lantern",
    icon: "🏮",
    desc: "Your first rumor each round is free.",
    line: "broker",
    tier: 0,
  },
  {
    id: "teahouse_token",
    name: "Teahouse Token",
    icon: "🍵",
    desc: "One extra buyer joins your trade board every round.",
    line: "broker",
    tier: 0,
  },
  {
    id: "monsoon_pennant",
    name: "Monsoon Pennant",
    icon: "🎏",
    desc: "Escorts cost half.",
    line: "southern_seas",
    tier: 0,
  },
  {
    id: "spice_scale",
    name: "Spice Merchant's Scale",
    icon: "⚖️",
    desc: "Foreign Balm and Pearl String orders pay 10% more.",
    line: "southern_seas",
    tier: 2,
  },
  {
    id: "rice_wine_cask",
    name: "Rice Wine Cask",
    icon: "🍶",
    desc: "Wages are 2 Gold lower per artisan.",
    line: "crew",
    tier: 0,
  },
  {
    id: "foremans_whistle",
    name: "Foreman's Whistle",
    icon: "📯",
    desc: "Artisans become skilled after their first finished item instead of their second.",
    line: "crew",
    tier: 0,
  },
  {
    id: "lacquer_ledger",
    name: "Lacquer Ledger",
    icon: "📒",
    desc: "No income tax in a round where you complete three or more orders.",
    line: "ledger",
    tier: 0,
  },
  {
    id: "quanzhou_abacus",
    name: "Quanzhou Abacus",
    icon: "🧮",
    desc: "Your first order each round pays 10% more.",
    line: "ledger",
    tier: 0,
  },
  {
    id: "jade_cicada",
    name: "Jade Cicada",
    icon: "🪲",
    desc: "The first time you would go bankrupt, you survive with 0 Gold instead. Once.",
    line: null,
    tier: 0,
  },
  {
    id: "imperial_writ",
    name: "Imperial Writ",
    icon: "📜",
    desc: "Your next Assessment demands 20% less. Spent when that Assessment ends.",
    line: null,
    tier: 0,
  },
];

export function curioById(id: string): Curio | undefined {
  return CURIOS.find((c) => c.id === id);
}

// [HORIZON 03] The edicts an Imperial Assessment can bring. Each one holds for
// the whole of the Assessment's round, from the boon draft to the settlement,
// and is read in the same functions that price what it touches (see
// activeEdict in ./engine/core).
export type EdictId =
  | "salt_commissioner"
  | "customs_censor"
  | "grain_inspector"
  | "admiralty_envoy"
  | "silk_censor"
  | "ministry_of_rites";

export type Edict = { id: EdictId; name: string; icon: string; desc: string };

export const EDICTS: Edict[] = [
  {
    id: "salt_commissioner",
    name: "The Salt Commissioner",
    icon: "🧂",
    desc: "Freight doubles this round.",
  },
  {
    id: "customs_censor",
    name: "The Customs Censor",
    icon: "🧾",
    desc: "VAT doubles this round.",
  },
  {
    id: "grain_inspector",
    name: "The Grain Inspector",
    icon: "🌾",
    desc: "Two fewer cargo lots at the port market this round.",
  },
  {
    id: "admiralty_envoy",
    name: "The Admiralty Envoy",
    icon: "⚓",
    desc: "No escort can be hired this round.",
  },
  {
    id: "silk_censor",
    name: "The Silk Censor",
    icon: "👘",
    desc: "Orders carrying Silk, Cotton Clothes, Brocade or Sachet pay 20% less this round.",
  },
  {
    id: "ministry_of_rites",
    name: "The Ministry of Rites",
    icon: "🏯",
    desc: "No boon this round.",
  },
];

export function edictById(id: string | null | undefined): Edict | undefined {
  return EDICTS.find((e) => e.id === id);
}

// [HORIZON 03] Burdens: lasting drawbacks carried until something sheds them.
// Under Watch was the only one in Wave One; Tidings added the other two in
// Wave Two.
export type Burden = { id: string; name: string; icon: string; desc: string };

export const BURDENS: Burden[] = [
  {
    id: "under_watch",
    name: "Under Watch",
    icon: "👁️",
    desc: "Your next Assessment demands 25% more. Lifted when that Assessment ends.",
  },
  {
    id: "owed_favor",
    name: "Owed a Favor",
    icon: "🤝",
    desc: "Your next Assessment demands 20% more. Lifted when that Assessment ends.",
  },
  {
    id: "ill_repute",
    name: "Ill Repute",
    icon: "🌫️",
    desc: "Every order pays 5% less until a Temple rite or a Tiding lifts it.",
  },
];

export function burdenById(id: string): Burden | undefined {
  return BURDENS.find((b) => b.id === id);
}

// Voyage length, raid odds, the escort fee, and how many cards each board
// rolls all used to be flat constants in this file. They vary by difficulty
// tier now, so they live in ./difficulty instead; the fair_winds tier carries
// the exact values this file used to hold. The starting fixed cost, ship
// upgrade cost ladder, and intel cost still live directly on the initial
// GameState (see createInitialGameState in ./types.ts).

// How a single voyage's final Reputation reads on the Endgame screen (see
// merchantRatingForScore in engine.ts). Ordered highest threshold first so
// the lookup is a plain first match scan; the last entry's minScore of 0
// is the catch all floor. The top entry also doubles as the threshold for
// the "king_of_silk_road" merit in src/lib/game/merits.ts, so retuning it
// here moves both places at once instead of drifting apart.
export type MerchantRating = { minScore: number; icon: string; label: string };
export const MERCHANT_RATINGS: MerchantRating[] = [
  { minScore: 300, icon: "👑", label: "King of Silk Road" },
  { minScore: 200, icon: "🏆", label: "Maritime Tycoon" },
  { minScore: 100, icon: "⭐", label: "Successful Merchant" },
  { minScore: 50, icon: "👍", label: "Qualified Trader" },
  { minScore: 0, icon: "🌊", label: "Novice Merchant" },
];

// Broker's Favor: a Renown gated, once per voyage skill a captain invokes in
// Phase 2 to summon one extra guaranteed trade order for a chosen quantity of
// a good they are already holding, so a hold full of otherwise unsellable
// stock still has a buyer. Unlocks at Renown Level 5 (the Trade Officer
// tier, see src/lib/game/legacy.ts). A captain may ask for any quantity up
// to their full hold; the Broker's commission (see brokersFavorCommission in
// engine.ts) is a saturating curve rather than a flat rate, so net payout
// approaches this cap but can never exceed it, no matter how large the ask.
export const BROKERS_FAVOR_UNLOCK_LEVEL = 5;
export const BROKERS_FAVOR_PAYOUT_CAP = 200;

// [MANIFEST 02: Word on the Docks] A room wide race, layered alongside the
// scheduled Imperial Mandates above rather than replacing them: whichever
// captain is first in the harbor to complete this many trade orders across
// the whole voyage (cumulative, not per round, see GameState.
// totalOrdersCompleted) wins a flat Gold reward, announced to the room the
// moment it happens. Deliberately tier independent, same reward and same
// threshold on every difficulty, since the point is a spontaneous race
// between real captains, not one more dial to retune per tier.
export const WORD_ON_THE_DOCKS_THRESHOLD = 5;
export const WORD_ON_THE_DOCKS_REWARD = 25;

// [MANIFEST 03: Tidewatch Alerts] Deliberately not a difficulty dial: this
// never changes voyage length, card count baseline, or which tier's content
// is visible, all of which stay entirely the host's choice (see
// difficulty.ts). Once every active captain's own reported Reputation
// (GameState.score) sums past this, room wide, the harbor takes notice of a
// bustling crew and every captain's Phase 1 board gets one extra card for
// the rest of the voyage. A one time, one direction flip per voyage, purely
// additive on top of whatever the difficulty tier's own charter schedule is
// already doing, and never subtracted back out. See the game:status handler
// in src/server/realtime.ts for where the combined total is actually read.
export const TIDEWATCH_SURGE_THRESHOLD = 500;

// [MANIFEST 04: Convoy Ventures] A pooled, multi captain investment: gold
// only (see the ConvoyVenture Prisma model), too large a target for one
// captain to fund comfortably alone, open to contributions from anyone in
// the room until its deadline round. Fills the instant contributions reach
// targetGold, splitting a reward (targetGold times the payout multiplier)
// across every contributor in exact proportion to what they put in. Missing
// the deadline instead pays every contributor back only a fraction of their
// own stake, so joining one is a real wager on the room finishing it, not a
// free favor with no downside. See src/server/realtime.ts for where a
// venture is actually posted, contributed to, and resolved.
export const CONVOY_VENTURE_MIN_TARGET = 150;
export const CONVOY_VENTURE_MAX_TARGET = 2000;
export const CONVOY_VENTURE_MIN_ROUNDS_AHEAD = 1;
export const CONVOY_VENTURE_MAX_ROUNDS_AHEAD = 6;
export const CONVOY_VENTURE_PAYOUT_MULTIPLIER = 1.5;
export const CONVOY_VENTURE_FAILURE_REFUND_RATE = 0.5;
// [MANIFEST 04 fix] No single captain may ever fund more than this share of
// a venture's own target, on their own. Without this, a captain could post
// a venture and instantly fill it entirely with their own Gold, alone,
// which is worse than the original repeat fill exploit: it still prints a
// bounded amount of free Gold, and it burns the whole room's one shared
// chance for the voyage in the process, locking every other captain out
// for personal gain instead of the room's. Capping each contributor's own
// share below half is what actually forces at least one other captain to
// genuinely take part before a venture can ever fill.
export const CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE = 0.5;

// [MANIFEST 05: Backing] A third captain can cosign part of an existing
// loan between two others, pledging their own Gold as a safety net for the
// lender. The pledge is escrowed immediately, the same moment every other
// commitment in this game is (a barter offer, an aid loan, a Convoy
// Venture contribution), and is only ever spent if the loan actually
// defaults, up to whatever the backer pledged. If the loan is repaid in
// full and the backing is never called on, the backer gets their whole
// pledge back, plus a small Reputation bonus for having genuinely put
// Gold at risk that paid off, half of what the lender themselves earns per
// Gold lent (see AID_REPUTATION_PER_GOLD), since backing is a supporting
// role, not the primary loan.
export const BACKING_REPUTATION_PER_GOLD = AID_REPUTATION_PER_GOLD / 2;

// =====================================================================
// Player facing copy. The wording is preserved from the original game; the
// numbers are not baked in any more, because they now depend on the room's
// difficulty tier (see ./difficulty). Every figure a captain could act on
// (voyage length, raid odds, escort fee, mandate rounds) is derived from the
// tier's config, so the guide can never quote a number the engine doesn't use.
// =====================================================================

// "a 20% chance", or "a 22% chance that rises to 30% past the midpoint" on a
// tier whose raid odds step up at the halfway mark.
function raidCopy(cfg: DifficultyConfig): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [first, second] = cfg.pirateChance;
  return second === undefined || second === first
    ? `a ${pct(first)} chance`
    : `a ${pct(first)} chance that rises to ${pct(second)} past the midpoint`;
}

function escortPct(cfg: DifficultyConfig): string {
  return `${Math.round(cfg.escortCostRate * 100)}%`;
}

function mandateRounds(cfg: DifficultyConfig): number[] {
  return Object.keys(cfg.mandates)
    .map(Number)
    .sort((a, b) => a - b);
}

// "8 to 20" on Fair Winds, wider on a tier whose charters bring pricier
// artisans: the cheapest and dearest wage among every artisan this tier
// opens before its voyage ends.
function wageRange(cfg: DifficultyConfig): string {
  const topTier = unlockedTierFor(cfg.key, cfg.rounds);
  const wages = WORKER_TYPES.filter((w) => w.tier <= topTier).map(
    (w) => w.wage,
  );
  return `${Math.min(...wages)} to ${Math.max(...wages)}`;
}

// The goods and artisans each content tier brings, one entry per tier, used
// by both the charter copy and the Horizon leg copy below.
const GOODS_BY_TIER = [
  [...RESOURCES_TIER0, ...PRODUCTS_TIER0],
  [...RESOURCES_TIER1, ...PRODUCTS_TIER1],
  [...RESOURCES_TIER2, ...PRODUCTS_TIER2],
];

function listOf(items: string[]): string {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    : items.join("");
}

// The guide's charter section, one line per charter this tier schedules,
// built from the tiered content itself so it names exactly what arrives.
// Empty on a tier that never opens one.
function charterCopy(cfg: DifficultyConfig): string {
  const opens = Object.entries(cfg.tierUnlock)
    .map(([tier, round]) => ({ tier: Number(tier), round }))
    .sort((a, b) => a.round - b.round);
  if (!opens.length) return "";
  const lines = opens.map(({ tier, round }) => {
    const artisans = WORKER_TYPES.filter((w) => w.tier === tier).map(
      (w) => w.plural,
    );
    return `• Round ${round}: ${listOf(GOODS_BY_TIER[tier])} reach the market, with ${listOf(artisans)} to hire`;
  });
  return `\n🗺️ Silk Road Charter:\n${lines.join("\n")}\n• Each charter also widens both boards and adds new boons and modules to the drafts\n`;
}

// [HORIZON 01] The same section for a Horizon Voyage: the road opens by leg
// rather than by charter, so each new tier is announced on the first round of
// the leg it arrives with. Every tier sails at least two legs, so this always
// names at least one opening.
function horizonCharterCopy(cfg: DifficultyConfig): string {
  const legs = HORIZON_LEGS[cfg.key];
  const opens: { tier: number; round: number }[] = [];
  let firstRound = 1;
  legs.legs.forEach((n, i) => {
    if (i > 0) opens.push({ tier: i, round: firstRound });
    firstRound += n;
  });
  if (!opens.length) return "";
  const lines = opens.map(({ tier, round }) => {
    const artisans = WORKER_TYPES.filter((w) => w.tier === tier).map(
      (w) => w.plural,
    );
    return `• Round ${round}: ${listOf(GOODS_BY_TIER[tier])} reach the market, with ${listOf(artisans)} to hire`;
  });
  return `\n🗺️ Opening the Road:\n${lines.join("\n")}\n• Every new leg also widens both boards and adds new boons and modules to the drafts\n`;
}

export function tutorialSteps(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): { title: string; content: string }[] {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const watch = burdenById("under_watch");
  const phaseCols = solo ? 2 : 3;
  // [HORIZON 07] The origin cards, written from the same table the picker
  // reads, so the tutorial cannot drift from what the choice actually does.
  const originList = ORIGINS.map(
    (o) =>
      `<li>${o.icon} <strong>${o.name}</strong>: ${o.loadout}. ${o.rule}${
        o.unlockLevel > 1 ? ` Unlocks at Renown ${o.unlockLevel}.` : ""
      }</li>`,
  ).join("\n  ");
  return [
    {
      title: "⚓ Welcome aboard",
      content: `<p>${APP_NAME} puts you on the ancient Silk Road. ${cfg.rounds} rounds, limited Gold, and a lot of merchants trying to outmaneuver you at every port.</p>
<p>These waters are <strong>${cfg.name}</strong>: ${cfg.tagline}</p>
${horizon ? `<p>This is a <strong>Horizon Voyage</strong>. The ${cfg.rounds} rounds are cut into ${legs.legs.length} legs (${legs.legs.join(" then ")} rounds), and every leg ends with an <strong>Imperial Assessment</strong>. ${legs.impoundOnFail ? "Fail one and the assessor impounds your ship, ending the voyage on the spot." : "On these gentler waters a failed Assessment only leaves you Under Watch."}</p>` : ""}
${solo ? "<p>You sail alone. There are no other captains, no bartering, and nobody to lend you Gold. The port market, the order board, and your own planning are the whole of it.</p>" : ""}
<p>The rules are easy to pick up, but money is tight early on and a string of bad calls compounds quickly. This walks through the rules that catch new captains out most.</p>
<p style="color:#777;font-size:13px">A few minutes to read. Saves a lot of frustrated restarts.</p>`,
    },
    {
      title: "🏆 What you're playing for",
      content: `<p>After ${cfg.rounds} rounds, the captain with the highest Reputation wins the title of <strong>Sea Master</strong>. Reputation comes from trade profits and fulfilled orders.</p>
${horizon ? `<p>Each leg also closes with an <strong>Imperial Assessment</strong>, on ${assessmentRounds.length === 1 ? "round" : "rounds"} ${assessmentRounds.join(", ")} on these waters. Passing every one keeps the voyage alive and earns the Emperor's commendation at the end.</p>` : ""}
${solo ? "<p>A solo voyage crowns no one, since there is no one to race. Your Reputation and Renown are recorded all the same.</p>" : ""}
<p>One rule overrides everything else: <strong>do not go bankrupt</strong>. If you cannot cover wages or maintenance when they come due, your voyage ends on the spot. There is no coming back from it.</p>
${horizon ? `<p>Starting Gold begins at <strong>${cfg.startingGold}</strong> on unsealed waters. Your Renown adds no Gold in a Horizon Voyage; it opens Almanac pages and more Captain Origins instead. Jade Seals are a separate ladder: Seal I is open from the start, and completing a voyage at a seal opens the next. A seal can add its own hardship, and Seal VI takes another 20 Gold off the purse.</p>` : `<p>Starting Gold is <strong>${cfg.startingGold}</strong>, plus a small bonus as your Renown grows. That is enough to get going, but not enough to be careless with.</p>`}`,
    },
    {
      title: "🔄 How a round works",
      content: `<p>Each of the ${cfg.rounds} rounds runs through ${horizon ? "these steps" : "four core phases"} in order${solo ? "" : ", with a quick bartering window right after buying"}:</p>
<div style="display:grid;grid-template-columns:repeat(${phaseCols},1fr);gap:8px;margin:12px 0">
  ${horizon ? `<div style="background:#E0F2F1;border-radius:6px;padding:10px;border-left:3px solid #00796B"><strong>🧭 Chart</strong><br><span style="font-size:12px;color:#444">Pick the round's port of call</span></div>` : ""}
  <div style="background:#E8F5E9;border-radius:6px;padding:10px;border-left:3px solid #4CAF50"><strong>1️⃣ Buy</strong><br><span style="font-size:12px;color:#444">Stock up at port markets</span></div>
  ${solo ? "" : `<div style="background:#FFF8E1;border-radius:6px;padding:10px;border-left:3px solid #FFA000"><strong>🤝 Barter</strong><br><span style="font-size:12px;color:#444">Swap goods with other captains</span></div>`}
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;border-left:3px solid #2196F3"><strong>2️⃣ Trade</strong><br><span style="font-size:12px;color:#444">Sell to waiting buyers</span></div>
  <div style="background:#FFF3CD;border-radius:6px;padding:10px;border-left:3px solid #FFC107"><strong>3️⃣ Settle</strong><br><span style="font-size:12px;color:#444">Production lands, bills come due</span></div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;border-left:3px solid #E91E63"><strong>4️⃣ Upgrade</strong><br><span style="font-size:12px;color:#444">Improve your ship</span></div>
</div>
${horizon ? "<p>A Horizon round opens on the <strong>Sea Chart</strong>: choose a port of call, then the Boon draft follows. The port holds that round's market, and its trait, if it has one, applies until the round ends.</p>" : ""}
${horizon ? "<p>On a round that closes a leg, the <strong>Imperial Assessment</strong> is checked right after the bills in Phase 3.</p>" : ""}
<p style="font-size:12px;color:#666;margin:4px 0 0"><kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">Ctrl+N</kbd> moves you between phases without clicking.</p>`,
    },
    {
      title: "🏪 Phase 1: Buying",
      content: `<p>The port market has Hemp, Silk, and Tea at prices that shift every round. Buy now${solo ? "" : ", barter if you need to"}, then sell in Phase 2. That is the core loop.</p>
${horizon ? "<p>Horizon Voyages open new goods, ports, and artisans as the legs go by. The full guide lists exactly what arrives and on which round.</p>" : ""}
<p>One thing worth knowing about: the <strong>Broker</strong>. Pay a small fee for a demand rumor and a specific trade order is <em>guaranteed</em> to appear when Phase 2 opens. Useful when you have stocked a particular good and want to make sure a buyer shows up.</p>
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  💡 For the first two or three rounds, stick to raw materials. They sell the same round you buy them. No waiting and no risk.
</div>`,
    },
    ...(solo
      ? []
      : [
          {
            title: "🤝 Bartering",
            content: `<p>Right after buying, there's a short window where captains can trade directly with each other instead of through the market. Post an offer, like Hemp you don't need for Silk you do, and any other captain in the harbor can take it with one click.</p>
<p>It is the easiest way to recover from a bad draw. All Tea and no Silk, with a Sachet order already on the board? Someone else in the harbor has probably drawn the opposite problem.</p>
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  A few ground rules: you can't offer an item for itself, both amounts have to be whole numbers of at least one, and you can never offer more than you currently have. The moment you post an offer, that amount is set aside until someone takes it or you cancel it.
</div>
<p style="font-size:13px;color:#333;margin-top:8px">Nobody has to barter. If nothing on the board interests you, or nobody is offering anything, just move on to the next phase.</p>`,
          },
        ]),
    {
      title: "📋 Phase 2: Filling orders",
      content: `<p>Trade orders appear and you match your cargo to them. Each one shows the goods needed, the reward, and the shipping fee. Your take is whatever is left after fees and tax.</p>
<p>You can fill as many orders as your cargo allows in a single phase.</p>
<div style="background:#E3F2FD;border:1px solid #2196F3;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  📌 <strong>Finished goods</strong> (Linen Clothes, Cotton Clothes, Brocade, Sachet) pay two to three times more than raw materials. The catch is they need artisans, and artisans take a full round to deliver. That is covered next.
</div>
${mandates.length ? `<p style="font-size:13px;margin-top:10px">📜 On voyage${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions a <strong>mandate</strong>: one large order at a fixed reward, and the only order exempt from VAT. It often asks for more than a single hold carries, so plan to barter or borrow to fill it.</p>` : ""}
${horizon ? `<p style="font-size:13px;margin-top:10px">⚖️ On a leg whose Assessment is a <strong>Levy</strong>, the Emperor's order appears on your trade board. Completing it is what clears the Levy, and it is the only order exempt from VAT.</p>` : ""}`,
    },
    {
      title: "⚠️ The artisan trap",
      content: `<p>Artisans turn raw materials into high value finished goods and collect wages at each Phase 3. That part is simple. What catches most new captains is this:</p>
<div style="background:#C62828;color:#fff;border-radius:6px;padding:12px;margin:12px 0;text-align:center;font-size:14px;font-weight:bold;line-height:1.7">
  Assign a task this round.<br>The goods are ready next round, not this one.
</div>
<p style="font-size:13px;color:#333;line-height:1.6">Weavers (8g), Master Weavers (12g), and Sachet Makers (20g) all charge wages <strong>every round</strong>, even when idle. Only hire once you have enough Gold to cover at least two rounds of wages alongside your other bills.</p>`,
    },
    {
      title: "🏴‍☠️ Pirates at Phase 3",
      content: `<p>Before the bills below come due each round, there's ${raidCopy(cfg)} that pirates find your ship and take every coin you're carrying.</p>
<p>You get one choice before that roll happens: hire an escort for ${escortPct(cfg)} of your current Gold and sail through guaranteed safe, or set sail anyway and keep the Gold if the pirates don't show.</p>
${cfg.brokerCorruption ? `<p>In these waters a broker can be corrupt. The rumor you buy is still true and still arrives, always, but a corrupt one also leaks your position to the pirates. The log says so plainly when it happens, and the odds you see already include it.</p>` : ""}
${horizon ? "<p>One Edict, the Admiralty Envoy, closes the harbor to escorts for its round. While it is in force the escort button is disabled, and that round is sailed on luck alone.</p>" : ""}
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  💡 The escort costs a share of whatever you're carrying that round, so it's cheapest exactly when you have the least to protect. Often worth it once your funds are already thin.
</div>`,
    },
    {
      title: "💸 Phase 3: Settlement",
      content: `<p>Once the pirates are dealt with, two bills come due:</p>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0">
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;text-align:center">
    <div style="font-size:22px;margin-bottom:4px">🔧</div>
    <strong>Ship Maintenance</strong><br>
    <span style="font-size:12px;color:#444">${cfg.maintenance} Gold, every round, fixed</span>
  </div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;text-align:center">
    <div style="font-size:22px;margin-bottom:4px">👥</div>
    <strong>Artisan Wages</strong><br>
    <span style="font-size:12px;color:#444">${wageRange(cfg)} Gold per person per round</span>
  </div>
</div>
<p style="font-size:13px;color:#333">The <strong>Round End Obligations</strong> panel in the sidebar shows exactly what is owed. Check it before spending anything.</p>
${solo ? `<p style="font-size:13px;color:#333">There is no harbor to borrow from on a solo voyage. If the bills exceed your Gold, the voyage ends here, so keep a cushion bigger than the bills.</p>` : `<p style="font-size:13px;color:#333">Coming up short isn't the end on its own. Right there on the settlement screen, you can ask another captain in the harbor for a loan, and they can send it to you on the spot if they've got the Gold to spare. Just repay it before the voyage's last round ends, or it comes out of your funds automatically and goes straight to them.</p>`}
${horizon ? `<p style="font-size:13px;color:#333">If this round closes a leg, the <strong>Imperial Assessment</strong> is checked right after these bills. The settlement screen names the demand and any Edict before you commit, so read it while you can still change course.</p>` : ""}`,
    },
    ...(horizon
      ? [
          {
            title: "⚓ Captain Origins",
            content: `<p>Before the voyage begins, choose a <strong>Captain Origin</strong>: a starting loadout plus one lasting rule that holds for the whole voyage.</p>
<p>In a harbor, every captain picks their own origin on the Welcome screen, and the picker previews the Gold you will actually open with. On a solo voyage, pick it in the Sail Alone dialog.</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  ${originList}
</ul>
<p>Some origins unlock as your Renown grows. A locked card stays visible and names the Renown level it opens at, so a captain always knows what is ahead.</p>`,
          },
          {
            title: "🧭 The Sea Chart",
            content: `<p>Every Horizon round opens on the <strong>Sea Chart</strong>. It lays the leg out as columns, one column per round. Each port card names the ports it leads to next round, so the whole leg is visible from the first choice, ending on the leg's Assessment port in the last column.</p>
<div style="background:#E0F2F1;border-radius:8px;padding:10px;margin:12px 0;font-size:13px;line-height:1.7">
  <strong>🧭 Charting, round by round</strong><br>
  Pick one port of call, then Set Sail. The port holds that round's market, and if it carries a trait, the trait applies until the round closes. The Boon draft follows the chart. A card marked with a Tiding holds a short story at that stop, answered after the port is chosen and before the helm is free.
</div>
<p>Some ports carry a <strong>trait</strong>. Traits are rolled per port per leg, so read the card before committing:</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>🎪 <strong>Market Day</strong>: two extra cargo lots in the market.</li>
  <li>🛠️ <strong>Shipyard</strong>: upgrades cost a quarter less, and the module draft offers four choices.</li>
  <li>🏯 <strong>Guild Hall</strong>: artisans hired there arrive already skilled.</li>
  <li>🧾 <strong>Customs House</strong>: rumors are free, and income tax is five points higher at settlement.</li>
  <li>🏴‍☠️ <strong>Pirate Waters</strong>: orders pay twenty percent more, and the pirate raid roll is ten points higher before other raid reductions.</li>
  <li>⛩️ <strong>Temple</strong>: pay to lift one Burden, or buy one Jade Curio from a choice of two. Both prices rise each leg.</li>
</ul>
<p style="font-size:13px;color:#333">The waters ahead line under the cards previews the coming rounds, so a trait worth a detour is worth planning for now.</p>`,
          },
          {
            title: "⚖️ Imperial Assessments",
            content: `<p>Each leg ends with an <strong>Imperial Assessment</strong>, checked right after wages and maintenance in Phase 3. The assessor asks one of three things:</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li><strong>Tribute</strong>: pay a fixed amount of Gold.</li>
  <li><strong>Levy</strong>: deliver goods to a named port as a trade order on your board. Clearing that order is what clears the Levy.</li>
  <li><strong>Feat</strong>: complete a number of trade orders in the round, or end the round holding a set amount of Gold.</li>
</ul>
<p>Every Assessment also carries an <strong>Edict</strong> for the whole round, announced in advance. Edicts cover doubled freight, doubled VAT, two fewer cargo lots, no escorts, lower paying Silk orders, or a round with no boon at all.</p>
<p>${legs.impoundOnFail ? "On these waters a failed Assessment <strong>impounds your ship</strong> and ends the voyage immediately, with no crown. Plan the leg around the demand, not just the round." : `On these waters a failed Assessment does not end the voyage. You sail on <strong>Under Watch</strong> instead: ${watch?.desc ?? ""}`}</p>
<p>Check the status panel or the settlement screen any time. Both read the same demand the assessor will check, every adjustment included.</p>`,
          },
          {
            title: "🏺 Jade Curios and Burdens",
            content: `<p>Pass an Assessment on any leg but the last and the assessor offers three <strong>Jade Curios</strong>, or two under Seal VII. Take one and it stays aboard for the rest of the voyage. They are small permanent improvements: cheaper Silk, a free first rumor, halved escort fees, lower maintenance, a one time rescue from bankruptcy, a lighter next Assessment, and more.</p>
<p>The offer is personal, so each captain picks their own, and every curio in the offer leaves the deck after the choice, so a voyage never repeats an offer.</p>
<p><strong>Burdens</strong> are the other side of the ledger. Under Watch is one: ${watch?.desc ?? ""} It lifts when that Assessment ends.</p>
<p>Your Ship tab lists the curios aboard, and marks any that have already been spent.</p>`,
          },
          {
            title: "🧵 Trade Lines",
            content: `<p>Every boon, module, and curio belongs to one of seven <strong>Trade Lines</strong>: Loom, Kiln, Freight, Broker, Southern Seas, Crew, or Ledger.</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>Every equipped module and every curio you carry counts for the rest of the voyage.</li>
  <li>The boon you draft counts for its round only.</li>
  <li>Two pieces of a line light its first bonus; a third lights its capstone, unless an origin lowers them.</li>
  <li>Horizon drafts lean toward lines you are one piece short of.</li>
</ul>
<p>The Ship tab lists every line and its piece count. A lit bonus is applied to the same prices, wages, and payouts the screens quote, so the card and the charge always agree.</p>`,
          },
          {
            title: "📜 Tidings at Sea",
            content: `<p>Some chart cards carry a <strong>Tiding</strong>: a short story waiting at that stop. The card is marked before you commit, and the story opens after the port of call is chosen.</p>
<p>Every Tiding offers one real choice, and each answer lists its stakes in plain words. Where an answer can go more than one way, the odds word comes from the same weights the roll uses, so a likely outcome is genuinely better than even and a rare one is a long shot.</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>An outcome can pay Gold or cargo, or cost you either.</li>
  <li>It can hire a skilled artisan, or grant a Jade Curio.</li>
  <li>It can lay a Burden, such as Owed a Favor or Ill Repute, or lift the first Burden you carry.</li>
</ul>
<p>The outcome is rolled once and recorded. The resolved card stays on the chart screen for the round, and a reload shows the same result rather than rolling again. Set Sail stays closed until the Tiding is answered.</p>`,
          },
          {
            title: "🪙 Seals, the Almanac, and the Daily Voyage",
            content: `<p><strong>Jade Seals</strong> are a harder ladder above each tier. Seal I is open from the start, and completing a Horizon Voyage at a seal opens the next one on that same tier. Every lower seal stays in force, and each seal adds ten percent to the Renown the voyage pays. Choose a seal in Chart a Harbor or the Sail Alone dialog; a seal above your record is locked and names the one to clear first.</p>
<p><strong>The Almanac</strong> is your account wide book. Renown opens its pages, and each curio, boon, module, port, Tiding, and origin fills in once it is offered, then gains a Used mark once it is chosen. The Voyages tab keeps your last fifty voyages. Open it from the Captain's Legacy card in the Lobby.</p>
<p><strong>The Daily Voyage</strong> is one seeded voyage a day, the same for every captain: the same waters, origin, chart, markets, and Assessments. It is solo, carries no seal, and is one attempt. You can resume it, but you can never restart it. Its board ranks the captains you have sailed with by legs cleared, then Reputation, then Gold.</p>`,
          },
        ]
      : []),
    {
      title: "🚢 You are ready",
      content: `<p>Keep these points in mind as you play:</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>Start with raw material orders. Fast money, no complications.</li>
  <li>Always keep at least <strong>30 Gold above</strong> what Phase 3 will cost you.</li>
  <li>Hire artisans only when you can cover <strong>two full rounds of wages</strong>.</li>
  <li>Phase 4 ship upgrades compound quickly. Do not skip them.</li>
  ${solo ? "<li>No loans and no bartering on a solo voyage. Hold a bigger cash cushion than you would in a harbor, and keep a way to raise Gold quickly before each settlement.</li>" : "<li>Caught short by pirates or a bad round? Ask the harbor for a loan before you assume the voyage is over.</li>"}
  ${horizon ? "<li>The next Imperial Assessment and its Edict are always on the status panel. Read them before you buy for the round.</li>" : ""}
  ${horizon ? "<li>A card that completes a Trade Line is often worth more than a stronger standalone card. Check the Ship tab before drafting.</li>" : ""}
  ${horizon ? "<li>Your origin's rule lasts the whole voyage. Play to it: build the line it favors, and read every Tiding if you are the Pilgrim.</li>" : ""}
  ${horizon ? "<li>A Jade Seal stacks every lower seal, so read the whole detail card before choosing one. The Almanac remembers every page you meet, and the Daily Voyage is one attempt a day, resumable but never restartable.</li>" : ""}
  <li>Every voyage's final Reputation becomes Renown on your account, forever, win or lose. Check your Captain's Legacy any time from the Lobby.</li>
  <li><kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">Ctrl+S</kbd> saves your voyage &nbsp;·&nbsp; <kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">F1</kbd> opens the full guide.</li>
</ul>
<div style="background:#E8F5E9;border:2px solid #4CAF50;border-radius:8px;padding:12px;text-align:center;margin-top:14px">
  <strong style="font-size:15px">Good winds and good margins, Captain. ⚓</strong>
</div>`,
    },
  ];
}

export function guideText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const watch = burdenById("under_watch");
  const owed = burdenById("owed_favor");
  const ill = burdenById("ill_repute");
  return `⚓ ${APP_NAME}: Rules

🌊 These Waters: ${cfg.icon} ${cfg.name}
${cfg.summary}
${
  horizon
    ? `
🏛️ Horizon Voyage:
• The ${cfg.rounds} rounds are cut into ${legs.legs.length} legs: ${legs.legs.map((n, i) => `leg ${i + 1} runs ${n} rounds`).join(", ")}
• Every round opens on the Sea Chart: choose a port of call before the boon draft
• The port of call holds that round's market, and some ports carry a trait: Market Day, Shipyard, Guild Hall, Customs House, Pirate Waters or Temple
• Each card on the chart names the ports it leads to next round, and the leg's last column is the Assessment port alone
• Some cards carry a Tiding: a short story at that stop, answered after choosing the port and before Set Sail
• An Imperial Assessment falls on ${assessmentRounds.length === 1 ? "round" : "rounds"} ${assessmentRounds.join(", ")}
• The Tributes asked are ${legs.tribute.map((g, i) => `Leg ${i + 1}: ${g} Gold`).join(", ")}
• Each Assessment is a Tribute, a Levy, or a Feat, always with an Edict for the whole round
• ${legs.impoundOnFail ? "A failed Assessment impounds your ship and ends the voyage" : "A failed Assessment leaves you Under Watch instead of ending the voyage"}
• Pass an earlier Assessment and choose one of three Jade Curios, or two under Seal VII; the final pass pays a Reputation commendation instead
• Boons, modules, and curios belong to seven Trade Lines; two pieces light a line and a third lights its capstone, unless an origin lowers them
• Jade Seals sit above the waters: each seal stacks every lower one and adds ten percent to the Renown payout, and a completed run opens the next seal on that tier
• Renown adds no starting Gold here: it opens Almanac pages and more Captain Origins
• The Almanac in the Lobby records every curio, boon, module, port, Tiding, and origin you meet, plus your last fifty voyages
• The Daily Voyage is one seeded run a day, the same for every captain, resumable but never restartable
• A Horizon harbor may share its Sea Chart, so every captain charts the same ports and Tidings while markets and orders stay personal
• A Horizon Voyage schedules no Imperial Mandates; its Assessments take those rounds

⚓ Captain Origins:
• Chosen before Set Sail: a starting loadout plus one lasting rule for the whole voyage
• In a harbor every captain picks their own on the Welcome screen; on a solo voyage, pick it in the Sail Alone dialog
• ${ORIGINS.map(
        (o) =>
          `${o.name}: ${o.rule}${
            o.unlockLevel > 1 ? ` (Renown ${o.unlockLevel})` : ""
          }`,
      ).join("\n• ")}
`
    : ""
}
🚢 Objective:
Sail ${cfg.rounds} rounds, accumulate wealth and reputation!
${horizon ? "Clear every Imperial Assessment your legs end on, and finish the voyage.\n" : ""}${solo ? "You sail alone: no bartering, no loans, and no crown at the end, only your own record.\n" : ""}
📦 Goods System:
Raw Materials: Hemp (3 to 6💰), Silk (6 to 10💰), Tea (10 to 14💰)
Finished Goods: Linen Clothes (30 to 42💰), Cotton Clothes (50 to 65💰),
Brocade (70 to 90💰), Sachet (95 to 120💰)

👥 Artisan System:
• Weaver (8 Gold/Round): Makes Linen or Cotton Clothes
• Master Weaver (12 Gold/Round): Makes Linen, Cotton or Brocade
• Sachet Maker (20 Gold/Round): Makes Sachets
${horizon ? horizonCharterCopy(cfg) : charterCopy(cfg)}
🧾 Tax System:
• VAT: 5% on finished product profit margin
• Income Tax: 10% on each round's net profit, charged as the round closes

🔮 Broker's Whisper:
• Phase 1: Click "Broker's Rumor Board" to open the window
• Spend 5 Gold to buy a "rumor" about Phase 2 demand
• Revealed intel guarantees matching orders will appear
• A rumor is always true and always delivered, on every tier${cfg.brokerCorruption ? `\n• Here a broker may still be corrupt: you get the true rumor, but your position leaks and this round's raid risk rises, and the log tells you when` : ""}
${
  solo
    ? ""
    : `
🤝 Bartering:
• Right after Phase 1, before Phase 2 opens: trade directly with the other captains in your harbor
• Post what you have and what you want for it; anyone can accept it with one click
• An offer can't be an item for itself, and both amounts must be whole numbers of at least 1
• You can never offer more than you currently own, it's set aside the moment you post, and returned to you if you cancel or nobody takes it
• Want to make sure a specific captain gets your offer, not whoever clicks fastest? Pick their name under "With" when you post: only the two of you will ever see it
`
}
🔧 Ship Modules:
• Phase 4: Upgrade your ship to unlock Module Slots
• Draft powerful modules to create unique synergies
• Swap modules to adapt to your current run!

🏴‍☠️ Pirates and Escorts:
• Phase 3, before the bills below: ${raidCopy(cfg)} of losing every Gold coin you're carrying
• Hire an escort for ${escortPct(cfg)} of your current Gold to guarantee safe passage instead
• The choice has to be made before that round's pirates are rolled for
${horizon ? "• The Admiralty Envoy Edict closes the harbor to escorts for its round\n" : ""}${mandates.length ? `\n📜 Imperial Mandates:\n• On voyage${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions one large order at a fixed reward\n• A mandate is the only order exempt from VAT\n• Every captain in the harbor is dealt the same mandate, so it is a race\n` : ""}${
    solo
      ? ""
      : `📣 Word on the Docks:
• Whichever captain is first in the harbor to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders total this voyage wins ${WORD_ON_THE_DOCKS_REWARD} Gold on the spot
• It's a race against the rest of the harbor, not a scheduled event: it can land on any round, for any captain
• Announced to the whole harbor the moment it's won, same as any other harbor wide milestone

🌊 Tidewatch Alerts:
• Once everyone in the harbor's own Reputation adds up past ${TIDEWATCH_SURGE_THRESHOLD}, the harbor takes notice of a bustling crew
• From the next Port Purchase onward, every captain's board gets one extra cargo lot, for the rest of the voyage
• This never changes your voyage length or which tier's goods you see, only how busy the market gets
`
  }${
    solo
      ? ""
      : `
⚓ Convoy Ventures:
• Found on the Dues tab of your captain's rail: any captain can post a venture, a Gold target and a deadline round
• Anyone in the harbor, including the poster, can chip in Gold toward that target at any time before the deadline
• Reach the target in time and it fills: every contributor is paid back ${Math.round((CONVOY_VENTURE_PAYOUT_MULTIPLIER - 1) * 100)}% more Gold than they put in, split in exact proportion to their share
• Miss the deadline and it fails: every contributor only gets back ${Math.round(CONVOY_VENTURE_FAILURE_REFUND_RATE * 100)}% of their own stake, the rest is lost
• Contributing is a real wager on the rest of the harbor coming through, not a free favor
• Your whole harbor only ever gets one filled venture per voyage: the moment any venture fills, every other open venture is cancelled and fully refunded, and posting a new one is disabled until the next voyage
• A deadline can never land on your voyage's final round: it always leaves at least one full round afterward to actually spend whatever you're paid
• No single captain can ever fund more than ${Math.round(CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE * 100)}% of a venture's target alone: it always needs at least one other captain to fund the rest before it can fill

🆘 Financial Aid:
• Can't cover this round's wages or maintenance? Ask the harbor for a loan, right on the settlement screen
• Any captain with enough Gold can lend it to you on the spot; it's in your hands immediately
• Repay it any time before the voyage's last round ends, or it's taken from your funds automatically and handed to your lender
• Still short when the voyage finishes? That unpaid loan is what bankrupts you, not the round it was borrowed in
• Lending Gold raises your own reputation, scaled to how much you lent

🛡️ Backing:
• Every outstanding loan in your harbor is visible on the settlement screen, to everyone, not just the lender and borrower
• A third captain can back one: pledge some of their own Gold as a safety net for the lender, escrowed the instant they pledge it
• Only spent if the loan actually defaults, and only up to whatever was pledged; the lender still eats any shortfall past that
• Never called on when the loan is repaid in full? The whole pledge comes back, plus a small Reputation bonus for the risk paying off
• One backer per loan; you can't back a loan you're the lender or borrower on yourself
`
  }${
    horizon
      ? `
🧭 Port Traits:
• Market Day: two extra cargo lots at this port's market
• Shipyard: ship upgrades cost a quarter less, and the module draft offers four choices
• Guild Hall: artisans hired while this is your port of call arrive skilled
• Customs House: Broker rumors are free, and income tax is five points higher
• Pirate Waters: orders pay twenty percent more, and the raid roll is ten points higher before other raid reductions
• Temple: pay to lift one Burden, or buy one Jade Curio from a choice of two, at prices that rise each leg

⚖️ Imperial Assessments:
• Each leg ends with one, checked after wages and maintenance in Phase 3
• Tribute: pay a set amount of Gold
• Levy: deliver goods to a named port as a trade order on your board; clearing that order clears the Levy
• Feat: complete a set number of trade orders in the round, or end the round holding a set amount of Gold
• Every Assessment brings an Edict for the whole round: doubled freight, doubled VAT, two fewer cargo lots, no escorts, thinner Silk orders, or a round with no boon
• ${legs.impoundOnFail ? "On these waters a failed Assessment impounds your ship and ends the voyage on the spot" : `On these waters a failed Assessment leaves you Under Watch instead of ending the voyage: ${watch?.desc ?? ""}`}
• The status panel and the settlement screen show the demand and its Edict with Under Watch and the Imperial Writ already counted in

🏺 Jade Curios:
• Pass an Assessment before the last one and choose one of the offered curios, three or two under Seal VII; it stays aboard for the voyage
• The offer is personal, and every offered curio leaves the deck after the choice, so no voyage repeats an offer
• Your Ship tab lists the curios aboard and marks any that have been spent

🧵 Trade Lines:
• Seven lines: Loom, Kiln, Freight, Broker, Southern Seas, Crew, and Ledger
• Every equipped module and held curio counts all voyage; the round's boon counts until the round ends
• Two pieces light the line's first bonus, and a third lights its capstone, unless an origin lowers them
• The Ship tab lists every line, its piece count, and the bonus each lit threshold is applying
• Horizon boon and module drafts lean toward lines you are one piece short of

👁️ Burdens:
• ${watch?.desc ?? ""}
• ${owed?.desc ?? ""} Owed a Favor comes from accepting a censor's help at sea.
• ${ill?.desc ?? ""} Ill Repute comes from a story gone badly at sea.

📜 Tidings:
• Some chart cards carry a Tiding marker; choosing that port opens a short story with one real choice
• Every choice lists its stakes in plain words, with an odds word taken from the actual weights the roll uses
• Set Sail stays closed until the Tiding is answered, and the resolved card stays on the chart for the rest of the round
• An outcome can pay Gold or cargo, cost you either, hire a skilled artisan, grant a Jade Curio, lay a Burden, or lift one
`
      : ""
  }
Captain's Legacy:
• Every voyage's final Reputation becomes Renown XP on your account the moment the voyage ends, win or lose
• Renown is permanent: it survives a restart and carries into every future voyage, in any harbor, unlike Gold, cargo, and ship level
• ${horizon ? "In a Horizon Voyage, Renown adds no starting Gold: it opens Almanac pages and more Captain Origins. Jade Seals open by clearing each seal in turn" : "Each Renown level above the first grants a small Gold bonus at the start of your next fresh voyage, up to +60"}
• ${solo ? "A solo voyage crowns no one, but your Reputation and Renown are recorded all the same" : "Whoever ends a voyage with the highest Reputation among everyone who reached the endgame screen is crowned Sea Master"}
• Check your current Renown level, title, and Sea Master crowns any time from the Lobby

🌊 Round Phases:
${horizon ? "0. Sea Chart: choose this round's port of call; its trait applies all round, and any Tiding is answered before Set Sail\n" : ""}1. Port Purchase: buy resources at ports (plus Broker rumors)
${solo ? "" : "   ↳ Bartering window opens right after, before Trade Transaction\n"}2. Trade Transaction: complete orders
3. Settlement: pirates may strike first, then wages and maintenance come due${solo ? "" : " (ask for a loan if you're short)"}${horizon ? "\n   ↳ On the last round of a leg, the Imperial Assessment is checked right after" : ""}
4. Upgrade: improve ships and install modules

⌨️ Shortcuts:
• Ctrl+S: Save Game
• Ctrl+N: Next Phase
• Ctrl+R: Restart (host only)
• F1: Instructions

⚓ Bon Voyage and Good Luck!`;
}

export function tipsText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  return `⚓ Avoiding Bankruptcy Strategies:

💰 Financial Management:
1. Always maintain reserve funds for expenses
2. Maintenance + Wages are fixed round costs
3. Calculate total expenditure before buying

👥 Artisan Management:
1. Weaver Wage: ${WAGES.weaver} Gold / Round
2. Master Weaver Wage: ${WAGES.master} Gold / Round
3. Sachet Maker Wage: ${WAGES.sachet_maker} Gold / Round
4. Hire only as needed

🔮 Broker's Whisper Strategy:
1. Buy rumors early if you have spare Gold
2. Hoard revealed items to guarantee Phase 2 profits
3. Balance intel purchases with other investments

🛒 Buying Strategy:
1. Reserve funds for maintenance + wages first
2. Select goods with high value for money
3. Prioritize port specialties + revealed intel
${
  horizon
    ? `
🧭 Sea Chart Strategy:
1. Read the whole leg first: every card names its next ports, so a round's market can be planned two rounds ahead
2. Market Day is best on a round where you have Gold to spend, Shipyard on a round where an upgrade is due
3. Guild Hall turns a hire skilled at the normal hire fee, so bring a new artisan aboard on that round
4. The Customs House charges more at settlement, so buy its free rumors early and keep the extra tax in reserve
5. The Temple is the only sure way to lift a Burden before a hard Assessment; its prices climb each leg, so use it early if you need it
6. Pirate Waters cuts both ways: never sail it holding Gold a raid would wipe out if the orders go unfilled
7. A Tiding's odds words are the roll's real weights. When a choice could lay Owed a Favor before an Assessment, weigh its stake against the demand already due
8. A Tiding that lifts a Burden is worth the stop when the Temple is far or its rite is beyond your purse. Ill Repute quietly cuts every order until one or the other lifts it
9. A Jade Seal lasts the whole voyage and every lower seal stays in force, so weigh the full stack against the Renown bonus before you choose one
10. The Daily Voyage is one attempt. Read its first Assessment and Edict on the Lobby card before you spend a coin
11. The Almanac rewards variety: content only marks its page the first time it is offered, so a run that drafts and charts widely fills the book faster

⚖️ Assessment Strategy:
1. The next Assessment and its Edict are on the status panel. Read them before you buy for the round
2. Keep the Tribute in reserve from the start of a leg's last round, rather than spending it on one last cargo
3. A Feat of orders asks for fills in the round itself, so line up enough cargo before it opens. A Feat of holding Gold asks you to keep the sum, not pay it
4. A Levy is a real order on your board: treat it as the round's first fill, and remember it is exempt from VAT
5. When an Edict doubles freight or VAT, lean on fewer, larger orders instead of many small ones
6. Under Watch is survivable, but the next demand comes heavier. Clear it with a margin, not with your last coin
`
    : ""
}${
    solo
      ? `
🧭 Solo Voyage Strategy:
1. There is no harbor to borrow from, so keep at least 30 Gold above what the coming bills will cost
2. There is no bartering either: buy the goods your own board asks for, rather than hoping to swap later
3. Renown and Reputation are recorded even though a solo voyage crowns no one
`
      : ""
  }
${
  solo
    ? ""
    : `🔄 Bartering Strategy:
1. Trade away surplus raw materials for the one you're actually short on
2. A modest Gold offer can secure a needed item faster than waiting on next round's market
3. Cancel an offer that's sitting unclaimed if you'd rather keep the material yourself

`
}🤝 Trading Strategy:
1. Prioritize highest profit orders
2. Consider freight impact on margins
3. Finished orders yield high profit but incur VAT

⚠️ Risk Control:
1. Calculate fixed round costs: Maintenance + Wages
2. Keep funds consistently above fixed costs
3. Avoid overexpansion cash flow issues

🏴‍☠️ Pirates and Escorts:
1. The escort fee scales with your own Gold, so it's relatively cheap exactly when you're poor and the stakes are also low
2. Hire one when you're carrying enough Gold that losing it would actually hurt
3. Sailing without one is a fair bet when you have little to lose anyway
${
  solo
    ? ""
    : `
🆘 Borrowing and Lending:
1. Repay a loan as soon as you can afford it, instead of waiting for it to be deducted automatically at Round ${cfg.rounds}
2. Lending Gold raises your own reputation, so helping a captain who can clearly repay you is rarely a bad trade
3. Watch how much you've lent out across the voyage; it's still your Gold until it's actually repaid

🛡️ Backing Strategy:
1. Back a loan you'd have happily lent Gold on yourself; you're taking on the same risk without earning the lender's own full reputation rate
2. Only pledge what you can afford to lose outright, the same rule as lending directly
3. A loan to a captain who's clearly about to turn a profit is a safer backing bet than one taken late in the voyage with little runway left to repay it
`
}
💾 Save game progress frequently with Ctrl+S!`;
}
