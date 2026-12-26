export type Difficulty = "fair_winds" | "open_waters" | "monsoon";

export const DEFAULT_DIFFICULTY: Difficulty = "fair_winds";

export interface DifficultyConfig {
  key: Difficulty;
  name: string;
  nameZh?: string;
  badge: string;
  badgeZh?: string;
  icon: string;
  tagline: string;
  taglineZh?: string;
  summary: string;
  summaryZh?: string;

  rounds: number;
  startingGold: number;
  maintenance: number;

  purchaseCardsBase: number;
  orderCardsBase: number;
  // Content tier to first round. Missing tiers stay locked.
  tierUnlock: Record<number, number>;
  // Extra cards per unlocked tier on both boards.
  cardsPerTier: readonly number[];

  // Two values split the voyage at the midpoint.
  pirateChance: readonly [number] | readonly [number, number];
  escortCostRate: number;

  // A leak raises raid odds once. Purchased tips still guarantee matching orders.
  brokerCorruption: boolean;
  brokerCorruptionChance: number;
  brokerCorruptionRisk: number;

  // Imperial mandate schedule: round -> index into MANDATE_TEMPLATES (small,
  // medium, large). Empty means no mandates on this tier.
  mandates: Record<number, number>;

  renownXpMultiplier: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  fair_winds: {
    key: "fair_winds",
    name: "Fair Winds",
    nameZh: "风平浪静",
    badge: "Fair Winds",
    badgeZh: "风平浪静",
    icon: "🌤️",
    tagline: "A gentle passage for new captains.",
    taglineZh: "新船长的温和航途。",
    summary:
      "Eight rounds on the founding trade. A short, legible voyage with room to learn the rhythm before the money runs tight.",
    summaryZh:
      "八回合基础贸易。航程短而清晰，留有余裕让你熟悉节奏，再去应对资金压力。",
    rounds: 8,
    startingGold: 100,
    maintenance: 15,
    purchaseCardsBase: 6,
    orderCardsBase: 6,
    tierUnlock: {},
    cardsPerTier: [],
    pirateChance: [0.2],
    escortCostRate: 0.1,
    brokerCorruption: false,
    brokerCorruptionChance: 0,
    brokerCorruptionRisk: 0,
    mandates: {},
    renownXpMultiplier: 1.0,
  },
  open_waters: {
    key: "open_waters",
    name: "Open Waters",
    nameZh: "碧波远航",
    badge: "Open Waters",
    badgeZh: "碧波远航",
    icon: "🌊",
    tagline: "The full trade opens as the harbor grows busy.",
    taglineZh: "港口日渐繁忙，丝路特许渐次开放。",
    summary:
      "Twelve rounds. The charter opens twice and the market swells from six cards to ten, with pirates that begin to bite past the midpoint.",
    summaryZh:
      "十二回合。丝路特许两度扩张，市场从六张牌增至十张，航程过半后海盗袭扰开始加剧。",
    rounds: 12,
    startingGold: 100,
    maintenance: 18,
    purchaseCardsBase: 6,
    orderCardsBase: 6,
    tierUnlock: { 1: 4, 2: 8 },
    cardsPerTier: [2, 2],
    pirateChance: [0.22, 0.3],
    escortCostRate: 0.12,
    brokerCorruption: false,
    brokerCorruptionChance: 0,
    brokerCorruptionRisk: 0,
    mandates: { 4: 0, 8: 1, 12: 2 },
    renownXpMultiplier: 1.25,
  },
  monsoon: {
    key: "monsoon",
    name: "Monsoon Season",
    nameZh: "惊涛骇浪",
    badge: "Monsoon",
    badgeZh: "惊涛骇浪",
    icon: "⛈️",
    tagline: "A long, adversarial haul for seasoned captains.",
    taglineZh: "历练老手的漫长苦航。",
    summary:
      "Sixteen rounds, back loaded and unforgiving. The market swells to eleven cards, the largest Emperor's Mandates fall late, and a corrupt broker may leak your position to the pirates.",
    summaryZh:
      "十六回合，后程艰险，不留余地。市场扩至十一张牌，最大的朝廷旨意落在末段，且腐败牙行可能将你的行踪泄露给海盗。",
    rounds: 16,
    startingGold: 90,
    maintenance: 22,
    purchaseCardsBase: 6,
    orderCardsBase: 6,
    tierUnlock: { 1: 6, 2: 11 },
    cardsPerTier: [2, 3],
    pirateChance: [0.28, 0.38],
    escortCostRate: 0.15,
    brokerCorruption: true,
    brokerCorruptionChance: 0.3,
    brokerCorruptionRisk: 0.08,
    mandates: { 6: 1, 12: 2, 16: 2 },
    renownXpMultiplier: 1.6,
  },
};

