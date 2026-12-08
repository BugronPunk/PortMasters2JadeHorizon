// =====================================================================
// [HORIZON 08] Jade Seals: the eight escalating hardships a captain can
// choose to sail under (see docs/HORIZON_PLAN.md). A seal is a whole voyage
// setting, one value for the room, and every lower seal still applies: Seal
// III carries the maintenance, the higher demand, and the thinner order board
// of the two before it. Each seal adds ten percent to the Renown the voyage
// pays out, and completing one unlocks the next for that difficulty tier.
//
// This module owns both the catalogue the pickers read and the effect
// getters the engine calls, so a seal's rule is written once. The engine
// never reads a seal number directly; it asks these helpers, which keeps a
// future rebalance to one file.
// =====================================================================

export const MAX_SEAL = 8;

export type Seal = {
  level: number;
  name: string;
  nameZh?: string; // [BILINGUAL]
  icon: string;
  // The one line shown on the seal picker, in plain words.
  rule: string;
  ruleZh?: string; // [BILINGUAL]
  // What this seal adds on top of every seal below it. The engine applies
  // these as a stack, not as an isolated mode.
  effect: string;
  effectZh?: string; // [BILINGUAL]
};

export const SEALS: readonly Seal[] = [
  {
    level: 1,
    name: "The Emperor's Due",
    nameZh: "天子加赋",
    icon: "🪙",
    rule: "Maintenance costs 3 more Gold every round.",
    ruleZh: "每回合维护费额外增加3金币。",
    effect: "+3 Maintenance",
    effectZh: "维护+3",
  },
  {
    level: 2,
    name: "Higher Tribute",
    nameZh: "加重贡赋",
    icon: "📜",
    rule: "Imperial demands rise by fifteen percent.",
    ruleZh: "朝廷考核要求提升15%。",
    effect: "+15% demand",
    effectZh: "考核+15%",
  },
  {
    level: 3,
    name: "The Thin Ledger",
    nameZh: "商路萧条",
    icon: "📉",
    rule: "One fewer trade order is dealt each round.",
    ruleZh: "每回合少发一张交易订单。",
    effect: "One fewer order",
    effectZh: "订单少一张",
  },
  {
    level: 4,
    name: "A Costly Whim",
    nameZh: "福缘有价",
    icon: "🎲",
    rule: "A boon reroll costs 20 Gold.",
    ruleZh: "重选福缘须付20金币。",
    effect: "Reroll costs 20",
    effectZh: "重选费20",
  },
  {
    level: 5,
    name: "Restless Waters",
    nameZh: "海贼横行",
    icon: "🌊",
    rule: "Pirate raids are five points more likely before other raid reductions.",
    ruleZh: "海盗袭扰概率在各项减免之前提高5个百分点。",
    effect: "+5 raid odds",
    effectZh: "袭扰+5点",
  },
  {
    level: 6,
    name: "The Lean Purse",
    nameZh: "囊中羞涩",
    icon: "👛",
    rule: "Every voyage starts with 20 Gold less.",
    ruleZh: "每次出航少携20金币。",
    effect: "20 starting Gold less",
    effectZh: "起始金币少20",
  },
  {
    level: 7,
    name: "The Narrow Choice",
    nameZh: "择之两难",
    icon: "🏺",
    rule: "Curio offers show two choices instead of three.",
    ruleZh: "玉制珍玩抽选只给两个选项。",
    effect: "Two curios offered",
    effectZh: "玉制珍玩选项减一",
  },
  {
    level: 8,
    name: "Twice Woken",
    nameZh: "海寇再袭",
    icon: "🏴‍☠️",
    rule: "Pirates may strike twice in the final leg.",
    ruleZh: "最后一段航段海盗可能发动两次袭扰。",
    effect: "Second raid in the last leg",
    effectZh: "末段双重袭扰",
  },
];

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

// The numeral shown on badges and pickers: 0 for no seal, I through VIII.
export function sealRoman(level: number): string {
  return ROMAN[normalizeSeal(level)] || "0";
}

export function normalizeSeal(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_SEAL, Math.floor(value)));
}

export function sealByLevel(level: number): Seal | null {
  return SEALS.find((s) => s.level === normalizeSeal(level)) ?? null;
}

export function sealName(level: number): string {
  if (normalizeSeal(level) === 0) return "No Seal";
  return sealByLevel(level)?.name ?? "No Seal";
}

// Every seal below and including this one is in force. The getters below
// spell each effect out one at a time so the engine can call only the ones a
// given system cares about.
export const sealMaintenanceSurcharge = (seal: number) =>
  normalizeSeal(seal) >= 1 ? 3 : 0;

export const sealDemandMultiplier = (seal: number) =>
  normalizeSeal(seal) >= 2 ? 1.15 : 1;

export const sealOrderPenalty = (seal: number) =>
  normalizeSeal(seal) >= 3 ? 1 : 0;

export const sealBoonRerollCost = (seal: number) =>
  normalizeSeal(seal) >= 4 ? 20 : 0;

export const sealRaidBonus = (seal: number) =>
  normalizeSeal(seal) >= 5 ? 0.05 : 0;

export const sealStartingGoldPenalty = (seal: number) =>
  normalizeSeal(seal) >= 6 ? 20 : 0;

export const sealCurioOfferSize = (seal: number) =>
  normalizeSeal(seal) >= 7 ? 2 : 3;

export const sealDoubleFinalRaid = (seal: number) => normalizeSeal(seal) >= 8;

// Each seal raises the voyage's Renown payout by ten percent, stacking, so
// Seal VIII pays eighty percent more than an unsealed run.
export const sealRenownMultiplier = (seal: number) =>
  1 + normalizeSeal(seal) * 0.1;

// The highest seal a captain may choose, given the highest one they have
// already completed on this difficulty tier. No completed voyage means Seal
// I is open and nothing above it is; every completed seal opens the next.
export function highestSealUnlocked(highestCompleted: number): number {
  return Math.min(MAX_SEAL, normalizeSeal(highestCompleted) + 1);
}
