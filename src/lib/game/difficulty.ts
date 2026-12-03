// =====================================================================
// PortMasters 2: Jade Horizon: difficulty modes
//
// One data record defines every difficulty tier, and a thin layer of pure
// selectors derives each in game dial from it. This mirrors the original
// PortMasters 2 design (a single DIFFICULTIES record plus difficultyRules
// helpers), rebuilt around the Parallel Release's own systems.
//
// Difficulty is a ROOM property (see Room.difficulty in prisma/schema.prisma):
// the host picks it once, and every captain in the harbor resolves the same
// tier. Because the tier and the round number are the only inputs to every
// selector here, and both are identical for everyone in a room, each
// captain's seeded market and orders keep their own personal draw while the
// structure (how many cards, how likely a raid) stays consistent room wide.
//
// The "fair_winds" tier is calibrated to the game exactly as it played before
// difficulty existed: 8 rounds, a flat 0.2 raid chance, a 0.1 escort fee, 6
// cards on each board, no mandates and no corrupt brokers. Those numbers used
// to be flat constants in ./constants; moving them here changed nothing for
// the existing mode, and it is what lets the two richer tiers vary them.
// See docs/DIFFICULTY_TIERS.md.
// =====================================================================

export type Difficulty = "fair_winds" | "open_waters" | "monsoon";

export const DEFAULT_DIFFICULTY: Difficulty = "fair_winds";

export interface DifficultyConfig {
  key: Difficulty;
  // Display metadata, read by the lobby switch, the room card chip, and the
  // in game status chip, so copy and numbers never drift from one source.
  name: string;
  nameZh?: string; // [BILINGUAL]
  badge: string;
  badgeZh?: string; // [BILINGUAL]
  icon: string;
  tagline: string;
  taglineZh?: string; // [BILINGUAL]
  summary: string;
  summaryZh?: string; // [BILINGUAL]

  // Voyage length. Flows into GameState.maxRounds; the endgame check already
  // reads maxRounds, so a longer voyage needs nothing else.
  rounds: number;
  // Starting stake and the flat per round ship maintenance fee.
  startingGold: number;
  maintenance: number;

  // Market breadth. Both boards (port purchase and trade orders) start at the
  // base count and gain the same number of extra cards once the voyage reaches
  // each "charter" round, the same widening market the original had. An empty
  // schedule (fair_winds) is a flat market.
  purchaseCardsBase: number;
  orderCardsBase: number;
  // Content tier to the round its charter opens (see the tiered pools in
  // ./constants). A tier absent from this map never opens on this difficulty,
  // which is how Fair Winds stays on the founding trade forever.
  tierUnlock: Record<number, number>;
  // Extra cards added to both boards per tier opened, index 0 being the first
  // charter. One schedule drives content and market breadth together, so the
  // banner, the new goods, and the busier harbor are all the same event.
  cardsPerTier: readonly number[];

  // Raid probability. One entry is a flat toll all voyage; two entries step up
  // at the midpoint (round > floor(rounds / 2)). Severity itself is unchanged:
  // a raid still takes every coin, faithful to the Parallel Release identity,
  // so difficulty escalates the chance rather than the loss fraction.
  pirateChance: readonly [number] | readonly [number, number];
  // Escort fee as a fraction of current gold, the guaranteed safe alternative
  // to risking the raid roll.
  escortCostRate: number;

  // On a corrupt broker, this much is added to the round's raid chance, once,
  // when the broker leaks the captain's position. Only ever applied on a tier
  // with brokerCorruption true. Delivered intel stays true and guaranteed.
  brokerCorruption: boolean;
  brokerCorruptionChance: number;
  brokerCorruptionRisk: number;

  // Imperial mandate schedule: round -> index into MANDATE_TEMPLATES (small,
  // medium, large). Empty means no mandates on this tier.
  mandates: Record<number, number>;

  // Reputation banked as Renown XP at voyage end is scaled by this, so a
  // harder voyage advances the permanent Captain's Legacy faster.
  renownXpMultiplier: number;
}

// The launch tuning. fair_winds is calibrated to equal the current single
// mode exactly; open_waters and monsoon follow docs/DIFFICULTY_TIERS.md.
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
      "Sixteen rounds, back loaded and unforgiving. The market swells to eleven cards, the largest imperial mandates fall late, and a corrupt broker may leak your position to the pirates.",
    summaryZh:
      "十六回合，后程艰险，不留余地。市场扩至十一张牌，最大的朝廷旨意落在末段，且腐败掮客可能将你的行踪泄露给海盗。",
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

