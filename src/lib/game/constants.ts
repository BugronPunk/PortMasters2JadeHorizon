// =====================================================================
// PortMasters 2: Jade Horizon
// Game constants. Balance, descriptions, and overall wording come from the
// original PortMasters build this project branches from, with the fixes and
// small clarity edits made since. The project's own name is updated wherever
// it appears in the text (see README.md).
// =====================================================================

import { difficultyConfig } from "./difficulty";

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
  Gold: "#94712E",
  Hemp: "#7A6A4C",
  Silk: "#A8452F",
  Tea: "#4B7A46",
  "Linen Clothes": "#A0672F",
  "Cotton Clothes": "#48708F",
  Brocade: "#7C4A73",
  Sachet: "#B0577A",
  "Porcelain Clay": "#66808F",
  "Copper Ore": "#A0602F",
  "Celadon Ware": "#4C8577",
  "Bronze Mirror": "#7D6A44",
  Spices: "#AE5426",
  Pearls: "#72838D",
  "Foreign Balm": "#9A7145",
  "Pearl String": "#7F6FA3",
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
// every common form of color vision deficiency. The seven founding goods share
// nearly every order, so each two of them are held apart by measure in
// scripts/tests/unit.preferences.ts. Selecting it changes
// nothing about game rules, balance, or what any other captain sees, only
// how one captain's own client renders a color already being shown to
// them anyway. A captain turns it on in Settings (src/lib/preferences.ts).
export const COLORS_COLORBLIND_SAFE: Record<string, string> = {
  Gold: "#E8A33D",
  Hemp: "#7A5430",
  Silk: "#CC79A7",
  Tea: "#00936A",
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
  "Dengzhou Port",
] as const;
export const PORTS_TIER1 = [
  "Fuzhou Port",
  "Goryeo Port",
  "Hakata Port",
] as const;
export const PORTS_TIER2 = [
  "Srivijaya Port",
  "Dashi Port",
  "Calicut Port",
  "Hormuz Port",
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

// The goods English counts one by one, as [one, many]. Every other good is a
// mass noun ("2 Silk", "3 Celadon Ware") and reads the same at any count.
export const COUNTED_GOODS: Record<string, readonly [string, string]> = {
  Pearls: ["Pearl", "Pearls"],
  Spices: ["Spice", "Spices"],
  Sachet: ["Sachet", "Sachets"],
  "Bronze Mirror": ["Bronze Mirror", "Bronze Mirrors"],
  "Pearl String": ["Pearl String", "Pearl Strings"],
};

// The English name of a good as it reads after a count.
export function countedGood(item: string, count: number): string {
  return COUNTED_GOODS[item]?.[count === 1 ? 0 : 1] ?? item;
}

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
  "Dengzhou Port": "登州港",
  "Hakata Port": "博多港",
  "Hormuz Port": "忽鲁谟斯港",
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
    ports: ["Quanzhou Port", "Ningbo Port", "Xiamen Port", "Dengzhou Port"],
    basePrice: [3, 6],
  },
  Silk: {
    ports: ["Hangzhou Port", "Yangzhou Port", "Xiamen Port", "Dengzhou Port"],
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
    ports: ["Guangzhou Port", "Goryeo Port", "Hakata Port"],
    basePrice: [10, 15],
  },
  Spices: {
    ports: ["Srivijaya Port", "Dashi Port", "Calicut Port", "Hormuz Port"],
    basePrice: [14, 20],
  },
  Pearls: {
    ports: [
      "Guangzhou Port",
      "Srivijaya Port",
      "Calicut Port",
      "Hakata Port",
      "Hormuz Port",
    ],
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
    icon: "🧷",
    wage: 8,
    tier: 0,
  },
  {
    id: "master",
    label: "Master Weaver",
    labelZh: "纺织大师",
    plural: "Master Weavers",
    pluralZh: "纺织大师",
    icon: "✂️",
    wage: 12,
    tier: 0,
  },
  {
    id: "sachet_maker",
    label: "Sachet Maker",
    labelZh: "香囊师",
    plural: "Sachet Makers",
    pluralZh: "香囊师",
    icon: "💐",
    wage: 20,
    tier: 0,
  },
  {
    id: "coppersmith",
    label: "Coppersmith",
    labelZh: "铜匠",
    plural: "Coppersmiths",
    pluralZh: "铜匠",
    icon: "⚒️",
    wage: 12,
    tier: 1,
  },
  {
    id: "potter",
    label: "Potter",
    labelZh: "陶匠",
    plural: "Potters",
    pluralZh: "陶匠",
    icon: "⚱️",
    wage: 14,
    tier: 1,
  },
  {
    id: "perfumer",
    label: "Perfumer",
    labelZh: "香料师",
    plural: "Perfumers",
    pluralZh: "香料师",
    icon: "⚗️",
    wage: 18,
    tier: 2,
  },
  {
    id: "jeweler",
    label: "Jeweler",
    labelZh: "珠宝匠",
    plural: "Jewelers",
    pluralZh: "珠宝匠",
    icon: "💍",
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
// On the two longer tiers this passes 100, the Successful Merchant rating.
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

type TradeLine = {
  id: TradeLineId;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  light: string;
  lightZh?: string; // [BILINGUAL]
  capstone: string;
  capstoneZh?: string; // [BILINGUAL]
  // The accent a lit badge wears, one per line (see styles/surfaces.css).
  tone: "rose" | "amber" | "tide" | "violet" | "teal" | "gold" | "jade";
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
    tone: "rose",
  },
  {
    id: "kiln",
    name: "Kiln",
    nameZh: "窑火",
    icon: "♨️",
    light: "Porcelain Clay and Copper Ore cost 1 Gold less per unit.",
    lightZh: "瓷土与铜矿每件便宜1金币。",
    capstone: "Celadon Ware and Bronze Mirror orders pay 15% more.",
    capstoneZh: "青瓷器与紫铜镜订单报酬提高15%。",
    tone: "amber",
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
    tone: "tide",
  },
  {
    id: "broker",
    name: "Broker",
    nameZh: "牙行",
    icon: "🪭",
    light: "Broker rumors cost 2 Gold less.",
    lightZh: "牙行密语便宜2金币。",
    capstone: "Orders backed by a revealed tip pay 15% more.",
    capstoneZh: "由密语保底的订单报酬提高15%。",
    tone: "violet",
  },
  {
    id: "southern_seas",
    name: "Southern Seas",
    nameZh: "南洋",
    icon: "🏝️",
    light: "Raid odds are 10% lower.",
    lightZh: "海盗袭扰概率降低10%。",
    capstone: "Foreign Balm and Pearl String orders pay 15% more.",
    capstoneZh: "蕃香脂与珠链订单报酬提高15%。",
    tone: "teal",
  },
  {
    id: "crew",
    name: "Crew",
    nameZh: "匠坊",
    icon: "🧤",
    light: "Wages are 10% lower.",
    lightZh: "匠人工钱降低10%。",
    capstone: "Every working artisan makes one extra item each round.",
    capstoneZh: "每位在岗匠人每回合额外多产1件。",
    tone: "gold",
  },
  {
    id: "ledger",
    name: "Ledger",
    nameZh: "账房",
    icon: "📚",
    light: "Income tax is 2 points lower.",
    lightZh: "所得税降低2个百分点。",
    capstone: "VAT is halved.",
    capstoneZh: "增值税减半。",
    tone: "jade",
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
  | "pilgrim"
  | "star_reader"
  | "dragon_debtor"
  | "wind_keeper"
  | "exiled_minister"
  | "fallen_prince"
  | "uncrowned_emperor";

export type Origin = {
  id: OriginId;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  loadout: string;
  loadoutZh?: string; // [BILINGUAL]
  rule: string;
  ruleZh?: string; // [BILINGUAL]
  // The rule in a Fleet Voyage, where the Assessment is the whole fleet's,
  // for the origins it reads differently for.
  fleetRule?: string;
  fleetRuleZh?: string; // [BILINGUAL]
  unlockLevel: number;
};

export const ORIGINS: Origin[] = [
  {
    id: "free_trader",
    name: "The Free Trader",
    nameZh: "自由商人",
    icon: "🧳",
    loadout: "The standard start",
    loadoutZh: "标准起始",
    rule: "The first boon swap each leg is free, unless a Jade Seal sets a price.",
    ruleZh: "每个航段第一次更换福缘免费，除非玉印另有定价。",
    unlockLevel: 1,
  },
  {
    id: "silk_heiress",
    name: "The Silk Heiress",
    nameZh: "丝绸世家",
    icon: "🎀",
    loadout: "A skilled Master Weaver, 6 extra Silk, 30 Gold less",
    loadoutZh: "一位熟练纺织大师，多6匹丝绸，少30金币",
    rule: "Loom line bonuses need one fewer piece.",
    ruleZh: "织造商路所需件数减一。",
    unlockLevel: 1,
  },
  {
    id: "shipwrights_daughter",
    name: "The Shipwright's Daughter",
    nameZh: "船匠之后",
    icon: "📐",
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
    icon: "🗝️",
    loadout: "Ship level 1 with Smuggler's Hold installed",
    loadoutZh: "船只1级且装有走私暗舱",
    rule: "Raid odds are 5 points higher before reductions, and rumors cost 1 Gold.",
    ruleZh: "海盗袭扰概率在各项减免之前高出5个百分点，密语只要1金币。",
    unlockLevel: 4,
  },
  {
    id: "imperial_clerk",
    name: "The Imperial Clerk",
    nameZh: "朝廷书吏",
    icon: "✒️",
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
    icon: "🪷",
    loadout: "A Jade Curio chosen from two, 30 Gold less",
    loadoutZh: "从两件玉制珍玩中选一件，少30金币",
    rule: "Tidings show exact odds, and Temples shed Burdens for free.",
    ruleZh: "见闻显示精确概率，庙宇卸下负担免费。",
    unlockLevel: 8,
  },
  {
    id: "star_reader",
    name: "The Star Reader",
    nameZh: "观星客",
    icon: "🌌",
    loadout: "20 extra Gold",
    loadoutZh: "多20金币",
    rule: "Sail to any port in the next column of the Sea Chart, even if no route leads there.",
    ruleZh: "可驶向海图下一列的任意港口，无论是否有航线相通。",
    unlockLevel: 10,
  },
  {
    id: "dragon_debtor",
    name: "The Dragon King's Debtor",
    nameZh: "龙王债客",
    icon: "🐉",
    loadout: "100 extra Gold",
    loadoutZh: "多100金币",
    rule: "The Dragon King collects 50 Gold at every Assessment, on top of its demand.",
    ruleZh: "每次朝廷考核，龙王都会在考核要求之外另收50金币。",
    fleetRule:
      "The Dragon King collects 50 Gold at every Assessment, added to your share of the Fleet Tribute.",
    fleetRuleZh: "每次朝廷考核，龙王都会另收50金币，计入你在船队贡金中的份额。",
    unlockLevel: 12,
  },
  {
    id: "wind_keeper",
    name: "The Wind Keeper",
    nameZh: "守风人",
    icon: "🎐",
    loadout: "20 Gold less",
    loadoutZh: "少20金币",
    rule: "Each boon lasts two rounds, so two can blow at once, but your ship can never pass level 2.",
    ruleZh:
      "每份福缘持续两个回合，因此可有两份同时生效，但船只最高只能升至2级。",
    unlockLevel: 14,
  },
  {
    id: "exiled_minister",
    name: "The Exiled Minister",
    nameZh: "贬谪重臣",
    icon: "🍂",
    loadout: "All three Burdens",
    loadoutZh: "背负全部三重负担",
    rule: "Each Burden you carry makes orders pay 10% more, and only a Temple or a Tiding can lift one.",
    ruleZh:
      "每背负一重负担，订单报酬便提高10%。负担只有庙宇祈福或见闻才能解除。",
    unlockLevel: 16,
  },
  {
    id: "fallen_prince",
    name: "The Fallen Prince",
    nameZh: "落难王孙",
    icon: "🥀",
    loadout: "Four random Jade Curios",
    loadoutZh: "随机四件玉制珍玩",
    rule: "Each Assessment you pass takes one of your curios instead of offering a new one.",
    ruleZh: "每通过一次朝廷考核，便要交出一件珍玩，而非获赠新的一件。",
    unlockLevel: 18,
  },
  {
    id: "uncrowned_emperor",
    name: "The Uncrowned Emperor",
    nameZh: "无冕之君",
    icon: "🪑",
    loadout: "30 extra Gold",
    loadoutZh: "多30金币",
    rule: "Choose each Assessment's demand from two, and Edicts never bind you, but demands are 25% higher.",
    ruleZh: "每次朝廷考核的要求由你二选一，敕令对你无效，但考核要求提高25%。",
    fleetRule:
      "Edicts never bind you. The Fleet Tribute leaves no demand to choose, so yours is not raised.",
    fleetRuleZh:
      "敕令对你无效。船队贡金没有可选的要求，因此你的份额也不会提高。",
    unlockLevel: 20,
  },
];

export function originById(id: OriginId): Origin {
  return ORIGINS.find((o) => o.id === id)!;
}

// The whole card in a line or two: what the captain starts with, then the
// rule. How it reads in a Fleet Voyage is left to the Fleet guide, since a
// server may have Fleet switched off.
export function originSummary(o: Origin, locale: "en" | "zh" = "en"): string {
  return locale === "zh"
    ? `${o.loadoutZh ?? o.loadout}。${o.ruleZh ?? o.rule}`
    : `${o.loadout}. ${o.rule}`;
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
    icon: "🐬",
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
    icon: "💵",
    desc: "Gain 40 Gold immediately. No strings attached.",
    descZh: "立即获得40金币，无需偿还。",
    line: "ledger",
    modifiers: { instant_gold: 40 },
  },
  {
    id: "tax_shelter",
    name: "Tax Shelter",
    nameZh: "免税恩令",
    icon: "⛱️",
    desc: "Income tax rate is 5% this round, before port and Trade Line modifiers.",
    descZh: "本回合所得税率降至5%，港口与商路加成另算。",
    line: "ledger",
    modifiers: { income_tax_override: 0.05 },
  },
  {
    id: "hemp_monopoly",
    name: "Hemp Monopoly",
    nameZh: "麻布专营",
    icon: "🪢",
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
  {
    id: "borrowed_arrows",
    name: "Borrowed Arrows",
    nameZh: "草船借箭",
    icon: "🏹",
    desc: "Straw decoys line the rail. If pirates raid you this round, they take nothing, and the arrows they leave behind sell for 40 Gold.",
    descZh:
      "船舷立满草人。本回合若遭海盗袭扰，分文不失，拔下的箭还能卖得40金币。",
    line: "southern_seas",
    modifiers: { raid_decoy_gold: 40 },
  },
  {
    id: "borrowed_east_wind",
    name: "Borrowed East Wind",
    nameZh: "巧借东风",
    icon: "💨",
    desc: "Each order you complete takes 5 Gold off the freight of every later order this round, even below the freight minimum.",
    descZh:
      "本回合每完成一笔订单，其后每笔订单的运费便再减5金币，可低于运费下限。",
    line: "freight",
    modifiers: { transport_chain_discount: 5 },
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
    icon: "🏭",
    desc: "Celadon Ware & Bronze Mirror orders pay 15% more this round.",
    descZh: "本回合青瓷器与紫铜镜订单报酬提高15%。",
    line: "kiln",
    modifiers: { charter_order_bonus: 0.15 },
  },
  {
    id: "frontier_tariff_relief",
    name: "Frontier Tariff Relief",
    nameZh: "拓商减负",
    icon: "⛰️",
    desc: "VAT on finished goods is halved this round.",
    descZh: "本回合成品订单的增值税减半。",
    line: "ledger",
    modifiers: { vat_discount: 0.5 },
  },
  {
    id: "kiln_transmutation",
    name: "Kiln Transmutation",
    nameZh: "窑变",
    icon: "🌈",
    desc: "The fire decides. Each batch of Celadon Ware or Bronze Mirrors finished this round has an even chance to come out double.",
    descZh:
      "入窑一色，出窑万彩。本回合每批完工的青瓷器或紫铜镜有五成机会数量翻倍。",
    line: "kiln",
    modifiers: { kiln_double_chance: 0.5 },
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
    desc: "Escort cost and raid odds are both halved this round.",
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
  {
    id: "moonlit_auction",
    name: "Moonlit Auction",
    nameZh: "月下竞宝",
    icon: "🌕",
    desc: "The highest priced order on this round's board pays 20% more.",
    descZh: "本回合交易板上标价最高的订单报酬提高20%。",
    line: "broker",
    modifiers: { top_order_bonus: 0.2 },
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
    icon: "🛢️",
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
    icon: "🪚",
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
    icon: "🐪",
    desc: "Orders carrying Silk, Cotton Clothes, Brocade or Sachet ship free and pay 20% more.",
    descZh: "载有丝绸、布衣、绫罗绸缎或香囊的订单免运费，且报酬提高20%。",
    line: "loom",
  },
  {
    id: "brokers_network",
    name: "Broker's Network",
    nameZh: "牙行网络",
    icon: "🕸️",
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
  {
    id: "mulberry_deck",
    name: "Mulberry Deck",
    nameZh: "桑蚕甲板",
    icon: "🐛",
    desc: "Silkworms spin aboard. Each Settlement brings 1 Silk, and 1 more for every 4 Silk in your hold, up to 3 in all.",
    descZh:
      "船上养蚕吐丝。每次结算得1件丝绸，舱中每有4件丝绸再多得1件，至多共3件。",
    line: "loom",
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
    icon: "🪵",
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
  {
    id: "family_quarters",
    name: "Family Quarters",
    nameZh: "家眷舱",
    icon: "🏡",
    desc: "Every artisan's wage is 1 Gold lower for each different trade in your crew, up to 4 Gold.",
    descZh:
      "船上每有一种不同行当的匠人，每位匠人的工钱便少1金币，至多少4金币。",
    line: "crew",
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
    desc: "Raid odds are 30% lower.",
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
  {
    id: "watertight_bulkheads",
    name: "Watertight Bulkheads",
    nameZh: "水密隔舱",
    icon: "🗄️",
    desc: "The hold is built in sealed compartments, so a pirate raid takes only half your Gold.",
    descZh: "船舱以隔板分作数间，海盗来袭只能夺走你一半的金币。",
    line: "freight",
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
type CurioLine = TradeLineId;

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
    icon: "🖌️",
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
    icon: "🪧",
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
  // The seven below open one at a time through the higher Renown levels, in
  // this order (see curioUnlockLevel in ./almanac).
  {
    id: "hundred_patch_robe",
    name: "Hundred Patch Robe",
    nameZh: "百衲衣",
    icon: "🥋",
    desc: "Linen Clothes and Cotton Clothes orders pay 25% more.",
    descZh: "麻衣与布衣订单报酬提高25%。",
    line: "loom",
    tier: 0,
  },
  {
    id: "empty_gourd",
    name: "Empty Gourd",
    nameZh: "空葫芦",
    icon: "🫙",
    desc: "An order that uses the last of any good in your hold pays 10% more.",
    descZh: "交付时恰好用尽舱中某样货物的订单，报酬提高10%。",
    line: "ledger",
    tier: 0,
  },
  {
    id: "twin_carp_casket",
    name: "Twin Carp Casket",
    nameZh: "双鲤信匣",
    icon: "🐟",
    desc: "Every Tiding you answer also brings 12 Gold.",
    descZh: "每回应一则见闻，另得12金币。",
    line: "broker",
    tier: 0,
  },
  {
    id: "cricket_cage",
    name: "Cricket Cage",
    nameZh: "金丝蟋蟀笼",
    icon: "🦗",
    desc: "Its song keeps the watch awake. Each round you sail without an escort and no raid comes, gain 8 Gold.",
    descZh: "虫鸣伴更，守夜不眠。每回合未雇护航而平安无事，便得8金币。",
    line: "southern_seas",
    tier: 0,
  },
  {
    id: "incense_clock",
    name: "Incense Clock",
    nameZh: "香篆时钟",
    icon: "🕰️",
    desc: "Every boon draft offers four boons instead of three.",
    descZh: "每次福缘抽取由三选一变为四选一。",
    line: "crew",
    tier: 0,
  },
  {
    id: "chicken_cup",
    name: "Chicken Cup",
    nameZh: "斗彩鸡缸杯",
    icon: "🐓",
    desc: "Every Celadon Ware or Bronze Mirror order earns 12 extra Reputation.",
    descZh: "每完成一笔青瓷器或紫铜镜订单，额外获得12声望。",
    line: "kiln",
    tier: 1,
  },
  {
    id: "lubans_rule",
    name: "Luban's Rule",
    nameZh: "鲁班尺",
    icon: "📏",
    desc: "Your ship carries one module more than its level.",
    descZh: "船只可比等级多装一件模块。",
    line: "freight",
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
    icon: "🖋️",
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
    icon: "🪖",
    desc: "No escort can be hired this round.",
    descZh: "本回合不得雇佣护航。",
  },
  {
    id: "silk_censor",
    name: "The Silk Censor",
    nameZh: "丝绸御史",
    icon: "🧣",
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
    icon: "🪝",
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
  { minScore: 0, icon: "🐣", label: "Novice Merchant", labelZh: "新手商人" },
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
// scheduled Emperor's Mandates (see difficulty.ts) rather than replacing them:
// whichever captain is first in the harbor to complete this many trade orders
// across the whole voyage (cumulative, not per round, see GameState.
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
// free favor with no downside. See src/server/realtime/ventures.ts for where a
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
