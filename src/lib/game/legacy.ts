// =====================================================================
// PortMasters 2: Jade Horizon: Captain's Legacy
// Persistent, cross voyage progression tied to a captain's account
// rather than any single room. A voyage's Gold, cargo, and ship level
// always reset (see the restart flow in src/server/realtime.ts), but the
// Reputation banked on the way to the final round is now worth something once
// the voyage ends too: it becomes Renown XP, carried across every harbor
// that captain ever sails in. Pure functions only, so both the client
// (the Captain's Legacy card) and the server (src/server/realtime/conclusion.ts, where a voyage pays
// out its Renown, alongside the check in route and the admin's roster
// import) can import this
// without pulling in anything React or Prisma specific.
// =====================================================================
import { MAX_SEAL, highestSealUnlocked, normalizeSeal } from "./seals";

// Triangular growth: level 2 needs 100 XP, level 3 needs 300, level 4
// needs 600, level 5 needs 1000, and so on, each level asking for one
// more 100 XP "step" than the last. One strong voyage (Successful
// Merchant territory and up, see the rank thresholds in constants.ts) is
// enough for an early level; the higher tiers take a long string of
// voyages on purpose, since this is meant to reward captains who keep
// coming back over weeks of play, not one lucky run.
const RENOWN_XP_UNIT = 100;

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  const steps = level - 1;
  return (RENOWN_XP_UNIT * steps * (steps + 1)) / 2;
}

export function levelForRenownXP(xp: number): number {
  let level = 1;
  while (xp >= xpRequiredForLevel(level + 1)) level++;
  return level;
}

// The Renown a voyage's Reputation pays once every multiplier is in, rounded
// to the nearest whole point. The multipliers are floats, so a payout that is
// exactly a half can come out a hair below it and lose the point; six
// decimals is far finer than any real figure, so only that noise is cleared.
export function renownPayout(reputation: number, multiplier: number): number {
  return Math.round(Number((Math.max(0, reputation) * multiplier).toFixed(6)));
}

type RenownProgress = {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
};

export function renownProgress(xp: number): RenownProgress {
  const level = levelForRenownXP(xp);
  const floor = xpRequiredForLevel(level);
  const ceiling = xpRequiredForLevel(level + 1);
  return { level, xpIntoLevel: xp - floor, xpForNextLevel: ceiling - floor };
}

type RenownTitle = { minLevel: number; title: string; titleZh: string };

export const RENOWN_TITLES: RenownTitle[] = [
  { minLevel: 1, title: "Deckhand", titleZh: "见习水手" },
  { minLevel: 3, title: "Able Seaman", titleZh: "一等水手" },
  { minLevel: 5, title: "Trade Officer", titleZh: "通商吏" },
  { minLevel: 8, title: "Harbor Captain", titleZh: "港务船长" },
  { minLevel: 12, title: "Fleet Commodore", titleZh: "舰队提督" },
  { minLevel: 16, title: "Silk Road Legend", titleZh: "丝路传奇" },
  { minLevel: 21, title: "Silk Road Sovereign", titleZh: "丝路宗主" },
];

// [BILINGUAL] The caller picks the tongue. Server callers keep the English
// default; client screens pass their own locale.
export function renownTitleForLevel(
  level: number,
  locale: "en" | "zh" = "en",
): string {
  let title = RENOWN_TITLES[0];
  for (const t of RENOWN_TITLES) {
    if (level >= t.minLevel) title = t;
  }
  return locale === "zh" ? title.titleZh : title.title;
}

// Renown's Gold effect: a few extra Gold at the very start of a fresh
// CLASSIC voyage, capped well below anything that would make an experienced
// captain's early rounds trivial. +3 Gold per level above 1, capped at +60
// (reached at level 21), against a starting stake of 90 to 100. Applied once,
// in createInitialGameState (see src/lib/game/types.ts): it only ever changes
// a captain's own starting Gold, never the deterministic per round market and
// order seed shared across the room, so it can't desync one captain's view of
// the harbor from anyone else's.
//
// [HORIZON 09] A Horizon Voyage deliberately does NOT pay this bonus: in that
// mode Renown unlocks content instead, through the Almanac and the origins and
// seals it opens. The classic voyage keeps the Gold it has always paid.
const RENOWN_GOLD_PER_LEVEL = 3;
const RENOWN_GOLD_CAP = 60;