// Ordered for the lobby switch (calm to storm).
export const DIFFICULTY_ORDER: readonly Difficulty[] = [
  "fair_winds",
  "open_waters",
  "monsoon",
];

// ========== Voyage modes ==========
// [HORIZON 01] The two ways to sail. A classic voyage is the game as it has
// always played. A Horizon Voyage is the roguelike run described in
// docs/HORIZON_PLAN.md: it opens its content tiers on the legs below rather
// than on the charter schedule, and ends each leg at an Imperial Assessment.
// Like the tier, the mode is a room property (see Room.mode in
// prisma/schema.prisma), so every captain in a room sails the same kind of
// voyage.
export type VoyageMode = "classic" | "horizon";

export const DEFAULT_VOYAGE_MODE: VoyageMode = "classic";

export function normalizeVoyageMode(value: unknown): VoyageMode {
  return value === "horizon" ? "horizon" : "classic";
}

// [HORIZON 01] One record per tier: how a Horizon Voyage on that tier is cut
// into legs, how much each newly opened tier widens the boards, and the
// Tribute the assessor asks at the end of each leg. Rounds, starting Gold,
// maintenance and raid odds still come from DIFFICULTIES above; this only
// replaces the charter schedule and adds the Assessments.
//
// The Tribute figures came out of a balance pass against a simulated captain
// who hires artisans, feeds them, sells at the best margin, escorts every
// round and upgrades the ship (see the Horizon Plan's balance notes). Leg one
// lands in the early squeeze, when that captain has just paid for a crew and
// typically holds 40 to 100 Gold, so it is set to be payable by a captain who
// plans for it. Later legs follow the economy as it snowballs.
export interface HorizonLegs {
  // Rounds in each leg, in order. They always sum to the tier's own rounds.
  legs: readonly number[];
  // Extra cards on both boards for each tier a leg opens, index 0 being the
  // first. Fair Winds has no charter of its own, so it gets one here.
  cardsPerTier: readonly number[];
  // The Tribute asked at the end of each leg, in Gold.
  tribute: readonly number[];
  // Whether a failed Assessment impounds the ship and ends the voyage. Where
  // it does not (Fair Winds), the captain sails on Under Watch instead, and a
  // failed final Assessment still completes the voyage, without the bonus.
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

// The round each leg ends on, which is the round of its Assessment.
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

// Which leg a round belongs to, counting from 1.
export function horizonLegFor(value: unknown, roundNo: number): number {
  const ends = horizonAssessmentRounds(value);
  const idx = ends.findIndex((end) => roundNo <= end);
  return idx === -1 ? ends.length : idx + 1;
}

// Each new tier opens on the first round of its leg: tier 1 with leg two,
// tier 2 with leg three. The same shape as a tier's own tierUnlock, so every
// selector below reads either one the same way.
function horizonTierUnlock(legs: HorizonLegs): Record<number, number> {
  const out: Record<number, number> = {};
  let firstRound = 1;
  legs.legs.forEach((n, i) => {
    if (i > 0) out[i] = firstRound;
    firstRound += n;
  });
  return out;
}

// What a tier gated selector needs to know about a voyage: its tier, and which
// schedule opens its content. Every schedule selector below accepts either a
// bare tier, read as a classic voyage (which is how the server's tier only
// lookups and every existing test keep working unchanged), or anything that
// carries both fields, a GameState included.
export type VoyageKey = { difficulty: unknown; mode?: unknown };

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

// The highest content tier a voyage will ever open, used to keep a Horizon
// Voyage from offering a curio for goods it will never see.
export function finalTierFor(voyage: unknown): number {
  return Math.max(0, ...Object.keys(scheduleOf(voyage).tierUnlock).map(Number));
}

// Imperial mandate templates, ordered small to large, indexed by the mandates
// schedule above and dealt by startPhase2 in ./engine/orders. Kept here so the
// whole tier definition lives in one file.
export interface MandateTemplate {
  size: "small" | "medium" | "large";
  port: string;
  resources: { type: string; required: number }[];
  reward: number;
}

// A mandate is deliberately fixed data with no randomness, so every captain in
// a room is dealt the identical commission without disturbing their own seeded
// market. Mandates are also exempt from VAT (they are an imperial commission,
// not a taxed sale), which is why the engine flags them isProductOrder: false.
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

// [HORIZON 03] A Levy is a mandate the captain must deliver. It asks for the
// goods of the template matching its leg (small for leg one, medium for leg
// two, large for leg three) and pays a token share of that template's reward:
// enough to cover the freight and a little more, so it reads as a duty owed
// rather than a sale.
export const LEVY_REWARD_SHARE = 0.25;

// ========== Selectors (pure) ==========

// Any unknown value (a stale save, a malformed request) falls back to the
// default tier rather than throwing, the same defensive shape the original's
// normalize_difficulty used.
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

// Voyage length is read often enough, and by the test suite in particular, to
// justify its own accessor. There are deliberately no startingGoldFor /
// maintenanceFor / brokerCorruptionFor twins: those existed and nothing ever
// called them, since every consumer reads difficultyConfig(x).field directly,
// which is just as clear and one fewer indirection to keep in step. The
// selectors below earn their place because they compute something (a
// midpoint, an accumulation, a normalization) rather than forwarding a field.
export function roundsFor(value: unknown): number {
  return difficultyConfig(value).rounds;
}
export function escortRateFor(value: unknown): number {
  return difficultyConfig(value).escortCostRate;
}

export function renownMultiplierFor(value: unknown): number {
  return difficultyConfig(value).renownXpMultiplier;
}

// The highest content tier whose charter has opened by this round. Everything
// tier gated (goods, ports, artisans, boons, modules, market breadth) keys off
// this one number, so they can never disagree about what is available. Takes
// a tier or a VoyageKey (see above), so a Horizon Voyage opens its tiers on
// its legs through the very same path.
export function unlockedTierFor(voyage: unknown, roundNo: number): number {
  let highest = 0;
  for (const [tierStr, openRound] of Object.entries(
    scheduleOf(voyage).tierUnlock,
  )) {
    if (roundNo >= openRound) highest = Math.max(highest, Number(tierStr));
  }
  return highest;
}

// The round a content tier opens on in this voyage, or null when the voyage
// never opens it (a classic Fair Winds voyage opens nothing past the founding
// tier, and a Horizon Fair Winds voyage never reaches the third). The draft
// screens read this to say when the boons and modules not yet on offer arrive.
export function tierOpensOn(voyage: unknown, tier: number): number | null {
  if (tier <= 0) return 1;
  const round = scheduleOf(voyage).tierUnlock[tier];
  return typeof round === "number" ? round : null;
}

// Everything from tier 0 up to whatever has opened, in tier order. The generic
// keeps this usable for every pool (resources, products, ports, boons, modules)
// without each one restating the accumulation.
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

// Card counts for both boards on a given round: the base plus every charter
// bump the voyage has reached by now. Mirrors the accumulation of the
// original's tier unlocks and phaseOptionCount, expressed as card density.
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

// Whether a content tier opens on exactly this round, which is when
// startPhase1 announces the busier harbor: a charter on a classic voyage, a
// new leg on a Horizon one.
export function charterOpensOn(voyage: unknown, roundNo: number): boolean {
  return Object.values(scheduleOf(voyage).tierUnlock).includes(roundNo);
}

// Raid probability for this round: the flat toll, or the second half tier once
// the voyage passes its midpoint. Same midpoint rule the original used for its
// pirate loss curve (floor(maxRounds / 2)).
export function pirateChanceFor(
  value: unknown,
  roundNo: number,
  maxRounds: number,
): number {
  const curve = difficultyConfig(value).pirateChance;
  const secondHalf = curve.length === 2 ? curve[1] : curve[0];
  return roundNo <= Math.floor(maxRounds / 2) ? curve[0] : secondHalf;
}

// The scheduled mandate template index for this round, or undefined if none
// fires. undefined (not a number) keeps "round 1 has no mandate" distinct from
// "round with template 0".
//
// [HORIZON 03] A Horizon Voyage has no optional mandates. Its Assessments
// fall on the very rounds the harder tiers schedule a commission, and a Levy
// already puts the Emperor's order on the board there, so a second imperial
// order beside it would only confuse which one is mandatory.
export function mandateIndexFor(
  voyage: unknown,
  roundNo: number,
): number | undefined {
  const { cfg, mode } = scheduleOf(voyage);
  if (mode === "horizon") return undefined;
  return cfg.mandates[roundNo];
}
