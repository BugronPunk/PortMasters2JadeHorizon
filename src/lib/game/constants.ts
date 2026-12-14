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
  tierOpensOn,
  unlockedTierFor,
  type Difficulty,
  type DifficultyConfig,
  type VoyageMode,
} from "./difficulty";

// Single source of truth for the project's display name in each language.
// Every screen, log line, and metadata tag that shows the game's name
// should pull from these constants rather than hardcoding the string, so
// a future rebrand only has to happen in one place. The UI string
// dictionary mirrors these names as app_name, in both languages.
export const APP_NAME = "PortMasters 2";
export const APP_NAME_ZH = "海上丝路 2";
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

export const PORTS_TIER0 = [
  "Quanzhou Port",
  "Guangzhou Port",
  "Ningbo Port",
  "Yangzhou Port",
  "Hangzhou Port",
  "Xiamen Port",
  "Wenzhou Port",
] as const;
export const PORTS_TIER1 = ["Fuzhou Port", "Goryeo Port"] as const;
export const PORTS_TIER2 = [
  "Srivijaya Port",
  "Dashi Port",
  "Calicut Port",
] as const;

// [BILINGUAL] Lookup maps for item and port display names. Used by
// localeName() so components can resolve a name without touching the
// data type of every inventory key.
export const ITEM_NAMES_ZH: Record<string, string> = {
  Hemp: "麻布",
  Silk: "丝绸",
  Tea: "茶叶",
  "Porcelain Clay": "瓷土",
  "Copper Ore": "铜矿",
  Spices: "香料",
  Pearls: "珍珠",
  "Linen Clothes": "麻衣",
  "Cotton Clothes": "布衣",
  Brocade: "绫罗绸缎",
  Sachet: "香囊",
  "Bronze Mirror": "紫铜镜",
  "Celadon Ware": "青瓷器",
  "Foreign Balm": "蕃香脂",
  "Pearl String": "珠链",
  Gold: "金币",
};

export const PORT_NAMES_ZH: Record<string, string> = {
  "Quanzhou Port": "泉州港",
  "Guangzhou Port": "广州港",
  "Ningbo Port": "宁波港",
  "Yangzhou Port": "扬州港",
  "Hangzhou Port": "杭州港",
  "Fuzhou Port": "福州港",
  "Goryeo Port": "高丽港",
  "Srivijaya Port": "三佛齐港",
  "Dashi Port": "大食港",
  "Xiamen Port": "厦门港",
  "Wenzhou Port": "温州港",
  "Calicut Port": "古里港",
};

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
  Hemp: {
    ports: ["Quanzhou Port", "Ningbo Port", "Xiamen Port"],
    basePrice: [3, 6],
  },
  Silk: {
    ports: ["Hangzhou Port", "Yangzhou Port", "Xiamen Port"],
    basePrice: [6, 10],
  },
  Tea: {
    ports: ["Guangzhou Port", "Quanzhou Port", "Wenzhou Port"],
    basePrice: [10, 14],
  },
  "Porcelain Clay": {
    ports: ["Quanzhou Port", "Fuzhou Port", "Wenzhou Port"],
    basePrice: [8, 12],
  },
  "Copper Ore": {
    ports: ["Guangzhou Port", "Goryeo Port"],
    basePrice: [10, 15],
  },
  Spices: {
    ports: ["Srivijaya Port", "Dashi Port", "Calicut Port"],
    basePrice: [14, 20],
  },
  Pearls: {
    ports: ["Guangzhou Port", "Srivijaya Port", "Calicut Port"],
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
  labelZh?: string; // [BILINGUAL]
  plural: string;
  pluralZh?: string; // [BILINGUAL]
  icon: string;
  wage: number;
  tier: number;
};