export const DIFFICULTY_ORDER: readonly Difficulty[] = [
  "fair_winds",
  "open_waters",
  "monsoon",
];

export type VoyageMode = "classic" | "horizon";

export const DEFAULT_VOYAGE_MODE: VoyageMode = "classic";

export function normalizeVoyageMode(value: unknown): VoyageMode {
  return value === "horizon" ? "horizon" : "classic";
}

// Horizon replaces classic charter rounds with leg boundaries.
interface HorizonLegs {
  // Rounds in each leg, in order. They always sum to the tier's own rounds.
  legs: readonly number[];
  cardsPerTier: readonly number[];
  tribute: readonly number[];
  impoundOnFail: boolean;
}

export const HORIZON_LEGS: Record<Difficulty, HorizonLegs> = {
  fair_winds: {
    legs: [4, 4],
    cardsPerTier: [2],
    tribute: [45, 120],
    impoundOnFail: false,
  },
  open_waters: {
    legs: [4, 4, 4],
    cardsPerTier: [2, 2],
    tribute: [70, 160, 280],
    impoundOnFail: true,
  },
  monsoon: {
    legs: [6, 6, 4],
    cardsPerTier: [2, 3],
    tribute: [90, 210, 360],
    impoundOnFail: true,
  },
};

export function horizonAssessmentRounds(value: unknown): number[] {
  const { legs } = HORIZON_LEGS[normalizeDifficulty(value)];
  const out: number[] = [];
  let total = 0;
  for (const n of legs) {
    total += n;
    out.push(total);
  }
  return out;
}

export function horizonLegFor(value: unknown, roundNo: number): number {
  const ends = horizonAssessmentRounds(value);
  const idx = ends.findIndex((end) => roundNo <= end);
  return idx === -1 ? ends.length : idx + 1;
}

// The next tier opens on the first round of each new leg.
function horizonTierUnlock(legs: HorizonLegs): Record<number, number> {
  const out: Record<number, number> = {};
  let firstRound = 1;
  legs.legs.forEach((n, i) => {
    if (i > 0) out[i] = firstRound;
    firstRound += n;
  });
  return out;
}

// A bare difficulty uses the classic schedule.
type VoyageKey = { difficulty: unknown; mode?: unknown };

type Schedule = {
  cfg: DifficultyConfig;
  mode: VoyageMode;
  tierUnlock: Record<number, number>;
  cardsPerTier: readonly number[];
};

function scheduleOf(voyage: unknown): Schedule {
  const keyed =
    voyage !== null && typeof voyage === "object" && "difficulty" in voyage;
  const cfg = difficultyConfig(
    keyed ? (voyage as VoyageKey).difficulty : voyage,
  );
  const mode = keyed
    ? normalizeVoyageMode((voyage as VoyageKey).mode)
    : DEFAULT_VOYAGE_MODE;
  if (mode === "horizon") {
    const legs = HORIZON_LEGS[cfg.key];
    return {
      cfg,
      mode,
      tierUnlock: horizonTierUnlock(legs),
      cardsPerTier: legs.cardsPerTier,
    };
  }
  return {
    cfg,
    mode,
    tierUnlock: cfg.tierUnlock,
    cardsPerTier: cfg.cardsPerTier,
  };
}

