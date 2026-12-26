export const MAX_SEAL = 8;

type Seal = {
  level: number;
  name: string;
  nameZh: string;
  icon: string;
  rule: string;
  ruleZh: string;
  effect: string;
  effectZh: string;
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
    nameZh: "加重贡金",
    icon: "🧧",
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
    rule: "The base price of a Boon swap is 20 Gold.",
    ruleZh: "更换福缘的基础费用为20金币。",
    effect: "Swap costs 20",
    effectZh: "更换费20",
  },
  {
    level: 5,
    name: "Restless Waters",
    nameZh: "海贼横行",
    icon: "🌀",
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
    icon: "🚪",
    rule: "Passing an Assessment offers up to two Jade Curios instead of three.",
    ruleZh: "通过考核后的玉制珍玩抽选由三选一改为最多二选一。",
    effect: "Two curios offered",
    effectZh: "玉制珍玩选项减一",
  },
  {
    level: 8,
    name: "Twice Woken",
    nameZh: "海寇再袭",
    icon: "🔔",
    rule: "In each round of the final leg, pirates search again if they miss you. They can raid you only once per round.",
    ruleZh:
      "最后一个航段的每回合，海盗若首次未发现你，会再次搜寻。每回合最多遭袭一次。",
    effect: "Second search after a miss in the final leg",
    effectZh: "末段未发现时再次搜寻",
  },
];

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export function sealRoman(level: number): string {
  return ROMAN[normalizeSeal(level)] || "0";
}

export function normalizeSeal(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_SEAL, Math.floor(value)));
}

export function sealByLevel(level: number): Seal | null {
  return SEALS[normalizeSeal(level) - 1] ?? null;
}

export function sealName(level: number): string {
  return sealByLevel(level)?.name ?? "No Seal";
}

// Seals are cumulative. Each level also adds 10% Renown.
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

export const sealRenownMultiplier = (seal: number) =>
  1 + normalizeSeal(seal) * 0.1;

export function highestSealUnlocked(highestCompleted: number): number {
  return Math.min(MAX_SEAL, normalizeSeal(highestCompleted) + 1);
}
