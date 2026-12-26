import { highestSealUnlocked, normalizeSeal } from "./seals";

const RENOWN_XP_UNIT = 100;

export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  const steps = level - 1;
  return (RENOWN_XP_UNIT * steps * (steps + 1)) / 2;
}

export function levelForRenownXP(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  // Invert level × (level − 1) / 2 = XP / unit.
  return Math.floor((1 + Math.sqrt(1 + (8 * xp) / RENOWN_XP_UNIT)) / 2);
}

// Clear floating point noise before rounding a half point up.
export function renownPayout(reputation: number, multiplier: number): number {
  return Math.round(Number((Math.max(0, reputation) * multiplier).toFixed(6)));
}

type RenownProgress = {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
};

export function renownProgress(xp: number): RenownProgress {
  if (!Number.isFinite(xp) || xp < 0) xp = 0;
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

// Only Classic voyages pay the starting Gold bonus.
const RENOWN_GOLD_PER_LEVEL = 3;
const RENOWN_GOLD_CAP = 60;

export function renownStartingGoldBonus(level: number): number {
  return Math.min(
    RENOWN_GOLD_CAP,
    Math.max(0, level - 1) * RENOWN_GOLD_PER_LEVEL,
  );
}

export const MAX_FLEET_ENSIGN = 8;

export function normalizeFleetEnsign(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_FLEET_ENSIGN, Math.floor(value)));
}

type DifficultyStats = {
  crowns: number;
  bestScore: number;
  highestSeal: number;
  // The Fleet and Jade Seal ladders advance independently.
  highestFleetEnsign: number;
};
export type StatsByDifficulty = Record<string, DifficultyStats>;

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

export function sealsUnlockedFor(
  stats: StatsByDifficulty,
  difficulty: string,
): number {
  return highestSealUnlocked(highestSealFor(stats, difficulty));
}

// Older rows can have missing or partial tier records.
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
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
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
        highestSeal: normalizeSeal(v.highestSeal),
        highestFleetEnsign: normalizeFleetEnsign(v.highestFleetEnsign),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function recordVoyageInStats(
  stats: StatsByDifficulty,
  difficulty: string,
  voyage: {
    crowned: boolean;
    reputation: number;
    mode?: string;
    seal?: number;
    completed?: boolean;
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
  const inFleet =
    voyage.fleetEnsign !== undefined || voyage.fleetTriumph !== undefined;
  return {
    ...stats,
    [key]: {
      crowns: prior.crowns + (voyage.crowned ? 1 : 0),
      bestScore: Math.max(prior.bestScore, voyage.reputation),
      highestSeal:
        voyage.mode === "horizon" && voyage.completed && !inFleet
          ? Math.max(prior.highestSeal, normalizeSeal(voyage.seal))
          : prior.highestSeal,
      highestFleetEnsign:
        voyage.mode === "horizon" && voyage.completed && voyage.fleetTriumph
          ? Math.max(
              prior.highestFleetEnsign,
              normalizeFleetEnsign(voyage.fleetEnsign),
            )
          : prior.highestFleetEnsign,
    },
  };
}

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