export function finalTierFor(voyage: unknown): number {
  return Math.max(0, ...Object.keys(scheduleOf(voyage).tierUnlock).map(Number));
}

interface MandateTemplate {
  size: "small" | "medium" | "large";
  port: string;
  resources: { type: string; required: number }[];
  reward: number;
}

// Mandates are fixed for the room and exempt from VAT.
export const MANDATE_TEMPLATES: readonly MandateTemplate[] = [
  {
    size: "small",
    port: "Quanzhou Port",
    resources: [
      { type: "Silk", required: 4 },
      { type: "Tea", required: 3 },
    ],
    reward: 135,
  },
  {
    size: "medium",
    port: "Yangzhou Port",
    resources: [
      { type: "Brocade", required: 2 },
      { type: "Sachet", required: 1 },
    ],
    reward: 260,
  },
  {
    size: "large",
    port: "Hangzhou Port",
    resources: [
      { type: "Cotton Clothes", required: 2 },
      { type: "Brocade", required: 2 },
      { type: "Sachet", required: 2 },
    ],
    reward: 420,
  },
];

// Levy rewards are a fraction of the corresponding Mandate reward.
export const LEVY_REWARD_SHARE = 0.25;

export function normalizeDifficulty(value: unknown): Difficulty {
  return value === "fair_winds" ||
    value === "open_waters" ||
    value === "monsoon"
    ? value
    : DEFAULT_DIFFICULTY;
}

export function difficultyConfig(value: unknown): DifficultyConfig {
  return DIFFICULTIES[normalizeDifficulty(value)];
}

export function roundsFor(value: unknown): number {
  return difficultyConfig(value).rounds;
}
export function escortRateFor(value: unknown): number {
  return difficultyConfig(value).escortCostRate;
}

export function renownMultiplierFor(value: unknown): number {
  return difficultyConfig(value).renownXpMultiplier;
}

export function unlockedTierFor(voyage: unknown, roundNo: number): number {
  let highest = 0;
  for (const [tierStr, openRound] of Object.entries(
    scheduleOf(voyage).tierUnlock,
  )) {
    if (roundNo >= openRound) highest = Math.max(highest, Number(tierStr));
  }
  return highest;
}

export function tierOpensOn(voyage: unknown, tier: number): number | null {
  if (tier <= 0) return 1;
  const round = scheduleOf(voyage).tierUnlock[tier];
  return typeof round === "number" ? round : null;
}

export function unlockedPool<T>(
  tiers: readonly (readonly T[])[],
  voyage: unknown,
  roundNo: number,
): T[] {
  const tier = unlockedTierFor(voyage, roundNo);
  const out: T[] = [];
  for (let i = 0; i <= tier; i++) out.push(...(tiers[i] ?? []));
  return out;
}

export function marketCountsFor(
  voyage: unknown,
  roundNo: number,
): { purchase: number; order: number } {
  const { cfg, cardsPerTier } = scheduleOf(voyage);
  const tier = unlockedTierFor(voyage, roundNo);
  let extra = 0;
  for (let i = 0; i < tier; i++) extra += cardsPerTier[i] ?? 0;
  return {
    purchase: cfg.purchaseCardsBase + extra,
    order: cfg.orderCardsBase + extra,
  };
}

export function charterOpensOn(voyage: unknown, roundNo: number): boolean {
  return Object.values(scheduleOf(voyage).tierUnlock).includes(roundNo);
}

export function pirateChanceFor(
  value: unknown,
  roundNo: number,
  maxRounds: number,
): number {
  const curve = difficultyConfig(value).pirateChance;
  const secondHalf = curve.length === 2 ? curve[1] : curve[0];
  return roundNo <= Math.floor(maxRounds / 2) ? curve[0] : secondHalf;
}

// Horizon Assessments replace optional Mandates.
export function mandateIndexFor(
  voyage: unknown,
  roundNo: number,
): number | undefined {
  const { cfg, mode } = scheduleOf(voyage);
  if (mode === "horizon") return undefined;
  return cfg.mandates[roundNo];
}