export function renownStartingGoldBonus(level: number): number {
  return Math.min(
    RENOWN_GOLD_CAP,
    Math.max(0, level - 1) * RENOWN_GOLD_PER_LEVEL,
  );
}

// ========== Per difficulty breakdown ==========
// Sea Master crowns and best score split by the tier they were earned on (see
// Room.difficulty and src/lib/game/difficulty.ts). The account level
// seaMasterCrowns and bestScore stay the all tier totals; this is the breakdown
// behind them, so a crown won in a storm reads as the rarer thing it is, and a
// future leaderboard can be segmented per tier rather than ranking every tier
// against each other in one list. Keyed by plain string rather than the
// Difficulty union so this module stays free of any difficulty import and
// tolerates a tier that no longer exists in the config.
type DifficultyStats = {
  crowns: number;
  bestScore: number;
  // [HORIZON 08] The highest Jade Seal this captain has completed on this
  // tier. A Horizon Voyage stores its record under `horizon:<difficulty>`, so
  // a sealed run never rewrites the classic tier's crown tally. 0 means no
  // seal has been completed, which still leaves Seal I open.
  highestSeal: number;
  // [FLEET 11] The highest Fleet Ensign this captain has won a Fleet Triumph
  // under on this tier. Kept apart from highestSeal, so a fleet voyage never
  // opens a Jade Seal and a sealed voyage never opens an Ensign. 0 leaves
  // Ensign I open, exactly as no completed seal leaves Seal I open.
  highestFleetEnsign: number;
};
export type StatsByDifficulty = Record<string, DifficultyStats>;

// [HORIZON 08] The stats key a voyage writes to. Horizon runs get their own
// key per tier, leaving every classic record and every existing reader
// untouched.
export function statsKeyFor(
  difficulty: string,
  mode: string | null | undefined,
): string {
  return mode === "horizon" ? `horizon:${difficulty}` : difficulty;
}

export function highestSealFor(
  stats: StatsByDifficulty,
  difficulty: string,
): number {
  return stats[`horizon:${difficulty}`]?.highestSeal ?? 0;
}

// The highest seal a captain may pick on a tier: one above the best they
// have completed there, capped at VIII. No completed seal still opens Seal I.
export function sealsUnlockedFor(
  stats: StatsByDifficulty,
  difficulty: string,
): number {
  return highestSealUnlocked(highestSealFor(stats, difficulty));
}