export const WORKER_TYPES: WorkerType[] = [
  {
    id: "weaver",
    label: "Weaver",
    labelZh: "织女",
    plural: "Weavers",
    pluralZh: "织女",
    icon: "👩‍🔧",
    wage: 8,
    tier: 0,
  },
  {
    id: "master",
    label: "Master Weaver",
    labelZh: "纺织大师",
    plural: "Master Weavers",
    pluralZh: "纺织大师",
    icon: "👩‍🎨",
    wage: 12,
    tier: 0,
  },
  {
    id: "sachet_maker",
    label: "Sachet Maker",
    labelZh: "香囊师",
    plural: "Sachet Makers",
    pluralZh: "香囊师",
    icon: "🌸",
    wage: 20,
    tier: 0,
  },
  {
    id: "coppersmith",
    label: "Coppersmith",
    labelZh: "铜匠",
    plural: "Coppersmiths",
    pluralZh: "铜匠",
    icon: "🪞",
    wage: 12,
    tier: 1,
  },
  {
    id: "potter",
    label: "Potter",
    labelZh: "陶匠",
    plural: "Potters",
    pluralZh: "陶匠",
    icon: "🫖",
    wage: 14,
    tier: 1,
  },
  {
    id: "perfumer",
    label: "Perfumer",
    labelZh: "香料师",
    plural: "Perfumers",
    pluralZh: "香料师",
    icon: "🧴",
    wage: 18,
    tier: 2,
  },
  {
    id: "jeweler",
    label: "Jeweler",
    labelZh: "珠宝匠",
    plural: "Jewelers",
    pluralZh: "珠宝匠",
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
  nameZh?: string; // [BILINGUAL]
  icon: string;
  light: string;
  lightZh?: string; // [BILINGUAL]
  capstone: string;
  capstoneZh?: string; // [BILINGUAL]
  tone: string;
};

export const TRADE_LINES: TradeLine[] = [
  {
    id: "loom",
    name: "Loom",
    nameZh: "织造",
    icon: "🧵",
    light: "Hemp and Silk cost 1 Gold less per unit.",
    lightZh: "麻布与丝绸每件便宜1金币。",
    capstone: "Brocade and Sachet orders pay 15% more.",
    capstoneZh: "绫罗绸缎与香囊订单报酬提高15%。",
    tone: "border-rose-500/30 text-rose-200",
  },
  {
    id: "kiln",
    name: "Kiln",
    nameZh: "窑火",
    icon: "🏮",
    light: "Porcelain Clay and Copper Ore cost 1 Gold less per unit.",
    lightZh: "瓷土与铜矿每件便宜1金币。",
    capstone: "Celadon Ware and Bronze Mirror orders pay 15% more.",
    capstoneZh: "青瓷器与紫铜镜订单报酬提高15%。",
    tone: "border-orange-500/30 text-orange-200",
  },
  {
    id: "freight",
    name: "Freight",
    nameZh: "航运",
    icon: "⚓",
    light:
      "Every order's freight is 2 Gold cheaper, never below its minimum, before module discounts.",
    lightZh: "每张订单运费便宜2金币，不低于下限，船只模块折扣另算。",
    capstone: "No order's freight exceeds 10 Gold before any Edict changes it.",
    capstoneZh: "在敕令改动之前，任何订单运费不超过10金币。",
    tone: "border-sky-500/30 text-sky-200",
  },
  {
    id: "broker",
    name: "Broker",
    nameZh: "牙行",
    icon: "🕵️",
    light: "Broker rumors cost 2 Gold less.",
    lightZh: "牙行密语便宜2金币。",
    capstone: "Orders backed by a revealed tip pay 15% more.",
    capstoneZh: "由密语保底的订单报酬提高15%。",
    tone: "border-violet-500/30 text-violet-200",
  },
  {
    id: "southern_seas",
    name: "Southern Seas",
    nameZh: "南洋",
    icon: "🧭",
    light: "Pirate raid risk is 10% lower.",
    lightZh: "海盗袭扰概率降低10%。",
    capstone: "Foreign Balm and Pearl String orders pay 15% more.",
    capstoneZh: "蕃香脂与珠链订单报酬提高15%。",
    tone: "border-cyan-500/30 text-cyan-200",
  },
  {
    id: "crew",
    name: "Crew",
    nameZh: "匠坊",
    icon: "🛠️",
    light: "Wages are 10% lower.",
    lightZh: "匠人工钱降低10%。",
    capstone: "Every working artisan makes one extra item each round.",
    capstoneZh: "每位在岗匠人每回合额外多产1件。",
    tone: "border-amber-500/30 text-amber-200",
  },
  {
    id: "ledger",
    name: "Ledger",
    nameZh: "账房",
    icon: "📜",
    light: "Income tax is 2 points lower.",
    lightZh: "所得税降低2个百分点。",
    capstone: "VAT is halved.",
    capstoneZh: "增值税减半。",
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
  nameZh?: string; // [BILINGUAL]
  icon: string;
  loadout: string;
  loadoutZh?: string; // [BILINGUAL]
  rule: string;
  ruleZh?: string; // [BILINGUAL]
  unlockLevel: number;
};

export const ORIGINS: Origin[] = [
  {
    id: "free_trader",
    name: "The Free Trader",
    nameZh: "自由商人",
    icon: "🧭",
    loadout: "The standard start",
    loadoutZh: "标准起始",
    rule: "The first boon reroll each leg is free, unless a Jade Seal sets a price.",
    ruleZh: "每段航段第一次重选福缘免费，除非玉印另有定价。",
    unlockLevel: 1,
  },
  {
    id: "silk_heiress",
    name: "The Silk Heiress",
    nameZh: "丝绸世家",
    icon: "🧵",
    loadout: "A skilled Master Weaver, 6 extra Silk, 30 Gold less",
    loadoutZh: "一位熟练纺织大师，6匹丝绸，少30金币",
    rule: "Loom line bonuses need one fewer piece.",
    ruleZh: "织造商路所需件数减一。",
    unlockLevel: 1,
  },
  {
    id: "shipwrights_daughter",
    name: "The Shipwright's Daughter",
    nameZh: "船匠之后",
    icon: "🛠️",
    loadout: "Ship level 1, 25 Gold less",
    loadoutZh: "船只1级，少25金币",
    rule: "Ship upgrades cost 10 Gold less before the Shipyard discount, and module drafts offer four choices.",
    ruleZh: "船坞升级便宜10金币（在船坞折扣之前计算），船只模块抽选给4个选项。",
    unlockLevel: 2,
  },
  {
    id: "smuggler",
    name: "The Smuggler",
    nameZh: "走私枭雄",
    icon: "🏴‍☠️",
    loadout: "Ship level 1 with Smuggler's Hold installed",
    loadoutZh: "船只1级且装有走私暗舱",
    rule: "Raid chance is 5 points higher before reductions, and rumors cost 1 Gold.",
    ruleZh: "海盗袭扰概率在各项减免之前高出5个百分点，密语只要1金币。",
    unlockLevel: 4,
  },
  {
    id: "imperial_clerk",
    name: "The Imperial Clerk",
    nameZh: "朝廷书吏",
    icon: "📜",
    loadout: "20 Gold less",
    loadoutZh: "少20金币",
    rule: "Assessments demand 15% less.",
    ruleZh: "朝廷考核要求降低15%。",
    unlockLevel: 6,
  },
  {
    id: "pilgrim",
    name: "The Pilgrim",
    nameZh: "朝圣香客",
    icon: "🏺",
    loadout: "A Jade Curio chosen from two, 30 Gold less",
    loadoutZh: "从两件玉制珍玩中选一件，少30金币",
    rule: "Tidings show exact odds, and Temples shed Burdens for free.",
    ruleZh: "见闻显示精确概率，庙宇卸下负担免费。",
    unlockLevel: 8,
  },
];

export function originById(id: OriginId): Origin {
  return ORIGINS.find((o) => o.id === id)!;
}

export function isOriginId(value: unknown): value is OriginId {
  return ORIGINS.some((o) => o.id === value);
}

// Anything unknown, missing, or written by a save that predates origins reads
// as the Free Trader, the one origin that changes nothing about the start.
export function normalizeOrigin(value: unknown): OriginId {
  return isOriginId(value) ? value : "free_trader";
}

export function originUnlocked(id: OriginId, renownLevel: number): boolean {
  return renownLevel >= originById(id).unlockLevel;
}

export type Boon = {
  id: string;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  desc: string;
  descZh?: string; // [BILINGUAL]
  line?: TradeLineId | null;
  modifiers: Record<string, number>;
};

export const BOONS_TIER0: Boon[] = [
  {
    id: "silk_wind",
    name: "Silk Winds",
    nameZh: "丝路顺风",
    icon: "🌬️",
    desc: "Freight on orders carrying Silk, Cotton Clothes, Brocade or Sachet is halved this round, down to the freight minimum.",
    descZh:
      "本回合载有丝绸、布衣、绫罗绸缎或香囊的订单运费减半，不低于运费下限。",
    line: "loom",
    modifiers: { transport_silk_discount: 0.5 },
  },
  {
    id: "favorable_tides",
    name: "Favorable Tides",
    nameZh: "顺风顺水",
    icon: "🌊",
    desc: "Freight is 4 Gold cheaper on each order this round, never below the freight minimum (5 Gold, or 3 with the Tide Table), before module discounts. An order already at the minimum pays the same.",
    descZh:
      "本回合每笔订单运费减4金币，不低于运费下限（5金币；持有潮汐宝图则为3金币），船只模块折扣另算。已在下限的订单运费不变。",
    line: "freight",
    modifiers: { transport_flat_discount: 4 },
  },
  {
    id: "merchant_charm",
    name: "Merchant's Charm",
    nameZh: "商贾魅力",
    icon: "✨",
    desc: "15% discount on all port purchases this round.",
    descZh: "本回合港口采购一律八五折。",
    line: "ledger",
    modifiers: { purchase_discount: 0.15 },
  },
  {
    id: "artisan_inspiration",
    name: "Artisan's Inspiration",
    nameZh: "匠人灵感",
    icon: "🔨",
    desc: "Every working artisan produces +1 extra item this round.",
    descZh: "本回合每位在岗匠人额外多产1件。",
    line: "crew",
    modifiers: { worker_bonus_production: 1 },
  },
  {
    id: "emergency_loan",
    name: "Emergency Loan",
    nameZh: "紧急钱庄",
    icon: "💰",
    desc: "Gain 40 Gold immediately. No strings attached.",
    descZh: "立即获得40金币，无需偿还。",
    line: "ledger",
    modifiers: { instant_gold: 40 },
  },
  {
    id: "tax_shelter",
    name: "Tax Shelter",
    nameZh: "免税恩令",
    icon: "📜",
    desc: "Income tax rate is 5% this round, before port and Trade Line modifiers.",
    descZh: "本回合所得税率降至5%，港口与商路加成另算。",
    line: "ledger",
    modifiers: { income_tax_override: 0.05 },
  },
  {
    id: "hemp_monopoly",
    name: "Hemp Monopoly",
    nameZh: "麻布专营",
    icon: "🧶",
    desc: "Hemp purchase prices reduced by 2 Gold per unit this round.",
    descZh: "本回合麻布采购单价降低2金币。",
    line: "loom",
    modifiers: { hemp_price_reduction: 2 },
  },
  {
    id: "master_apprentice",
    name: "Master's Apprentice",
    nameZh: "学徒传承",
    icon: "🎓",
    desc: "All artisan wages are halved this round.",
    descZh: "本回合所有匠人工钱减半。",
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
    nameZh: "千里慧眼",
    icon: "🔮",
    desc: "Reveals one Broker's rumor for free this round.",
    descZh: "本回合免费获得1条牙行密语。",
    line: "broker",
    modifiers: { free_intel: 1 },
  },
  {
    id: "kiln_and_forge_guild",
    name: "Kiln and Forge Guild",
    nameZh: "陶铜联号",
    icon: "🏮",
    desc: "Celadon Ware & Bronze Mirror orders pay 15% more this round.",
    descZh: "本回合青瓷器与紫铜镜订单报酬提高15%。",
    line: "kiln",
    modifiers: { charter_order_bonus: 0.15 },
  },
  {
    id: "frontier_tariff_relief",
    name: "Frontier Tariff Relief",
    nameZh: "拓商减负",
    icon: "🧾",
    desc: "VAT on finished goods is halved this round.",
    descZh: "本回合成品订单的增值税减半。",
    line: "ledger",
    modifiers: { vat_discount: 0.5 },
  },
];

export const BOONS_TIER2: Boon[] = [
  {
    id: "exotic_treasures",
    name: "Exotic Treasures",
    nameZh: "蕃国奇珍",
    icon: "💎",
    desc: "Foreign Balm & Pearl String orders pay 15% more this round.",
    descZh: "本回合蕃香脂与珠链订单报酬提高15%。",
    line: "southern_seas",
    modifiers: { exotic_order_bonus: 0.15 },
  },
  {
    id: "deep_sea_escort_pact",
    name: "Deep Sea Escort Pact",
    nameZh: "远洋护航",
    icon: "🛡️",
    desc: "Escort cost halved; pirate risk halved this round.",
    descZh: "本回合护航费用减半，海盗袭扰概率减半。",
    line: "southern_seas",
    modifiers: { escort_discount: 0.5, pirate_risk_discount: 0.5 },
  },
  {
    id: "merchants_converge",
    name: "Merchants Converge",
    nameZh: "万商云集",
    icon: "🛍️",
    desc: "One extra trade order appears on this round's board.",
    descZh: "本回合交易阶段额外出现1张订单。",
    line: "broker",
    modifiers: { extra_order: 1 },
  },
];

export const BOONS: Boon[] = [...BOONS_TIER0, ...BOONS_TIER1, ...BOONS_TIER2];

// Emergency Loan is the rescue boon: the draft offers it often only while the
// purse holds less than this, and rarely otherwise. The draft weights, the
// draft screen's note and the rules guide all read this one figure.
export const EMERGENCY_LOAN_PURSE = 30;

export type Module = {
  id: string;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  desc: string;
  descZh?: string; // [BILINGUAL]
  line?: TradeLineId | null;
};

export const MODULES_TIER0: Module[] = [
  {
    id: "smugglers_hold",
    name: "Smuggler's Hold",
    nameZh: "走私暗舱",
    icon: "🏴‍☠️",
    desc: "Port purchases cost 15% less. Income Tax is 20% higher.",
    descZh: "港口采购便宜15%，所得税提高20%。",
    line: "ledger",
  },
  {
    id: "bulk_hauler",
    name: "Bulk Hauler Rigging",
    nameZh: "散货索具",
    icon: "🏗️",
    desc: "Freight is 1 Gold cheaper per item. Ship upgrades cost 15 Gold more before the Shipyard discount.",
    descZh: "每件货运费便宜1金币，船坞升级贵15金币（在船坞折扣之前计算）。",
    line: "freight",
  },
  {
    id: "artisans_workshop",
    name: "Artisan's Workshop",
    nameZh: "匠人工坊",
    icon: "🛠️",
    desc: "Artisans produce +1 item. Wages +20%.",
    descZh: "匠人多产1件，工钱多20%。",
    line: "crew",
  },
  {
    id: "tax_evasion",
    name: "Tax Evasion Ledger",
    nameZh: "避税账本",
    icon: "📕",
    desc: "Income Tax & VAT halved. 15% chance to lose 20 Gold on order complete (Audit).",
    descZh: "增值税与所得税减半，每次交付有15%概率罚款20金币。",
    line: "ledger",
  },
  {
    id: "silk_monopoly",
    name: "Silk Road Monopoly",
    nameZh: "丝路垄断",
    icon: "👘",
    desc: "Orders carrying Silk, Cotton Clothes, Brocade or Sachet ship free and pay 20% more.",
    descZh: "载有丝绸、布衣、绫罗绸缎或香囊的订单免运费，且报酬提高20%。",
    line: "loom",
  },
  {
    id: "brokers_network",
    name: "Broker's Network",
    nameZh: "牙行网络",
    icon: "🕵️",
    desc: "Rumors cost 2 Gold each, and every purchase reveals up to 2.",
    descZh: "每条密语2金币，每次购买最多显示2条。",
    line: "broker",
  },
  {
    id: "salvage_crane",
    name: "Salvage Crane",
    nameZh: "沧海沉钩",
    icon: "♻️",
    desc: "30% chance to refund an order's freight when you complete it.",
    descZh: "交付订单时有30%概率退还运费。",
    line: "freight",
  },
  {
    id: "overdrive_engine",
    name: "Overdrive Engine",
    nameZh: "超载引擎",
    icon: "⚙️",
    desc: "Freight is 5 Gold cheaper per order. Maintenance costs 10 Gold more.",
    descZh: "运费减少5金币，维护费增加10金币。",
    line: "freight",
  },
];

// Drafted only once the first charter has opened, same as BOONS_TIER1.
export const MODULES_TIER1: Module[] = [
  {
    id: "bureau_token",
    name: "Maritime Bureau Token",
    nameZh: "市舶金符",
    icon: "🎫",
    desc: "Charter goods (Porcelain Clay, Copper Ore and their products) pay +10% on orders.",
    descZh: "特许货物（瓷土、铜矿、紫铜镜与青瓷器）订单报酬提高10%。",
    line: "kiln",
  },
  {
    id: "kiln_cellar",
    name: "Kiln Cellar",
    nameZh: "窑火地窖",
    icon: "🔥",
    desc: "Porcelain Clay and Copper Ore cost 2 Gold less per unit.",
    descZh: "瓷土与铜矿采购单价各降低2金币。",
    line: "kiln",
  },
  {
    id: "ocean_relay",
    name: "Ocean Interpreter",
    nameZh: "远洋通译",
    icon: "📡",
    desc: "Broker's Whisper reveals 1 extra rumor at no extra cost.",
    descZh: "每次购买额外揭示1条密语，不增加花费。",
    line: "broker",
  },
];

export const MODULES_TIER2: Module[] = [
  {
    id: "foreign_quarter_pass",
    name: "Foreign Quarter Pass",
    nameZh: "蕃坊通令",
    icon: "🪪",
    desc: "Spices and Pearls cost 3 Gold less per unit.",
    descZh: "香料与珍珠采购单价各降低3金币。",
    line: "southern_seas",
  },
  {
    id: "persian_dome_compass",
    name: "Persian Dome Compass",
    nameZh: "穹顶星盘",
    icon: "🧿",
    desc: "Pirate raid risk reduced by 30%.",
    descZh: "海盗袭扰概率降低30%。",
    line: "southern_seas",
  },
  {
    id: "fleet_of_treasures",
    name: "Fleet of Treasures",
    nameZh: "万宝商船",
    icon: "⛵",
    desc: "Freight on Foreign Balm & Pearl String orders is 3 Gold cheaper per unit.",
    descZh: "蕃香脂与珠链每件运费降低3金币。",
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
  nameZh?: string; // [BILINGUAL]
  icon: string;
  desc: string;
  descZh?: string; // [BILINGUAL]
  line: CurioLine | null;
  tier: number;
};

export const CURIOS: Curio[] = [
  {
    id: "weavers_thimble",
    name: "Weaver's Thimble",
    nameZh: "织女银针",
    icon: "🪡",
    desc: "Every Weaver and Master Weaver you hire arrives skilled.",
    descZh: "雇佣的织女和纺织大师直接获得熟练。",
    line: "loom",
    tier: 0,
  },
  {
    id: "silkworm_basket",
    name: "Silkworm Basket",
    nameZh: "蚕丝宝篓",
    icon: "🧺",
    desc: "Silk costs 1 Gold less per unit at the port market.",
    descZh: "丝绸港口采购单价降低1金币。",
    line: "loom",
    tier: 0,
  },
  {
    id: "dragon_kiln_ember",
    name: "Dragon Kiln Ember",
    nameZh: "龙窑余烬",
    icon: "🔥",
    desc: "Celadon Ware and Bronze Mirror orders pay 10% more.",
    descZh: "青瓷器与紫铜镜订单报酬提高10%。",
    line: "kiln",
    tier: 1,
  },
  {
    id: "glaziers_seal",
    name: "Glazier's Seal",
    nameZh: "窑匠金印",
    icon: "🏺",
    desc: "Every Potter and Coppersmith you hire arrives skilled.",
    descZh: "雇佣的陶匠和铜匠直接获得熟练。",
    line: "kiln",
    tier: 1,
  },
  {
    id: "tide_table",
    name: "Tide Table",
    nameZh: "潮汐宝图",
    icon: "📅",
    desc: "Freight floors at 3 Gold instead of 5 before module discounts.",
    descZh: "运费下限从5金币降至3金币，船只模块折扣另算。",
    line: "freight",
    tier: 0,
  },
  {
    id: "lacquered_hull",
    name: "Lacquered Hull",
    nameZh: "漆木龙骨",
    icon: "🛶",
    desc: "Ship maintenance costs 4 Gold less every round.",
    descZh: "每回合维护费减少4金币。",
    line: "freight",
    tier: 0,
  },
  {
    id: "celadon_lantern",
    name: "Celadon Lantern",
    nameZh: "青瓷宝灯",
    icon: "🏮",
    desc: "Your first rumor each round is free.",
    descZh: "每回合第一条牙行密语免费。",
    line: "broker",
    tier: 0,
  },
  {
    id: "teahouse_token",
    name: "Teahouse Token",
    nameZh: "茶楼金牌",
    icon: "🍵",
    desc: "One extra buyer joins your trade board every round.",
    descZh: "每回合交易阶段额外出现1张订单。",
    line: "broker",
    tier: 0,
  },
  {
    id: "monsoon_pennant",
    name: "Monsoon Pennant",
    nameZh: "季风船旗",
    icon: "🎏",
    desc: "Escorts cost half.",
    descZh: "护航费用减半。",
    line: "southern_seas",
    tier: 0,
  },
  {
    id: "spice_scale",
    name: "Spice Merchant's Scale",
    nameZh: "香料宝秤",
    icon: "⚖️",
    desc: "Foreign Balm and Pearl String orders pay 10% more.",
    descZh: "蕃香脂与珠链订单报酬提高10%。",
    line: "southern_seas",
    tier: 2,
  },
  {
    id: "rice_wine_cask",
    name: "Rice Wine Cask",
    nameZh: "米酒陈坛",
    icon: "🍶",
    desc: "Wages are 2 Gold lower per artisan.",
    descZh: "每位匠人每回合少付2金币工钱。",
    line: "crew",
    tier: 0,
  },
  {
    id: "foremans_whistle",
    name: "Foreman's Whistle",
    nameZh: "工头银哨",
    icon: "📯",
    desc: "Artisans become skilled after their first item instead of their second.",
    descZh: "匠人产出第一件即升熟练，无需第二件。",
    line: "crew",
    tier: 0,
  },
  {
    id: "lacquer_ledger",
    name: "Lacquer Ledger",
    nameZh: "漆面账册",
    icon: "📒",
    desc: "No income tax in a round where you complete three or more orders.",
    descZh: "一回合内完成三张或更多订单免收所得税。",
    line: "ledger",
    tier: 0,
  },
  {
    id: "quanzhou_abacus",
    name: "Quanzhou Abacus",
    nameZh: "泉州算盘",
    icon: "🧮",
    desc: "Your first order each round pays 10% more.",
    descZh: "每回合第一张订单报酬提高10%。",
    line: "ledger",
    tier: 0,
  },
  {
    id: "jade_cicada",
    name: "Jade Cicada",
    nameZh: "翠玉金蝉",
    icon: "🪲",
    desc: "The first time a bill would bankrupt you, your creditors take what you hold, the rest of that round's bills are waived, and you sail on with 0 Gold. Once.",
    descZh:
      "第一次账单会使你破产时，债主取走你手中的全部金币，本回合其余账单一并免除，你以0金币继续航行。仅一次。",
    line: null,
    tier: 0,
  },
  {
    id: "imperial_writ",
    name: "Imperial Writ",
    nameZh: "皇命恩诏",
    icon: "📜",
    desc: "Your next Assessment demands 20% less. Spent when that Assessment ends.",
    descZh: "下一次朝廷考核的要求减免20%，考核结束后消耗。",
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

export type Edict = {
  id: EdictId;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  desc: string;
  descZh?: string; // [BILINGUAL]
};

export const EDICTS: Edict[] = [
  {
    id: "salt_commissioner",
    name: "The Salt Commissioner",
    nameZh: "盐政监察",
    icon: "🧂",
    desc: "Freight doubles this round.",
    descZh: "本回合运费加倍。",
  },
  {
    id: "customs_censor",
    name: "The Customs Censor",
    nameZh: "榷税御史",
    icon: "🧾",
    desc: "VAT doubles this round.",
    descZh: "本回合增值税加倍。",
  },
  {
    id: "grain_inspector",
    name: "The Grain Inspector",
    nameZh: "粮道巡检",
    icon: "🌾",
    desc: "Two fewer cargo lots at the port market this round.",
    descZh: "本回合港口市场少两批货物。",
  },
  {
    id: "admiralty_envoy",
    name: "The Admiralty Envoy",
    nameZh: "水师钦差",
    icon: "⚓",
    desc: "No escort can be hired this round.",
    descZh: "本回合不得雇佣护航。",
  },
  {
    id: "silk_censor",
    name: "The Silk Censor",
    nameZh: "丝绸御史",
    icon: "👘",
    desc: "Orders carrying Silk, Cotton Clothes, Brocade or Sachet pay 20% less this round.",
    descZh: "本回合载有丝绸、布衣、绫罗绸缎或香囊的订单少付两成。",
  },
  {
    id: "ministry_of_rites",
    name: "The Ministry of Rites",
    nameZh: "礼部传旨",
    icon: "🏯",
    desc: "No boon this round.",
    descZh: "本回合没有福缘。",
  },
];

export function edictById(id: string | null | undefined): Edict | undefined {
  return EDICTS.find((e) => e.id === id);
}

// [HORIZON 03] Burdens: lasting drawbacks carried until something sheds them.
// Under Watch was the only one in Wave One; Tidings added the other two in
// Wave Two.
export type Burden = {
  id: string;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  desc: string;
  descZh?: string; // [BILINGUAL]
};

export const BURDENS: Burden[] = [
  {
    id: "under_watch",
    name: "Under Watch",
    nameZh: "朝廷监视",
    icon: "👁️",
    desc: "Your next Assessment demands 25% more. Lifted when that Assessment ends.",
    descZh: "下一次朝廷考核要求提高25%，考核结束后解除。",
  },
  {
    id: "owed_favor",
    name: "Owed a Favor",
    nameZh: "欠下人情",
    icon: "🤝",
    desc: "Your next Assessment demands 20% more. Lifted when that Assessment ends.",
    descZh: "下一次朝廷考核要求提高20%，考核结束后解除。",
  },
  {
    id: "ill_repute",
    name: "Ill Repute",
    nameZh: "名声不佳",
    icon: "🌫️",
    desc: "Every order pays 5% less until a Temple rite or a Tiding lifts it.",
    descZh: "所有订单报酬减少5%，直到庙宇祈福或一则见闻解除。",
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
export type MerchantRating = {
  minScore: number;
  icon: string;
  label: string;
  labelZh?: string; // [BILINGUAL]
};
export const MERCHANT_RATINGS: MerchantRating[] = [
  {
    minScore: 300,
    icon: "👑",
    label: "King of Silk Road",
    labelZh: "丝路霸主",
  },
  { minScore: 200, icon: "🏆", label: "Maritime Tycoon", labelZh: "海上大亨" },
  {
    minScore: 100,
    icon: "⭐",
    label: "Successful Merchant",
    labelZh: "成功商人",
  },
  { minScore: 50, icon: "👍", label: "Qualified Trader", labelZh: "合格商人" },
  { minScore: 0, icon: "🌊", label: "Novice Merchant", labelZh: "新手商人" },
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

// [BILINGUAL] The same list, joined the Chinese way.
function listOfZh(items: string[]): string {
  return items.length > 1
    ? `${items.slice(0, -1).join("、")}与${items[items.length - 1]}`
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

// [BILINGUAL] Chinese mirror of charterCopy, naming goods and artisans with
// the same words the rest of the Chinese UI uses.
function charterCopyZh(cfg: DifficultyConfig): string {
  const opens = Object.entries(cfg.tierUnlock)
    .map(([tier, round]) => ({ tier: Number(tier), round }))
    .sort((a, b) => a.round - b.round);
  if (!opens.length) return "";
  const lines = opens.map(({ tier, round }) => {
    const goods = GOODS_BY_TIER[tier].map((g) => ITEM_NAMES_ZH[g] ?? g);
    const artisans = WORKER_TYPES.filter((w) => w.tier === tier).map(
      (w) => w.pluralZh ?? w.plural,
    );
    return `• 第 ${round} 回合：${listOfZh(goods)}进入市场，${listOfZh(artisans)}可供雇佣`;
  });
  return `\n🗺️ 丝路特许：\n${lines.join("\n")}\n• 每次特许还会拓宽两块板面，并为抽选增添新的福缘与船只模块\n`;
}

// [BILINGUAL] Chinese mirror of horizonCharterCopy.
function horizonCharterCopyZh(cfg: DifficultyConfig): string {
  const legs = HORIZON_LEGS[cfg.key];
  const opens: { tier: number; round: number }[] = [];
  let firstRound = 1;
  legs.legs.forEach((n, i) => {
    if (i > 0) opens.push({ tier: i, round: firstRound });
    firstRound += n;
  });
  if (!opens.length) return "";
  const lines = opens.map(({ tier, round }) => {
    const goods = GOODS_BY_TIER[tier].map((g) => ITEM_NAMES_ZH[g] ?? g);
    const artisans = WORKER_TYPES.filter((w) => w.tier === tier).map(
      (w) => w.pluralZh ?? w.plural,
    );
    return `• 第 ${round} 回合：${listOfZh(goods)}进入市场，${listOfZh(artisans)}可供雇佣`;
  });
  return `\n🗺️ 航路渐开：\n${lines.join("\n")}\n• 每多一个航段，两块板面都会拓宽，福缘与船只模块的抽选也随之丰富\n`;
}

export function tutorialSteps(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): { title: string; content: string }[] {
  if (locale === "zh") return tutorialStepsZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const watch = burdenById("under_watch");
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
${horizon ? `<p>This is a <strong>Horizon Voyage</strong>. The ${cfg.rounds} rounds are cut into ${legs.legs.length} legs (${legs.legs.join(" then ")} rounds), and every leg ends with an <strong>Imperial Assessment</strong>. ${legs.impoundOnFail ? "Fail one and the assessor impounds your ship, ending the voyage on the spot." : "On these gentler waters a failed Assessment leaves you Under Watch, raising the next demand by a quarter, except on the final leg, where a failed Assessment still completes the voyage without the Emperor's commendation."}</p>` : ""}
${solo ? "<p>You sail alone. There are no other captains, no bartering, and nobody to lend you Gold. The port market, the order board, and your own planning are the whole of it.</p>" : ""}
<p>The rules are easy to pick up, but money is tight early on and a string of bad calls compounds quickly. This walks through the rules that catch new captains out most.</p>
<p style="color:#777;font-size:13px">A few minutes to read. Saves a lot of frustrated restarts.</p>`,
    },
    {
      title: "🏆 What you're playing for",
      content: `<p>After ${cfg.rounds} rounds, the captain with the highest Reputation among those who complete the voyage wins the title of <strong>Sea Master</strong>. Reputation comes from trade profits and fulfilled orders.</p>
${horizon ? `<p>Each leg also closes with an <strong>Imperial Assessment</strong>, on ${assessmentRounds.length === 1 ? "round" : "rounds"} ${assessmentRounds.join(", ")} on these waters. Passing every one keeps the voyage alive and earns the Emperor's commendation at the end.</p>` : ""}
${solo ? "<p>A solo voyage crowns no one, since there is no one to race. Your Reputation and Renown are recorded all the same.</p>" : ""}
<p>One rule overrides everything else: <strong>do not go bankrupt</strong>. If you cannot cover wages or maintenance when they come due, your voyage ends on the spot. There is no coming back from it.</p>
${horizon ? `<p>Starting Gold begins at <strong>${cfg.startingGold}</strong> on unsealed waters. Your Renown adds no Gold in a Horizon Voyage; it opens Almanac pages and more Captain Origins instead. Jade Seals are a separate ladder: Seal I is open from the start, and completing a voyage at a seal opens the next. A seal can add its own hardship, and Seal VI takes another 20 Gold off the purse.</p>` : `<p>Starting Gold is <strong>${cfg.startingGold}</strong>, plus a small bonus as your Renown grows. That is enough to get going, but not enough to be careless with.</p>`}`,
    },
    {
      title: "🔄 How a round works",
      content: `<p>Each of the ${cfg.rounds} rounds runs through these steps in order${solo ? "" : ", with a quick bartering window right after buying"}:</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(7.5rem,1fr));gap:8px;margin:12px 0">
  ${horizon ? `<div style="background:#E0F2F1;border-radius:6px;padding:10px;border-left:3px solid #00796B"><strong>🧭 Chart</strong><br><span style="font-size:12px;color:#444">Pick the round's port of call</span></div>` : ""}
  <div style="background:#F3E5F5;border-radius:6px;padding:10px;border-left:3px solid #8E24AA"><strong>🌿 Boon Draft</strong><br><span style="font-size:12px;color:#444">Choose a boon for the round</span></div>
  <div style="background:#E8F5E9;border-radius:6px;padding:10px;border-left:3px solid #4CAF50"><strong>1️⃣ Buy</strong><br><span style="font-size:12px;color:#444">Stock up at port markets</span></div>
  ${solo ? "" : `<div style="background:#FFF8E1;border-radius:6px;padding:10px;border-left:3px solid #FFA000"><strong>🤝 Barter</strong><br><span style="font-size:12px;color:#444">Swap goods with other captains</span></div>`}
  <div style="background:#E8EAF6;border-radius:6px;padding:10px;border-left:3px solid #3F51B5"><strong>👥 Artisans</strong><br><span style="font-size:12px;color:#444">Hire &amp; assign craft work</span></div>
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;border-left:3px solid #2196F3"><strong>2️⃣ Trade</strong><br><span style="font-size:12px;color:#444">Sell to waiting buyers</span></div>
  <div style="background:#FFF3CD;border-radius:6px;padding:10px;border-left:3px solid #FFC107"><strong>3️⃣ Settle</strong><br><span style="font-size:12px;color:#444">Production lands, bills come due</span></div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;border-left:3px solid #E91E63"><strong>4️⃣ Shipyard</strong><br><span style="font-size:12px;color:#444">Improve your ship</span></div>
</div>
${horizon ? "<p>A Horizon round opens on the <strong>Sea Chart</strong>: choose a port of call, then the Boon draft follows. The port holds that round's market, and its trait, if it has one, applies until the round ends.</p>" : ""}
${horizon ? "<p>On a round that closes a leg, the <strong>Imperial Assessment</strong> is checked right after the bills in Phase 3.</p>" : ""}
<p style="font-size:12px;color:#666;margin:4px 0 0"><kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">Ctrl+N</kbd> moves you between phases without clicking.</p>`,
    },
    {
      title: "🏪 Phase 1: Port Purchase",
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
            title: "🤝 Barter",
            content: `<p>Right after buying, there's a short window where captains can trade directly with each other instead of through the market. Post an offer, like Hemp you don't need for Silk you do, and any other captain in the harbor can take it with one click.</p>
<p>It is the easiest way to recover from a bad draw. All Tea and no Silk, with a Sachet order already on the board? Someone else in the harbor has probably drawn the opposite problem.</p>
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  A few ground rules: you can't offer an item for itself, both amounts have to be whole numbers of at least one, and you can never offer more than you currently have. The moment you post an offer, that amount is set aside until someone takes it or you cancel it.
</div>
<p style="font-size:13px;color:#333;margin-top:8px">Nobody has to barter. If nothing on the board interests you, or nobody is offering anything, just move on to the next phase.</p>`,
          },
        ]),
    {
      title: "📋 Phase 2: Trade Transaction",
      content: `<p>Trade orders appear and you match your cargo to them. Each one shows the goods needed, the reward, and the shipping fee. Your take is whatever is left after fees and tax.</p>
<p>You can fill as many orders as your cargo allows in a single phase.</p>
<div style="background:#E3F2FD;border:1px solid #2196F3;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  📌 <strong>Finished goods</strong> (Linen Clothes, Cotton Clothes, Brocade, Sachet) pay two to three times more than raw materials. The catch is they need artisans, and artisans take a full round to deliver. That is covered next.
</div>
${mandates.length ? `<p style="font-size:13px;margin-top:10px">📜 On round${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions a <strong>mandate</strong>: one large order at a fixed reward, and the only order exempt from VAT. It often asks for more than a single hold carries, so plan to barter or borrow to fill it.</p>` : ""}
${horizon ? `<p style="font-size:13px;margin-top:10px">⚖️ On a leg whose Assessment is a <strong>Levy</strong>, the Emperor's order appears on your trade board. Completing it is what clears the Levy, and it is the only order exempt from VAT.</p>` : ""}`,
    },
    {
      title: "⚠️ The artisan trap",
      content: `<p>Artisans turn raw materials into high value finished goods and collect wages at each Phase 3. That part is simple. What catches most new captains is this:</p>
<div style="background:#C62828;color:#fff;border-radius:6px;padding:12px;margin:12px 0;text-align:center;font-size:14px;font-weight:bold;line-height:1.7">
  Assign a task this round.<br>The goods are ready next round, not this one.
</div>
<p style="font-size:13px;color:#333;line-height:1.6">${WORKER_TYPES.filter(
        (w) =>
          w.tier === 0 || tierOpensOn({ difficulty, mode }, w.tier) !== null,
      )
        .map((w) => `${w.plural} (${w.wage} Gold)`)
        .join(
          ", ",
        )} all charge wages <strong>every round</strong>, even when idle. Only hire once you have enough Gold to cover at least two rounds of wages alongside your other bills.</p>`,
    },
    {
      title: "🏴‍☠️ Pirates at Phase 3",
      content: `<p>Before the bills below come due each round, there's ${raidCopy(cfg)} that pirates find your ship and take all the Gold you're carrying.</p>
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
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:8px;margin:12px 0">
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;display:flex;align-items:center;gap:10px">
    <div style="font-size:22px">🔧</div>
    <div><strong>Ship Maintenance</strong><br>
    <span style="font-size:12px;color:#444">${cfg.maintenance} Gold, due every round${horizon ? ", plus any Jade Seal surcharge" : ""}</span></div>
  </div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;display:flex;align-items:center;gap:10px">
    <div style="font-size:22px">👥</div>
    <div><strong>Artisan Wages</strong><br>
    <span style="font-size:12px;color:#444">${wageRange(cfg)} Gold per person per round</span></div>
  </div>
</div>
<p style="font-size:13px;color:#333">The <strong>Dues</strong> tab in the sidebar shows exactly what you owe when the round ends. Check it before spending anything.</p>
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
  <li>⛩️ <strong>Temple</strong>: pay to lift one Burden, buy one Jade Curio from a choice of two, or do both. Both prices rise each leg.</li>
</ul>
<p style="font-size:13px;color:#333">The waters ahead line under the cards previews the coming rounds, so a trait worth a detour is worth planning for now.</p>`,
          },
          {
            title: "⚖️ Imperial Assessments",
            content: `<p>Each leg ends with an <strong>Imperial Assessment</strong>, checked right after wages and maintenance in Phase 3. The assessor asks one of three things:</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li><strong>Tribute</strong>: pay a fixed amount of Gold.</li>
  <li><strong>Levy</strong>: deliver goods as a trade order on your board. It waits at the port where the assessor ends the leg, and the goods change from voyage to voyage. Clearing that order is what clears the Levy.</li>
  <li><strong>Feat</strong>: complete a number of trade orders in the round, or hold a set amount of Gold once the wages and maintenance for the round are paid.</li>
</ul>
<p>Every Assessment also carries an <strong>Edict</strong> for the whole round, announced in advance. Edicts cover doubled freight, doubled VAT, two fewer cargo lots, no escorts, lower paying Silk orders, or a round with no boon at all.</p>
<p>${legs.impoundOnFail ? "On these waters a failed Assessment <strong>impounds your ship</strong> and ends the voyage immediately, with no crown. Plan the leg around the demand, not just the round." : `On these waters a failed Assessment does not end the voyage. You sail on <strong>Under Watch</strong> instead: ${watch?.desc ?? ""} A Tribute you could not pay is not forgiven either: it falls due in full at your next Assessment, on top of that demand. On the final leg, a failed Assessment still completes the voyage without the Emperor's commendation.`}</p>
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
            content: `<p>Every boon and module belongs to one of seven <strong>Trade Lines</strong>: Loom, Kiln, Freight, Broker, Southern Seas, Crew, or Ledger. Fourteen of the sixteen curios do as well; the Jade Cicada and the Imperial Writ owe no line.</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>Every equipped module counts for the rest of the voyage, and so does every curio that belongs to a line.</li>
  <li>The boon you draft counts for its round only.</li>
  <li>Two pieces of a line light its first bonus; a third lights its capstone, unless an origin lowers them.</li>
  <li>Horizon drafts lean toward lines you are one piece short of.</li>
  <li>Percentage bonuses, discounts, and cuts from every source stack one after another, each taking its share of the total so far. A 20% gain followed by a 20% cut leaves 4% less, not an even price.</li>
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

// [BILINGUAL] "a 20% chance", in Chinese, mirrored from raidCopy.
function raidCopyZh(cfg: DifficultyConfig): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [first, second] = cfg.pirateChance;
  return second === undefined || second === first
    ? `${pct(first)} 的机会`
    : `${pct(first)} 的机会，航程过半后升至 ${pct(second)}`;
}

// [BILINGUAL] "8 to 20" for wage ranges, in Chinese.
function wageRangeZh(cfg: DifficultyConfig): string {
  const topTier = unlockedTierFor(cfg.key, cfg.rounds);
  const wages = WORKER_TYPES.filter((w) => w.tier <= topTier).map(
    (w) => w.wage,
  );
  return `${Math.min(...wages)} 至 ${Math.max(...wages)}`;
}

// [BILINGUAL] The tutorial in Chinese, written step for step against the
// English one above so a rule edit lands in both. Figures, phase counts and
// Charter data still come from the same config, never retyped.
function tutorialStepsZh(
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
  const originList = ORIGINS.map((o) => {
    const name = o.nameZh ?? o.name;
    const loadout = o.loadoutZh ?? o.loadout;
    const rule = o.ruleZh ?? o.rule;
    return `<li>${o.icon} <strong>${name}</strong>：${loadout}。${rule}${
      o.unlockLevel > 1 ? ` 名望 ${o.unlockLevel} 级解锁。` : ""
    }</li>`;
  }).join("\n  ");
  return [
    {
      title: "⚓ 登船",
      content: `<p>${APP_NAME_ZH} 带你回到古老的丝绸之路。${cfg.rounds} 个回合，有限的资金，港口里还有一众商人处处与你周旋。</p>
<p>眼前这片水域为 <strong>${cfg.nameZh ?? cfg.name}</strong>：${cfg.taglineZh ?? cfg.tagline}</p>
${horizon ? `<p>这是一段<strong>远洋航程</strong>。${cfg.rounds} 个回合被分为 ${legs.legs.length} 个航段（每段依次为 ${legs.legs.join("、")} 个回合），每个航段都以一场<strong>朝廷考核</strong>收尾。${legs.impoundOnFail ? "一旦失败，考核使将扣押你的船只，航程当场结束。" : "在这片温和的水域，考核失败会让你处于朝廷监视之下，下一次要求提高四分之一；只有最后一个航段例外，考核失败仍会完成航程，但得不到皇帝的嘉奖。"}</p>` : ""}
${solo ? "<p>你将独自航行。没有其他船长，没有以物易物，也没有人借钱给你。港口市场、订单板与自己的谋划，便是全部。</p>" : ""}
<p>规则不难上手，但起步时银钱吃紧，一连串错误的决定会迅速累积。下面说说最容易让新船长翻船的几条规矩。</p>
<p style="color:#777;font-size:13px">几分钟读完，能省下许多懊恼的重开。</p>`,
    },
    {
      title: "🏆 你在争什么",
      content: `<p>${cfg.rounds} 个回合之后，在顺利完成航程的船长中，声望最高者将赢得<strong>海上霸主</strong>的称号。声望来自贸易利润与完成的订单。</p>
${horizon ? `<p>每个航段还会以一场<strong>朝廷考核</strong>收尾，在这片水域落于第 ${assessmentRounds.join("、")} 回合。悉数通过，航程得以延续，终章还将赢得皇上的嘉许。</p>` : ""}
${solo ? "<p>独自航行没有对手，也就无人称霸。你的声望与名望仍会如实记录。</p>" : ""}
<p>有一条规矩压过一切：<strong>不要破产</strong>。若在匠人工钱或船只维护到期时无力支付，航程当场结束，无可挽回。</p>
${horizon ? `<p>未加盖玉印的水域，启航资金为 <strong>${cfg.startingGold}</strong> 金币。在远洋航程中，名望不会带来额外资金，而是开启航海宝鉴的书页与更多船长出身。玉印是另行攀登的阶梯：玉印 I 一开始便可选择，在某个玉印下完成一段远洋航程，便开启同一档的下一枚。每枚玉印都可能附有自己的艰难，而玉印 VI 会再从钱袋中减去 20 金币。</p>` : `<p>启航资金为 <strong>${cfg.startingGold}</strong> 金币，名望渐长还会带来些许加成。这笔钱足够起步，却经不起挥霍。</p>`}`,
    },
    {
      title: "🔄 一回合的流程",
      content: `<p>${cfg.rounds} 个回合，每回合依次走过以下步骤${solo ? "" : "，采购之后还有一小段以物易物的窗口"}：</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(7.5rem,1fr));gap:8px;margin:12px 0">
  ${horizon ? `<div style="background:#E0F2F1;border-radius:6px;padding:10px;border-left:3px solid #00796B"><strong>🧭 海图</strong><br><span style="font-size:12px;color:#444">选定本回合的停靠港</span></div>` : ""}
  <div style="background:#F3E5F5;border-radius:6px;padding:10px;border-left:3px solid #8E24AA"><strong>🌿 福缘抽取</strong><br><span style="font-size:12px;color:#444">为本回合挑选一项福缘</span></div>
  <div style="background:#E8F5E9;border-radius:6px;padding:10px;border-left:3px solid #4CAF50"><strong>1️⃣ 采购</strong><br><span style="font-size:12px;color:#444">在港口市场备货</span></div>
  ${solo ? "" : `<div style="background:#FFF8E1;border-radius:6px;padding:10px;border-left:3px solid #FFA000"><strong>🤝 易物</strong><br><span style="font-size:12px;color:#444">与其他船长交换货物</span></div>`}
  <div style="background:#E8EAF6;border-radius:6px;padding:10px;border-left:3px solid #3F51B5"><strong>👥 匠人</strong><br><span style="font-size:12px;color:#444">雇佣与指派制造</span></div>
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;border-left:3px solid #2196F3"><strong>2️⃣ 交易</strong><br><span style="font-size:12px;color:#444">向等候的买家售货</span></div>
  <div style="background:#FFF3CD;border-radius:6px;padding:10px;border-left:3px solid #FFC107"><strong>3️⃣ 结算</strong><br><span style="font-size:12px;color:#444">产出到位，账单到期</span></div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;border-left:3px solid #E91E63"><strong>4️⃣ 船坞</strong><br><span style="font-size:12px;color:#444">改装你的船只</span></div>
</div>
${horizon ? "<p>远洋回合以<strong>海图</strong>开场：先选一处停靠港，随后抽取福缘。停靠港坐拥本回合的市场；若它带有特质，特质会一直生效到回合结束。</p>" : ""}
${horizon ? "<p>在航段收尾的回合，<strong>朝廷考核</strong>会在第三阶段的账单之后立即核对。</p>" : ""}
<p style="font-size:12px;color:#666;margin:4px 0 0"><kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">Ctrl+N</kbd> 可不点鼠标切换阶段。</p>`,
    },
    {
      title: "🏪 第一阶段：港口采购",
      content: `<p>港口市场有麻布、丝绸、茶叶，价格每回合浮动。此时买入${solo ? "" : "，需要的话再去易物"}，第二阶段卖出。这便是核心循环。</p>
${horizon ? "<p>远洋航程会随着航段推进，逐步开放新的货物、港口与匠人。完整指南会逐一列出它们到来时的回合。</p>" : ""}
<p>有一件事值得了解：<strong>牙行</strong>。花些小钱买一则需求密语，第二阶段开场时，对应的交易订单便<em>必定</em>出现。当你囤了某种货物，只盼着买家现身，这钱花得值。</p>
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  💡 头两三个回合，安心做主材生意。它们买入的当回合就能卖出，不用等，也没有风险。
</div>`,
    },
    ...(solo
      ? []
      : [
          {
            title: "🤝 易物",
            content: `<p>采购刚结束，会有一小段窗口，船长们可以直接互通有无，不必绕道市场。挂出一笔报价，比如用你多余的麻，换你缺的丝，港内任何一位船长都能一键接下。</p>
<p>抽运不佳时，这是最省力的回旋。一船茶，偏偏缺丝，而香囊的订单已经挂上订单板？港里多半有人正为相反的麻烦发愁。</p>
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  几条规矩：不能拿同一种物品换它自己，两边数量都必须是至少一件的整数，也永远不能报出超过现有库存的数量。报价一经挂出，那份货物便被预留，直到有人接下，或你亲自撤回。
</div>
<p style="font-size:13px;color:#333;margin-top:8px">易物并非必须。若板上没有合心意的买卖，或无人开口，径直进入下一阶段便是。</p>`,
          },
        ]),
    {
      title: "📋 第二阶段：交易阶段",
      content: `<p>交易订单纷至沓来，你要以船上的货物一一对应。每笔订单都写明所需货物、报酬与运费，扣去费用与税之后剩下的，才归你所有。</p>
<p>一个阶段之内，只要货舱承受得起，你想交多少笔订单都可以。</p>
<div style="background:#E3F2FD;border:1px solid #2196F3;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  📌 <strong>成品</strong>（麻衣、布衣、绫罗绸缎、香囊）的售价是主材的两三倍。代价是它们需要匠人，而匠人交付要整整一个回合。下一个陷阱就由此而来。
</div>
${mandates.length ? `<p style="font-size:13px;margin-top:10px">📜 在第 ${mandates.join("、")} 回合，皇上会下<strong>旨意</strong>：一笔报酬固定的大订单，也是唯一免征增值税的订单。它常常超过单舱的承载，需靠易物或借款来凑齐。</p>` : ""}
${horizon ? `<p style="font-size:13px;margin-top:10px">⚖️ 若某航段的考核为<strong>征课</strong>，皇上的订单便会出现在你的交易板上。完成它，便是清缴征课的方式，也是唯一免征增值税的订单。</p>` : ""}`,
    },
    {
      title: "⚠️ 匠人的陷阱",
      content: `<p>匠人把主材制成高价值的成品，并在每个第三阶段领取工钱。这部分很简单。真正让新船长栽跟头的在这里：</p>
<div style="background:#C62828;color:#fff;border-radius:6px;padding:12px;margin:12px 0;text-align:center;font-size:14px;font-weight:bold;line-height:1.7">
  本回合派下活计。<br>成品要到下个回合才交付，不是这一个。
</div>
<p style="font-size:13px;color:#333;line-height:1.6">${WORKER_TYPES.filter(
        (w) =>
          w.tier === 0 || tierOpensOn({ difficulty, mode }, w.tier) !== null,
      )
        .map((w) => `${w.pluralZh}（${w.wage} 金币）`)
        .join(
          "、",
        )}<strong>每回合</strong>都要开工钱，闲时也一样。等你手头的金币足以在支付其他账单之外，还够垫付至少两回合的工钱，再考虑雇人。</p>`,
    },
    {
      title: "🏴‍☠️ 第三阶段的海盗",
      content: `<p>每回合账单到期之前，海盗有 ${raidCopyZh(cfg)} 找到你的船，将你随身的金币尽数掠走。</p>
<p>在那次掷骰发生之前，你有一次选择：花去现有金币的 ${escortPct(cfg)} 雇一支护航，确保平安通过；或者照常启航，海盗若未现身，金币便仍归你。</p>
${cfg.brokerCorruption ? `<p>在这片水域，牙行可能腐败。你买来的密语依然为真，也依然必定送达，但腐败的牙行会把你的方位泄露给海盗。事发时日志会写得明明白白，你看到的概率也已计入其中。</p>` : ""}
${horizon ? "<p>有一道敕令「水师钦差」，会在其回合内关闭港口的护航。敕令生效时护航按钮不可用，那一回合只能凭运气航行。</p>" : ""}
<div style="background:#FFF8DC;border:1px solid #FFA000;border-radius:6px;padding:9px;font-size:13px;margin-top:10px;line-height:1.5">
  💡 护航费按你该回合携带的金币抽取，所以当你身上最没什么可失的时候，它恰恰最便宜。资金已然吃紧时，往往值得一买。
</div>`,
    },
    {
      title: "💸 第三阶段：结算",
      content: `<p>打发走海盗之后，两份账单到期：</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:8px;margin:12px 0">
  <div style="background:#E3F2FD;border-radius:6px;padding:10px;display:flex;align-items:center;gap:10px">
    <div style="font-size:22px">🔧</div>
    <div><strong>船只维护</strong><br>
    <span style="font-size:12px;color:#444">${cfg.maintenance} 金币，每回合到期${horizon ? "，另加玉印附带的维护加价" : ""}</span></div>
  </div>
  <div style="background:#FCE4EC;border-radius:6px;padding:10px;display:flex;align-items:center;gap:10px">
    <div style="font-size:22px">👥</div>
    <div><strong>匠人工钱</strong><br>
    <span style="font-size:12px;color:#444">每人每回合 ${wageRangeZh(cfg)} 金币</span></div>
  </div>
</div>
<p style="font-size:13px;color:#333">侧栏中的<strong>「费用」</strong>页会列明回合末应付款的确切数目。花任何一笔钱之前，先看一眼。</p>
${solo ? `<p style="font-size:13px;color:#333">独自航行时没有港口可以借钱。若账单超过手头金币，航程便在此终结，所以请留出比账单更厚实的余量。</p>` : `<p style="font-size:13px;color:#333">一时短缺本身并不要命。就在结算界面上，你可以向港内另一位船长求借；对方若有余钱，可当场相借。记得在航程最后一回合结束前归还，否则会自动从你的资金中划出，直接送到对方账上。</p>`}
${horizon ? `<p style="font-size:13px;color:#333">若本回合为航段收尾，<strong>朝廷考核</strong>会在这些账单之后立即核对。结算界面会在你确认之前写明要求与相关敕令，趁还能改弦更张，务必细读。</p>` : ""}`,
    },
    ...(horizon
      ? [
          {
            title: "⚓ 船长出身",
            content: `<p>启航之前，先选择一位<strong>船长出身</strong>：一份初始配置，外加一条贯穿整个航程的规矩。</p>
<p>在港口中，每位船长在启航画面各自选择出身，选择器会预览你实际启航时的金币。独自航行则在「独自启航」对话框中选择。</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  ${originList}
</ul>
<p>部分出身会随名望增长而解锁。锁住的卡片依然可见，并写明解锁所需的名望等级，船长总能看清前路。</p>`,
          },
          {
            title: "🧭 海图",
            content: `<p>每个远洋回合都以<strong>海图</strong>开场。海图将整个航段铺成纵列，每回合为一列。每张港口卡片都写明下一回合通往哪些港口，因此从第一次落笔起，整段航程便一目了然，最后一列是航段的考核港。</p>
<div style="background:#E0F2F1;border-radius:8px;padding:10px;margin:12px 0;font-size:13px;line-height:1.7">
  <strong>🧭 逐回合绘图</strong><br>
  选定一处停靠港，然后扬帆。港口坐拥本回合的市场；若它带有特质，特质会持续到本回合结束。绘图之后便是福缘抽取。带见闻标记的卡片在该站藏着一则短故事，选港之后、掌舵之前作答。
</div>
<p>有些港口带有<strong>特质</strong>。特质按航段逐港随机，落笔之前先读卡：</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>🎪 <strong>集市日</strong>：市场上多出两批货物。</li>
  <li>🛠️ <strong>船坞</strong>：升级费用便宜四分之一，船只模块抽取提供四个选项。</li>
  <li>🏯 <strong>会馆</strong>：在此雇得的匠人一到手便是熟练匠。</li>
  <li>🧾 <strong>税关</strong>：密语免费，但结算时所得税高出五个百分点。</li>
  <li>🏴‍☠️ <strong>海盗水域</strong>：订单报酬多两成，海盗袭扰概率在各项减免之前高出十个百分点。</li>
  <li>⛩️ <strong>庙宇</strong>：花些钱卸下一重负担，买下两件玉制珍玩之一，或两样都办。两样价格都随航段递增。</li>
</ul>
<p style="font-size:13px;color:#333">卡片下方的「前方水域」会预告接下来的回合，值得绕道的特质，值得现在就纳入盘算。</p>`,
          },
          {
            title: "⚖️ 朝廷考核",
            content: `<p>每个航段都以一场<strong>朝廷考核</strong>收尾，在第三阶段的匠人工钱与船只维护之后核对。考核使只问三件事之一：</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li><strong>贡金</strong>：缴纳一笔固定数额的金币。</li>
  <li><strong>征课</strong>：作为交易板上的订单交付货物。它在考核使所在、本航段最后停靠的港口等候，所需货物每次航程各不相同。清掉那笔订单，便是清掉了征课。</li>
  <li><strong>功业</strong>：在本回合内完成若干笔交易订单，或在支付本回合工钱和维护费后手中仍持有一定数额的金币。</li>
</ul>
<p>每场考核还会附上一道贯穿全回合的<strong>敕令</strong>，提前昭告。敕令的内容包括运费翻倍、增值税翻倍、市场少两批货物、禁止护航、丝绸订单报酬下降，或整整一回合没有福缘。</p>
<p>${legs.impoundOnFail ? "在这片水域，考核失败会<strong>扣押你的船只</strong>，航程就此终结，无缘称霸。请围绕考核的要求来规划航段，而不只是规划单个回合。" : `在这片水域，考核失败并不会终结航程。你会以<strong>朝廷监视</strong>之身继续航行：${watch?.descZh ?? watch?.desc ?? ""} 无力缴纳的贡金也不会一笔勾销，它会在下一场考核时连同那次的要求一并追缴。最后一个航段例外：考核失败仍会完成航程，只是得不到皇帝的嘉奖。`}</p>
<p>随时查看状态面板或结算界面，二者读的是考核使将要核对的同一份要求，所有调整早已计入。</p>`,
          },
          {
            title: "🏺 玉制珍玩与负担",
            content: `<p>在除最后一程之外的任何航段通过考核，考核使都会呈上三件<strong>玉制珍玩</strong>，玉印 VII 及以上只呈两件。择一随身，此后整个航程都与你同在。它们是细水长流的小小增益：更便宜的丝绸、免费的首次密语、减半的护航费、更低的维护费、一次破产之际的救赎、下一场考核更宽松的要求，如此种种。</p>
<p>赠礼是个人的，每位船长各择其一；且落选之物就此离场，一段航程之内不会重复同一组选项。</p>
<p><strong>负担</strong>是账簿的另一面。朝廷监视便是其一：${watch?.descZh ?? watch?.desc ?? ""} 那场考核结束后便自行解除。</p>
<p>你的「船只」页会列明随船的珍玩，并标出已经用去的那几件。</p>`,
          },
          {
            title: "🧵 商路",
            content: `<p>每一份福缘与船只模块，都归于七条<strong>商路</strong>之一：织造、窑火、航运、牙行、南洋、匠坊、账房。十六件珍玩中有十四件也是如此；玉蝉与皇命恩诏则不属于任何商路。</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>每件已装配的船只模块，以及每件属于商路的随身珍玩，都在余下的航程中计入。</li>
  <li>每回合抽取的福缘，只计当回合。</li>
  <li>一条商路集齐两件，点亮第一重加成；集齐三件，点亮压轴加成，除非某位出身将其提前。</li>
  <li>远洋抽取会倾向于你只差一件便能点亮的商路。</li>
  <li>百分比加成、折扣与削减，无论来自何处，都依次叠加，每次按当时的总额计算。先得20%再减20%，结果少4%，而非持平。</li>
</ul>
<p>「船只」页会列出每条商路及其件数。点亮的加成会落在界面所报的同一套价格、工钱与报酬上，卡片与账单永远对得上。</p>`,
          },
          {
            title: "📜 见闻",
            content: `<p>有些海图卡片带着一则<strong>见闻</strong>：一段在你停靠之处等候的小故事。落笔之前卡片便有标记，选定停靠港之后，故事方才展开。</p>
<p>每则见闻都给出一次真正的选择，每个答案都以平实的语言列明得失。若某个答案不止一种结局，其概率措辞与实际掷骰同出一源，所以「多半」是真的过了半，「难得」是真的渺茫。</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>结局可能奉上金币或货物，也可能让你失去其中一样。</li>
  <li>可能雇得一位熟练匠人，或赠你一件玉制珍玩。</li>
  <li>可能落下一重负担，如「欠下人情」或「名声不佳」，也可能卸下你身上的第一重负担。</li>
</ul>
<p>结局只掷一次，并会记录在案。尘埃落定的卡片会在海图上留到本回合结束，刷新之后仍是同一结果，不会重掷。见闻未作答之前，扬帆按钮不会开启。</p>`,
          },
          {
            title: "🪙 玉印、航海宝鉴与每日航程",
            content: `<p><strong>玉印</strong>是每一档水域之上更险峻的阶梯。玉印 I 一开始便可选择；在同一档下以某枚玉印完成远洋航程，便开启下一枚。所有更低的玉印依然生效，且每枚玉印都会让航程所得名望增加一成。在「开设港口」或「独自启航」对话框中选择玉印；超出你纪录的玉印会被锁住，并写明须先通过的是哪一枚。</p>
<p><strong>航海宝鉴</strong>是伴随你账号的书卷。名望开启书页，每一件珍玩、福缘、船只模块、港口、见闻与出身，初次呈上时充盈书页，被选用后再添一枚「已用」的印记。「航程」页会记住你最近五十段远航。从大厅的船长传承卡片打开它。</p>
<p><strong>每日航程</strong>是每天一次、由同一粒种子生长的航程，对所有船长一视同仁：同样的水域、出身、海图、市场与考核。它独自进行，不附玉印，只有一次机会。你可以续上，却不能重来。它的榜单按通过的航段、再按声望、再按金币，为与你同行过的船长排位。</p>`,
          },
        ]
      : []),
    {
      title: "🚢 万事俱备",
      content: `<p>航行之时，请把这些记在心上：</p>
<ul style="padding-left:18px;line-height:2.1;font-size:14px">
  <li>从主材订单做起。来钱快，没枝节。</li>
  <li>永远在第三阶段的开销之上，留出至少 <strong>30 金币</strong>。</li>
  <li>只有当你能垫付<strong>整整两回合的工钱</strong>时，才雇匠人。</li>
  <li>第四阶段的船只升级利上滚利。别跳过它们。</li>
  ${solo ? "<li>独自航程没有借款，也没有易物。钱袋要比在港口时更厚实，并在每次结算之前想好临时筹钱的法子。</li>" : "<li>被海盗或一个糟糕的回合逼到墙角？在断定航程终结之前，先向港内开口借款。</li>"}
  ${horizon ? "<li>下一场朝廷考核与它的敕令，始终写在状态面板上。为本回合采购之前，先读一遍。</li>" : ""}
  ${horizon ? "<li>一张能凑齐商路的卡片，往往胜过一张单看更强的卡片。抽取之前，看看「船只」页。</li>" : ""}
  ${horizon ? "<li>出身的规矩贯穿整个航程。顺势而为：为它偏爱的那条商路添砖加瓦；若你是朝圣者，就把每一则见闻都读遍。</li>" : ""}
  ${horizon ? "<li>一枚玉印会叠加所有更低的玉印，选择之前请把详情卡片读完。航海宝鉴记得你遇见的每一页，而每日航程每天只有一次，可续不可重来。</li>" : ""}
  <li>每段航程的最终声望，不论胜负，都会永远化作你账号上的名望。随时可从大厅查看你的船长传承。</li>
  <li><kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">Ctrl+S</kbd> 保存航程 &nbsp;·&nbsp; <kbd style="background:#eee;border:1px solid #ccc;padding:1px 6px;border-radius:3px">F1</kbd> 打开完整指南。</li>
</ul>
<div style="background:#E8F5E9;border:2px solid #4CAF50;border-radius:8px;padding:12px;text-align:center;margin-top:14px">
  <strong style="font-size:15px">愿风向顺遂，愿利市三倍，船长。 ⚓</strong>
</div>`,
    },
  ];
}

export function guideText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): string {
  if (locale === "zh") return guideTextZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  // When the second and third content tiers open in this voyage, worded once
  // for the boon and module notes below. An empty list means they never open
  // here, which is true of a classic Fair Winds voyage.
  const laterTierRounds = [1, 2]
    .map((tier) => tierOpensOn({ difficulty, mode }, tier))
    .filter((round): round is number => round !== null);
  const laterTierNote = laterTierRounds.length
    ? `the later tiers open on round${laterTierRounds.length === 1 ? "" : "s"} ${laterTierRounds.join(" and ")}`
    : "no later tier ever opens in these waters";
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
• ${legs.impoundOnFail ? "A failed Assessment impounds your ship and ends the voyage" : "On any leg but the last, a failed Assessment leaves you Under Watch instead of ending the voyage; a failed final Assessment still completes the voyage, without the Emperor's commendation"}
• Pass an earlier Assessment and choose one of three Jade Curios, or two under Seal VII; the final pass pays a Reputation commendation instead
• Boons and modules belong to seven Trade Lines, and so do fourteen of the sixteen curios; two pieces light a line and a third lights its capstone, unless an origin lowers them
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
${horizon ? "Weather each leg's Imperial Assessment, and finish the voyage.\n" : ""}${solo ? "You sail alone: no bartering, no loans, and no crown at the end, only your own record.\n" : ""}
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
• Phase 1: Click "Broker's Whisper" to open the window
• Spend 5 Gold to buy a "rumor" about Phase 2 demand
• Revealed intel guarantees matching orders will appear
• A rumor is always true and always delivered, on every tier${cfg.brokerCorruption ? `\n• Here a broker may still be corrupt: you get the true rumor, but your position leaks and this round's raid risk rises, and the log tells you when` : ""}
${
  solo
    ? ""
    : `
🤝 Barter:
• Right after Phase 1, before Phase 2 opens: trade directly with the other captains in your harbor
• Post what you have and what you want for it; anyone can accept it with one click
• An offer can't be an item for itself, and both amounts must be whole numbers of at least 1
• You can never offer more than you currently own, it's set aside the moment you post, and returned to you if you cancel or nobody takes it
• Want to make sure a specific captain gets your offer, not whoever clicks fastest? Pick their name under "With" when you post: only the two of you will ever see it
`
}
🔧 Ship Modules:
• Phase 4, the Shipyard: upgrade your ship to unlock Module Slots
• Draft powerful modules to create unique synergies
• Swap modules to adapt to your current voyage!
• A draft deals only from what this voyage has opened; ${laterTierNote}
• Installed modules never return to a draft${horizon ? ", and Renown fences some off until its pages open" : ""}
• A swap is free and once each round: it deals modules you were not just shown whenever enough remain
• The draft screen states the exact pool, every lock, and when the rest arrives

🧭 Boon Draft:
• Choose one boon for the coming round from the tiers this voyage has opened
• The founding tier holds eight boons; ${laterTierNote}
• Artisan's Inspiration waits until an artisan is on your roster, and Emergency Loan is common only while you hold under ${EMERGENCY_LOAN_PURSE} Gold
• A swap costs 10 Gold${horizon ? " unless an Origin or Seal says otherwise" : ""} and is once each round: it deals boons you were not just offered
• The draft screen states the exact pool, every condition, and when the rest arrives

🏴‍☠️ Pirates and Escorts:
• Phase 3, before the bills below: ${raidCopy(cfg)} of losing all Gold you carry
• Hire an escort for ${escortPct(cfg)} of your current Gold to guarantee safe passage instead
• The choice has to be made before that round's pirates are rolled for
${horizon ? "• The Admiralty Envoy Edict closes the harbor to escorts for its round\n" : ""}${mandates.length ? `\n📜 Imperial Mandates:\n• On round${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions one large order at a fixed reward\n• A mandate is the only order exempt from VAT\n• Every captain in the harbor is dealt the same mandate, so it is a race\n` : ""}${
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
• Still short when the voyage finishes? The shortfall is settled then and the voyage is marked as defaulted, not the round the Gold was borrowed in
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
• Temple: pay to lift one Burden, buy one Jade Curio from a choice of two, or do both, at prices that rise each leg

⚖️ Imperial Assessments:
• Each leg ends with one, checked after wages and maintenance in Phase 3
• Tribute: pay a set amount of Gold
• Levy: deliver goods as a trade order on your board, waiting at the port where the assessor ends the leg; clearing that order clears the Levy
• Feat: complete a set number of trade orders in the round, or hold a set amount of Gold once the wages and maintenance for the round are paid
• Every Assessment brings an Edict for the whole round: doubled freight, doubled VAT, two fewer cargo lots, no escorts, thinner Silk orders, or a round with no boon
• ${legs.impoundOnFail ? "On these waters a failed Assessment impounds your ship and ends the voyage on the spot" : `On these waters a failed Assessment leaves you Under Watch instead of ending the voyage: ${watch?.desc ?? ""} A Tribute you could not pay falls due in full at your next Assessment, on top of that demand. On the final leg, a failed Assessment still completes the voyage without the Emperor's commendation.`}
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
• Percentage bonuses, discounts, and cuts from every source stack one after another, each taking its share of the total so far: a 20% gain then a 20% cut leaves 4% less, not an even price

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
• ${solo ? "A solo voyage crowns no one, but your Reputation and Renown are recorded all the same" : "Whoever finishes with the highest Reputation among everyone who completed the voyage is crowned Sea Master"}
• Check your current Renown level, title, and Sea Master crowns any time from the Lobby

🌊 Round Phases:
${horizon ? "0. Sea Chart: choose this round's port of call; its trait applies all round, and any Tiding is answered before Set Sail\n" : ""}Boon Draft: choose this round's boon
1. Port Purchase: buy resources at ports (plus Broker rumors)
${solo ? "" : "   ↳ Barter window opens right after, before Artisan Management\n"}Artisan Management: hire artisans and assign craft work (completes next round)
2. Trade Transaction: complete orders
3. Settlement: pirates may strike first, then wages and maintenance come due${solo ? "" : " (ask for a loan if you're short)"}${horizon ? "\n   ↳ On the last round of a leg, the Imperial Assessment is checked right after" : ""}
4. Shipyard: upgrade your ship and rig modules

⌨️ Shortcuts:
• Ctrl+S: Save Voyage
• Ctrl+N: Next Phase
• Ctrl+R: Restart (host only)
• F1: Navigation Guide

⚓ Fair winds and calm seas, Captain!`;
}

// [BILINGUAL] The full rules guide in Chinese, section for section against
// the English one above. Every figure still comes from the same config.
function guideTextZh(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  // The Chinese twin of the later tier note in guideText above.
  const laterTierRounds = [1, 2]
    .map((tier) => tierOpensOn({ difficulty, mode }, tier))
    .filter((round): round is number => round !== null);
  const laterTierNote = laterTierRounds.length
    ? `后续档位在第 ${laterTierRounds.join("、")} 回合开放`
    : "这片水域不会开放后续档位";
  const watch = burdenById("under_watch");
  const owed = burdenById("owed_favor");
  const ill = burdenById("ill_repute");
  return `⚓ ${APP_NAME_ZH}：规则

🌊 这片水域：${cfg.icon} ${cfg.nameZh ?? cfg.name}
${cfg.summaryZh ?? cfg.summary}
${
  horizon
    ? `
🏛️ 远洋航程：
• ${cfg.rounds} 个回合分为 ${legs.legs.length} 个航段：${legs.legs.map((n, i) => `第 ${i + 1} 段跑 ${n} 个回合`).join("，")}
• 每回合都从海图开始：抽取福缘之前，先选定一处停靠港
• 停靠港坐拥该回合的市场，部分港口还带着特质：集市日、船坞、会馆、税关、海盗水域或庙宇
• 海图上每张卡片都写明下一回合通往哪些港口，航段的最后一列只有考核港
• 部分卡片带着见闻：那是停靠此站的一段短故事，选港之后、扬帆之前作答
• 朝廷考核落在第 ${assessmentRounds.join("、")} 回合
• 各航段的贡额为 ${legs.tribute.map((g, i) => `第 ${i + 1} 段：${g} 金币`).join("，")}
• 每场考核是一份贡金、一次征课或一桩功业，且始终附带一道贯穿全回合的敕令
• ${legs.impoundOnFail ? "考核失败会扣押你的船只，航程就此终结" : "除最后一个航段外，考核失败只会让你处于朝廷监视之下，不会终结航程；最后一个航段失败仍会完成航程，只是得不到皇帝的嘉奖"}
• 在较早的考核中过关，可从三件玉制珍玩中择一，玉印 VII 及以上只有两件可选；最后一次过关则以声望嘉奖相赠
• 福缘与船只模块分属七条商路，十六件珍玩中也有十四件如此；集齐两件点亮商路的第一重加成，集齐三件点亮压轴加成，除非某位出身将其提前
• 百分比加成、折扣与削减，无论来自何处，都依次叠加，每次按当时的总额计算：先得20%再减20%，结果少4%，而非持平
• 玉印高悬于水域之上：每枚玉印叠加所有更低的玉印，并让名望所得增加一成；在同一档完成航程，便开启下一枚玉印
• 名望在此不带来启航资金：它开启航海宝鉴的书页与更多船长出身
• 大厅中的航海宝鉴记录你遇见的每一件珍玩、福缘、船只模块、港口、见闻与出身，以及最近五十段航程
• 每日航程是每天一次、由同一粒种子生长的航程，对所有船长一视同仁，可续不可重来
• 远洋港口可以共用一张海图：每位船长绘出同样的港口与见闻，而市场与订单各自独立
• 远洋航程不安排朝廷旨意；那些回合由朝廷考核接管

⚓ 船长出身：
• 扬帆之前选定：一份初始配置，外加一条贯穿整个航程的规矩
• 在港口中，每位船长在启航画面各自选择；独自航行则在「独自启航」对话框中选择
• ${ORIGINS.map(
        (o) =>
          `${o.nameZh ?? o.name}：${o.ruleZh ?? o.rule}${
            o.unlockLevel > 1 ? `（名望 ${o.unlockLevel}）` : ""
          }`,
      ).join("\n• ")}
`
    : ""
}
🚢 目标：
航行 ${cfg.rounds} 个回合，积累财富与声望！
${horizon ? "闯过各航段收尾的朝廷考核，走完全程。\n" : ""}${solo ? "你独自航行：没有易物，没有借款，终点也没有冠冕，只有你自己的纪录。\n" : ""}
📦 货物体系：
主材：麻布（3 至 6💰）、丝绸（6 至 10💰）、茶叶（10 至 14💰）
成品：麻衣（30 至 42💰）、布衣（50 至 65💰）、
绫罗绸缎（70 至 90💰）、香囊（95 至 120💰）

👥 匠人体系：
• 织女（每回合 8 金币）：制作麻衣或布衣
• 纺织大师（每回合 12 金币）：制作麻衣、布衣或绫罗绸缎
• 香囊师（每回合 20 金币）：制作香囊
${horizon ? horizonCharterCopyZh(cfg) : charterCopyZh(cfg)}
🧾 税制：
• 增值税：按成品利润的 5% 征收
• 所得税：按每回合净利润的 10% 征收，于回合结束时计征

🔮 牙行密语：
• 第一阶段：点击「牙行密语」打开窗口
• 花费 5 金币，买一则关于第二阶段需求的「密语」
• 已探明的内情将确保对应的订单出现
• 密语永远为真，也必定送达，各档水域皆然${cfg.brokerCorruption ? "\n• 此地牙行可能腐败：你仍会得到真实的密语，但方位会泄露，本回合的袭扰概率随之升高，事发时日志会有明言" : ""}
${
  solo
    ? ""
    : `
🤝 易物：
• 第一阶段刚结束、第二阶段尚未开启：与港内其他船长直接交易
• 挂出你有的与你想要的，任何人都能一键接下
• 报价不能拿同一种物品换它自己，两边数量都必须是至少一件的整数
• 报出的数量永远不能超过你现有的库存；挂出即被预留，撤回或无人问津时原样奉还
• 想让某位船长而不是手快的人接到你的报价？挂单时在「对象」下选中其名字：此单只有你们二人可见
`
}
🔧 船只模块：
• 第四阶段「船坞」：升级你的船只，开启船只模块槽位
• 抽取强力的船只模块，构筑独特的配合
• 更换船只模块，随机应变，应对眼前的航程！
• 抽取只会来自本航程已开放的档位；${laterTierNote}
• 已装备的船只模块不会再出现${horizon ? "，部分船只模块还要等名望翻到相应书页" : ""}
• 换一批免费，每回合限一次：只要还有没见过的船只模块，就优先给出刚才没有出现过的选择
• 抽取画面会写明确切的池子、每一道锁，以及其余内容何时到来

🧭 福缘抽取：
• 从本航程已开放的档位中，为下个回合挑选一项福缘
• 初始档有八种福缘；${laterTierNote}
• 「匠人灵感」要等你雇到匠人才会出现；「紧急钱庄」只有在你手头不足 ${EMERGENCY_LOAN_PURSE} 金币时才算常见
• 换一批要花 10 金币${horizon ? "，除非出身或玉印另有规定" : ""}，每回合限一次：只会给出刚才没有出现过的福缘
• 抽取画面会写明确切的池子、每一项条件，以及其余内容何时到来

🏴‍☠️ 海盗与护航：
• 第三阶段、下列账单之前：有 ${raidCopyZh(cfg)} 失去你随身的每一枚金币
• 花去现有金币的 ${escortPct(cfg)} 雇一支护航，便可确保平安通过
• 这一选择必须在该回合的袭扰判定之前做出
${horizon ? "• 敕令「水师钦差」会在其回合内关闭港口的护航\n" : ""}${mandates.length ? `\n📜 朝廷旨意：\n• 在第 ${mandates.join("、")} 回合，皇上钦点一笔报酬固定的大订单\n• 旨意订单是唯一免征增值税的订单\n• 港内每位船长分到同一份旨意，因此这是一场竞逐\n` : ""}${
    solo
      ? ""
      : `📣 码头传闻：
• 本段航程中，港内最先累计完成 ${WORD_ON_THE_DOCKS_THRESHOLD} 笔交易订单的船长，当场赢得 ${WORD_ON_THE_DOCKS_REWARD} 金币
• 这是与其他船长的竞逐，而非排定的事件：任何回合、任何船长都可能触发
• 一旦有人赢得，全港即刻知晓，与其他全港里程碑无异

🌊 潮讯：
• 当港内众人的声望之和越过 ${TIDEWATCH_SURGE_THRESHOLD}，港口便会察觉这队人马正热气腾腾
• 从下一次港口采购起，每位船长的采购板各多出一批货物，直至航程结束
• 这不会改变航程长短，也不会改变你见到的货物档次，只是市场更热闹一些
`
  }${
    solo
      ? ""
      : `
⚓ 同舟投资：
• 在船长侧栏的「费用」页可以找到：任何船长都能发起一桩同舟投资，设定金币目标与截止回合
• 港内任何人，包括发起者，都可以在截止之前随时投入金币
• 如期达成，投资便告成立：每位出资人都按出资比例，连本带利收回多出 ${Math.round((CONVOY_VENTURE_PAYOUT_MULTIPLIER - 1) * 100)}% 的金币
• 错过截止，投资失败：每位出资人只收回自己那份的 ${Math.round(CONVOY_VENTURE_FAILURE_REFUND_RATE * 100)}%，余下的就此沉没
• 出资是押上真金白银，赌整个港口能否成事，不是免费的顺水人情
• 一座港口每段航程只会成就一桩同舟投资：任何一桩成立的瞬间，其余开放的投资全部取消并如数退还，且直到下段航程之前不得再发起新的投资
• 截止回合永远不会落在航程的最后一回合：其后必定还留有一整个回合，好让你花掉到手的钱
• 任何单一位船长独自出资都不得超过目标的 ${Math.round(CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE * 100)}%：一桩同舟投资至少需要另一位船长凑齐其余部分，方能成立

🆘 救急：
• 付不出本回合的工钱或维护费？就在结算界面上向港口开口借款
• 任何金币足够的船长都能当场相借；钱立刻到你手里
• 在航程最后一回合结束前随时归还，否则会自动从你的资金中划出，交到债主手上
• 航程结束时仍未还清？欠款会在那时结清，航程以借贷违约收场，而不是在借钱的回合就了断
• 借出金币会提升你自己的声望，数额与借出的多少相称

🛡️ 担保：
• 港内每一笔未清的借款都摆在结算界面上，人人可见，不止借方与贷方
• 第三位船长可以为其担保：以自己的部分金币作保，为贷方兜底，落笔即入托管
• 只有借款真的违约时才会动用，且以所保数额为限；超出部分仍由贷方自行承担
• 借款如数归还，担保便无需动用：保金原样奉还，并因风险落空而获得少许声望奖励
• 每笔借款只有一位担保人；你不能为自己身为借方或贷方的借款担保
`
  }${
    horizon
      ? `
🧭 港口特质：
• 集市日：该港市场多出两批货物
• 船坞：船只升级费用便宜四分之一，船只模块抽取提供四个选项
• 会馆：以此为停靠港时雇得的匠人，一到手便是熟练匠
• 税关：牙行密语免费，所得税高出五个百分点
• 海盗水域：订单报酬多两成，海盗袭扰概率在各项减免之前高出十个百分点
• 庙宇：花些钱卸下一重负担，买下两件玉制珍玩之一，或两样都办，价格随航段递增

⚖️ 朝廷考核：
• 每个航段收尾一场，在第三阶段的工钱与维护之后核对
• 贡金：缴纳一定数额的金币
• 征课：作为交易板上的订单交货，在考核使所在、本航段最后停靠的港口等候；清掉那笔订单，便清掉了征课
• 功业：本回合内完成一定数量的交易订单，或在支付本回合工钱和维护费后仍持有一定数额的金币
• 每场考核都带来一道贯穿全回合的敕令：运费翻倍、增值税翻倍、市场少两批货物、禁止护航、丝绸订单报酬缩水，或整整一回合没有福缘
• ${legs.impoundOnFail ? "在这片水域，考核失败会扣押你的船只，航程当场终结" : `在这片水域，考核失败只会让你处于朝廷监视之下，不会终结航程：${watch?.descZh ?? watch?.desc ?? ""} 无力缴纳的贡金会在下一场考核时连同那次的要求一并追缴。最后一个航段例外：考核失败仍会完成航程，只是得不到皇帝的嘉奖。`}
• 状态面板与结算界面所示的要求与敕令，都已把朝廷监视与皇命恩诏计入其中

🏺 玉制珍玩：
• 在最后一次之前的考核中过关，可从呈上的珍玩中择一，玉印 VII 及以上只有两件可选；此后随船走完航程
• 赠礼是个人的，且所有呈上的珍玩在择定之后一并离场，一段航程之内不会重复同一组选项
• 你的「船只」页会列出随船的珍玩，并标出已经用去的那几件

🧵 商路：
• 共七条：织造、窑火、航运、牙行、南洋、匠坊、账房
• 每件已装配的船只模块与每件随身的珍玩，整个航程都计入；当回合的福缘只计到回合结束
• 集齐两件点亮第一重加成，集齐三件点亮压轴加成，除非某位出身将其提前
• 「船只」页会列出每条商路、件数，以及每个已点亮的门槛正在生效的加成
• 远洋的福缘与船只模块抽取，会倾向于你只差一件便能点亮的商路

👁️ 负担：
• ${watch?.descZh ?? watch?.desc ?? ""}
• ${owed?.descZh ?? owed?.desc ?? ""}「欠下人情」来自在海上接受了巡察使的援手。
• ${ill?.descZh ?? ill?.desc ?? ""}「名声不佳」来自海上那段收场惨淡的故事。

📜 见闻：
• 有些海图卡片带着见闻标记；选择那个港口，便会展开一段只有一次真正选择的短故事
• 每个选择都以平实的语言列明得失，概率的措辞取自掷骰真正使用的权重
• 见闻未作答之前，扬帆按钮不会开启；尘埃落定的卡片会在海图上留到本回合结束
• 结局可能奉上金币或货物，也可能让你失去其中一样；可能雇得熟练匠人，赠你玉制珍玩，落下一重负担，或卸下一重负担
`
      : ""
  }
船长传承：
• 每段航程的最终声望，不论胜负，都会在航程结束的那一刻化作你账号上的名望经验
• 名望是永久的：它经得起重开，并伴你走进此后在任何港口出发的每一段航程，不像金币、货物与船只等级
• ${horizon ? "在远洋航程中，名望不带来启航资金：它开启航海宝鉴的书页与更多船长出身。玉印须逐枚通过方能开启" : "名望每升一级，下一段全新航程启航时都会多得少许金币，至多 +60"}
• ${solo ? "独自航行无人称霸，但你的声望与名望仍会如实记录" : "在顺利完成航程的船长之中，声望最高者加冕海上霸主"}
• 随时可从大厅查看你当前的名望等级、称号与海上霸主的冠冕数

🌊 回合阶段：
${horizon ? "0. 海图：选定本回合的停靠港；其特质贯穿全回合，若有见闻，须在扬帆之前作答\n" : ""}福缘抽取：为本回合挑选一项福缘
1. 港口采购：在港口购买主材（以及牙行密语）
${solo ? "" : "   ↳ 随后开启易物窗口，在匠人管理之前\n"}匠人管理：雇佣匠人并指派下回合的生产活计
2. 交易阶段：完成订单
3. 结算：海盗可能先行出手，随后工钱与维护到期${solo ? "" : "（不够就开口借款）"}${horizon ? "\n   ↳ 航段收尾的回合，朝廷考核紧随其后核对" : ""}
4. 船坞：改良船只并装配船只模块

⌨️ 快捷键：
• Ctrl+S：保存航程
• Ctrl+N：下一阶段
• Ctrl+R：重新开始（仅限房主）
• F1：航海指南

⚓ 一路顺风，利市百倍！`;
}

export function tipsText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): string {
  if (locale === "zh") return tipsTextZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  return `⚓ Avoiding Bankruptcy Strategies:

💰 Financial Management:
1. Always maintain reserve funds for expenses
2. Maintenance + Wages are fixed round costs
3. Calculate total expenditure before buying

👥 Artisan Management:
${WORKER_TYPES.filter(
  (w) => w.tier === 0 || tierOpensOn({ difficulty, mode }, w.tier) !== null,
)
  .map((w, i) => `${i + 1}. ${w.label} Wage: ${w.wage} Gold / Round`)
  .join("\n")}
• Hire only as needed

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
11. The Almanac rewards variety: content only marks its page the first time it is offered, so a voyage that drafts and charts widely fills the book faster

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
    : `🔄 Barter Strategy:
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

// [BILINGUAL] The strategy tips in Chinese, section for section against the
// English one above.
function tipsTextZh(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  return `⚓ 免于破产的要诀：

💰 银钱打理：
1. 始终为开销留一笔预备金
2. 维护费加工钱，是每回合固定的支出
3. 采购之前，先把总开销算清

👥 匠人打理：
${WORKER_TYPES.filter(
  (w) => w.tier === 0 || tierOpensOn({ difficulty, mode }, w.tier) !== null,
)
  .map((w, i) => `${i + 1}. ${w.labelZh}工钱：每回合 ${w.wage} 金币`)
  .join("\n")}
• 需多少雇多少

🔮 牙行密语之策：
1. 手头有余钱时，早些买下密语
2. 囤住揭晓的货物，锁定第二阶段的利润
3. 在打探消息与其他投资之间留有余地

🛒 采购之策：
1. 先为维护费与工钱留足本钱
2. 挑选物有所值的货物
3. 优先考虑港口特产与已揭晓的内情
${
  horizon
    ? `
🧭 海图之策：
1. 先把整个航段读完：每张卡片都写明下一站，本回合的市场能提前两回合筹划
2. 集市日最适合手头有钱可花的回合，船坞最适合正该升级的回合
3. 会馆让一次寻常的雇佣直接得到熟练匠人，不妨在那一回合添一位新匠人
4. 税关在结算时抽税更重，趁早用掉它免费的密语，并为多出的税留好余钱
5. 庙宇是难关当前卸下负担最稳妥的途径；它的价格随航段上涨，需要就趁早
6. 海盗水域利害兼有：船舱带着金币时，若订单没有着落，切勿驶入
7. 见闻里写概率的词，就是掷骰真正使用的权重。若某个选择可能在考核之前落下「欠下人情」，请把它押上的分量与眼前将到期的要求放在一起掂量
8. 当庙宇路远，或香火钱超出钱袋时，一则能卸下负担的见闻就值得一停。「名声不佳」会悄悄压薄每一笔订单，直到其中一重负担卸下为止
9. 一枚玉印会贯穿整个航程，所有更低的玉印也一直生效，选择之前请把整套叠加与名望加成放在一起掂量
10. 每日航程只有一次机会。花出第一枚金币之前，先在大厅卡片上读一读它的首场考核与敕令
11. 航海宝鉴乐见你的足迹广博：每样内容只在初次呈上时留下印记，所以抽取与绘图都放得开的航程，能更快填满书卷

⚖️ 考核之策：
1. 下一场考核与它的敕令始终写在状态面板上。为本回合采购之前，先读一遍
2. 从航段最后一回合起就备好贡金，而不是把它花在最后一船货上
3. 完成订单的功业要求在本回合内交付，所以在它开场之前就要备好足够的货。持有金币的功业要求你把钱留住，而不是交出去
4. 征课是交易板上的一笔真订单：把它当作本回合的第一笔交付，并记住它免征增值税
5. 当敕令让运费或增值税翻倍时，宁可做少而大的订单，也不要做许多零碎的小单
6. 朝廷监视之下仍可航行，但下一次要求会更重。请留有余地地过关，不要押上最后一枚金币
`
    : ""
}${
    solo
      ? `
🧭 独自航行之策：
1. 没有港口可以借钱，所以手头的金币至少要比将到的账单多出 30 金币
2. 也没有易物：按自己订单板的需要采购，不要指望日后能换
3. 独自航行无人称霸，但声望与名望仍会如实记录
`
      : ""
  }
${
  solo
    ? ""
    : `🔄 易物之策：
1. 用多余的主材换你真正短缺的那一种
2. 一笔薄利的金币报价，往往比等下一回合的市场更快拿到想要的货
3. 若你更想自己留住那份材料，就撤回久无人接的报价

`
}🤝 交易之策：
1. 优先完成利润最高的订单
2. 把运费对利润的影响计入盘算
3. 成品订单利润丰厚，但要缴纳增值税

⚠️ 风险控制：
1. 算清每回合的固定开销：维护费加工钱
2. 让资金稳稳高于固定开销
3. 避免扩张过快，拖垮周转

🏴‍☠️ 海盗与护航：
1. 护航费随你身上的金币上涨，所以恰在你最拮据、风险也最小的时候，它最便宜
2. 当你携带的金币足够多，一旦失去便伤筋动骨时，雇一支护航
3. 本就没什么可失的时候，不雇护航也是合理的赌注
${
  solo
    ? ""
    : `
🆘 借款与放贷：
1. 还得起就尽早还，别等第 ${cfg.rounds} 回合被自动扣除
2. 放贷会提升你自己的声望，所以帮一位显然还得上的船长，很少是坏买卖
3. 留意你一路借出去了多少：在真正收回之前，那仍是你的金币

🛡️ 担保之策：
1. 只为那种你自己也愿意借出金币的借款担保：你担着同样的风险，却拿不到贷方那份全额声望
2. 只押上你赔得起的数额，与直接放贷是同一道理
3. 为一位显然就要翻身的船长担保，比为航程将尽、回天乏术的一笔晚贷担保更稳妥
`
}
💾 常按 Ctrl+S 保存航程！`;
}
