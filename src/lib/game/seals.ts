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
  icon: string;
  // The one line shown on the seal picker, in plain words.
  rule: string;
  // What this seal adds on top of every seal below it. The engine applies
  // these as a stack, not as an isolated mode.
  effect: string;
};

export const SEALS: readonly Seal[] = [
  {
    level: 1,
    name: "The Emperor's Due",
    icon: "🪙",
    rule: "Maintenance costs 3 more Gold every round.",
    effect: "+3 Maintenance",
  },
  {
    level: 2,
    name: "Higher Tribute",
    icon: "📜",
    rule: "Imperial demands rise by fifteen percent.",
    effect: "+15% demand",
  },
  {
    level: 3,
    name: "The Thin Ledger",
    icon: "📉",
    rule: "One fewer trade order is dealt each round.",
    effect: "One fewer order",
  },
  {
    level: 4,
    name: "A Costly Whim",
    icon: "🎲",
    rule: "A boon reroll costs 20 Gold.",
    effect: "Reroll costs 20",
  },
  {
    level: 5,
    name: "Restless Waters",
    icon: "🌊",
    rule: "Pirate raids are five points more likely before other raid reductions.",
    effect: "+5 raid odds",
  },
  {
    level: 6,
    name: "The Lean Purse",
    icon: "👛",
    rule: "Every voyage starts with 20 Gold less.",
    effect: "-20 starting Gold",
  },
  {
    level: 7,
    name: "The Narrow Choice",
    icon: "🏺",
    rule: "Curio offers show two choices instead of three.",
    effect: "Two curios offered",
  },
  {
    level: 8,
    name: "Twice Woken",
    icon: "🏴‍☠️",
    rule: "Pirates may strike twice in the final leg.",
    effect: "Second raid in the last leg",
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