// Deliberately defensive: this parses a free form JSON column that rows written
// before the column existed never populated, so anything missing or malformed
// degrades to "no record yet" instead of throwing inside the voyage conclusion
// write, which runs for every finisher at once.
export function parseStatsByDifficulty(
  raw: string | null | undefined,
): StatsByDifficulty {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    const out: StatsByDifficulty = {};
    for (const [key, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!value || typeof value !== "object") continue;
      const v = value as {
        crowns?: unknown;
        bestScore?: unknown;
        highestSeal?: unknown;
        highestFleetEnsign?: unknown;
      };
      out[key] = {
        crowns:
          typeof v.crowns === "number" && Number.isFinite(v.crowns)
            ? v.crowns
            : 0,
        bestScore:
          typeof v.bestScore === "number" && Number.isFinite(v.bestScore)
            ? v.bestScore
            : 0,
        highestSeal:
          typeof v.highestSeal === "number" && Number.isFinite(v.highestSeal)
            ? Math.min(MAX_SEAL, normalizeSeal(v.highestSeal))
            : 0,
        // [FLEET 11] Eight Ensigns, the same cap as the seals. Read here as
        // a plain number rather than through the Fleet module, so a classic
        // legacy row never depends on Fleet content.
        highestFleetEnsign:
          typeof v.highestFleetEnsign === "number" &&
          Number.isFinite(v.highestFleetEnsign)
            ? Math.max(0, Math.min(8, Math.floor(v.highestFleetEnsign)))
            : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

// Folds one finished voyage into the breakdown, returning a new map rather than
// mutating, so the caller can hand the result straight to a Prisma write.
export function recordVoyageInStats(
  stats: StatsByDifficulty,
  difficulty: string,
  voyage: {
    crowned: boolean;
    reputation: number;
    // [HORIZON 08] The voyage's mode and seal. A Horizon record lives under
    // its own `horizon:` key, and only a completed sealed voyage advances
    // the unlock ladder. Existing classic callers can omit all three.
    mode?: string;
    seal?: number;
    completed?: boolean;
    // [FLEET 11] The Fleet Ensign a fleet voyage sailed under, and whether
    // the fleet won its triumph. Only a triumph advances the Ensign ladder,
    // and only on a Horizon record. Existing callers omit both.
    fleetEnsign?: number;
    fleetTriumph?: boolean;
  },
): StatsByDifficulty {
  const key = statsKeyFor(difficulty, voyage.mode);
  const prior = stats[key] ?? {
    crowns: 0,
    bestScore: 0,
    highestSeal: 0,
    highestFleetEnsign: 0,
  };
  const sealed =
    voyage.mode === "horizon" ? normalizeSeal(voyage.seal ?? 0) : 0;
  const ensign =
    voyage.mode === "horizon"
      ? Math.max(0, Math.min(8, Math.floor(voyage.fleetEnsign ?? 0)))
      : 0;
  return {
    ...stats,
    [key]: {
      crowns: prior.crowns + (voyage.crowned ? 1 : 0),
      bestScore: Math.max(prior.bestScore, voyage.reputation),
      highestSeal:
        voyage.mode === "horizon" && voyage.completed
          ? Math.max(prior.highestSeal, sealed)
          : prior.highestSeal,
      highestFleetEnsign:
        voyage.mode === "horizon" && voyage.completed && voyage.fleetTriumph
          ? Math.max(prior.highestFleetEnsign, ensign)
          : prior.highestFleetEnsign,
    },
  };
}

// Shape returned by GET /api/legacy (and its [userId]/batch siblings) and
// carried on room:voyage_complete standings (see src/server/realtime/conclusion.ts).
// A brand new captain with no CaptainLegacy row yet is simply level 1
// with nothing banked, rather than a special "no data" case the UI needs
// to branch on. meritIds is every Captain's Merit (see merits.ts) this
// account has ever earned, shown for any captain, not just the viewer,
// the same as every other field here.
export type CaptainLegacySummary = {
  renownLevel: number;
  renownXP: number;
  voyagesCompleted: number;
  seaMasterCrowns: number;
  bestScore: number;
  meritIds: string[];
  statsByDifficulty: StatsByDifficulty;
};

export const DEFAULT_LEGACY_SUMMARY: CaptainLegacySummary = {
  renownLevel: 1,
  renownXP: 0,
  voyagesCompleted: 0,
  seaMasterCrowns: 0,
  bestScore: 0,
  meritIds: [],
  statsByDifficulty: {},
};

// The columns of a CaptainLegacy row this summary is built from, spelled
// out structurally rather than imported from Prisma so this module stays
// free of it. Every legacy route builds its response through here; a row
// that does not exist yet is simply the default summary.
export type LegacyRowLike = {
  renownLevel: number;
  renownXP: number;
  voyagesCompleted: number;
  seaMasterCrowns: number;
  bestScore: number;
  statsByDifficulty: string;
};

export function legacySummaryFromRow(
  row: LegacyRowLike | null | undefined,
  meritIds: string[],
): CaptainLegacySummary {
  if (!row) return { ...DEFAULT_LEGACY_SUMMARY, meritIds };
  return {
    renownLevel: row.renownLevel,
    renownXP: row.renownXP,
    voyagesCompleted: row.voyagesCompleted,
    seaMasterCrowns: row.seaMasterCrowns,
    bestScore: row.bestScore,
    meritIds,
    statsByDifficulty: parseStatsByDifficulty(row.statsByDifficulty),
  };
}
