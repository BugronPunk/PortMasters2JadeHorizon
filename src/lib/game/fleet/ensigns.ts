import type { GameState } from "../types";
import {
  MAX_FLEET_ENSIGN,
  normalizeFleetEnsign,
  type StatsByDifficulty,
} from "../legacy";
import { FLEET_ENSIGNS, type Bilingual } from "./names";

export { MAX_FLEET_ENSIGN, normalizeFleetEnsign };

export const FLEET_ENSIGN_RULES: Record<number, Bilingual> = {
  1: {
    en: "The Red Sails start the voyage at level 2.",
    zh: "赤帆在航程开始时即为 2 级。",
  },
  2: {
    en: "Fleet Tribute rises by 15% before adding arrears.",
    zh: "船队本段贡金提高一成半，再加上欠款。",
  },
  3: {
    en: "One fewer Pardon, and Fair Winds gets 2 instead of unlimited.",
    zh: "宽限少一次；风平浪静只有 2 次，而非不限。",
  },
  4: {
    en: "The Treasury earns no interest, and Rescues cost twenty percent more.",
    zh: "金库不再生息，救援费用提高两成。",
  },
  5: {
    en: "Every Red Sails stage begins one level earlier.",
    zh: "赤帆的每个阶段都提前一级。",
  },
  6: {
    en: "Every captain starts with 20 less Gold.",
    zh: "每位船长起始金币少 20。",
  },
  7: {
    en: "Each Assessment passed before the final earns 1 less Fleet Honor.",
    zh: "最终考核前，每次通过考核少得 1 点船队荣誉。",
  },
  8: {
    en: "The Red Sails cap rises to 10. The Lord targets up to two ships, richest first. A Warship at the target's port ends the attack.",
    zh: "赤帆上限提高到 10 级。首领从最富的船开始，最多袭击两艘船。目标同港的护航战船会击退首领，终止袭击。",
  },
};

const FLEET_ENSIGN_STARTING_GOLD = 20;
const FLEET_ENSIGN_DEMAND_SCALE = 1.15;
const FLEET_ENSIGN_FAIR_WINDS_PARDONS = 2;
const FLEET_ENSIGN_RESCUE_SCALE = 1.2;
const FLEET_ENSIGN_START_RED_SAILS = 2;
const FLEET_ENSIGN_WRATH_CAP = 10;
const FLEET_ENSIGN_LORD_STRIKES = 2;
const FLEET_ENSIGN_RENOWN_STEP = 0.1;

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export function isFleetEnsignLevel(raw: unknown): raw is number {
  return (
    typeof raw === "number" &&
    Number.isInteger(raw) &&
    raw >= 0 &&
    raw <= MAX_FLEET_ENSIGN
  );
}

export function fleetEnsignRoman(level: number): string {
  return ROMAN[normalizeFleetEnsign(level)] || "0";
}

export function fleetEnsignName(level: number): Bilingual | null {
  const l = normalizeFleetEnsign(level);
  if (l === 0) return null;
  return FLEET_ENSIGNS.find((e) => e.level === l) ?? null;
}

export function fleetEnsignRule(level: number): Bilingual | null {
  return FLEET_ENSIGN_RULES[normalizeFleetEnsign(level)] ?? null;
}

export const ensignRedSailsStart = (level: number) =>
  normalizeFleetEnsign(level) >= 1 ? FLEET_ENSIGN_START_RED_SAILS : 0;

export const ensignDemandScale = (level: number) =>
  normalizeFleetEnsign(level) >= 2 ? FLEET_ENSIGN_DEMAND_SCALE : 1;

export function ensignPardonTotal(
  level: number,
  base: number | "unlimited",
): number | "unlimited" {
  if (normalizeFleetEnsign(level) < 3) return base;
  if (base === "unlimited") return FLEET_ENSIGN_FAIR_WINDS_PARDONS;
  return Math.max(0, Math.floor(base) - 1);
}

export const ensignNoTreasuryInterest = (level: number) =>
  normalizeFleetEnsign(level) >= 4;

export const ensignRescueScale = (level: number) =>
  normalizeFleetEnsign(level) >= 4 ? FLEET_ENSIGN_RESCUE_SCALE : 1;

export const ensignStageShift = (level: number) =>
  normalizeFleetEnsign(level) >= 5 ? 1 : 0;

export const ensignStartingGoldPenalty = (level: number) =>
  normalizeFleetEnsign(level) >= 6 ? FLEET_ENSIGN_STARTING_GOLD : 0;

export const ensignHonorPenalty = (level: number) =>
  normalizeFleetEnsign(level) >= 7 ? 1 : 0;

export const ensignRedSailsCap = (level: number, tierCap: number) =>
  normalizeFleetEnsign(level) >= 8
    ? Math.max(FLEET_ENSIGN_WRATH_CAP, Math.floor(tierCap))
    : Math.floor(tierCap);

export const ensignLordStrikes = (level: number) =>
  normalizeFleetEnsign(level) >= 8 ? FLEET_ENSIGN_LORD_STRIKES : 1;

export const ensignRenownMultiplier = (level: number) =>
  1 + normalizeFleetEnsign(level) * FLEET_ENSIGN_RENOWN_STEP;

export function highestFleetEnsignFor(
  stats: StatsByDifficulty,
  difficulty: string,
): number {
  return normalizeFleetEnsign(
    stats[`horizon:${difficulty}`]?.highestFleetEnsign ?? 0,
  );
}

export function fleetEnsignsUnlockedFor(
  stats: StatsByDifficulty,
  difficulty: string,
): number {
  return Math.min(
    MAX_FLEET_ENSIGN,
    highestFleetEnsignFor(stats, difficulty) + 1,
  );
}

type FleetEnsignEffects = { startPenalty: number };

export function fleetEnsignEffects(
  state: { captains: readonly { userId: string }[]; ensign: number },
  userId: string,
): FleetEnsignEffects | null {
  if (!state.captains.some((c) => c.userId === userId)) return null;
  const startPenalty = ensignStartingGoldPenalty(state.ensign);
  if (startPenalty <= 0) return null;
  return { startPenalty };
}

export function fleetEnsignNeeded(
  save: GameState,
  effects: FleetEnsignEffects,
): boolean {
  if (save.mode !== "horizon") return false;
  const h = save.fleetEnsign;
  return (
    !h ||
    h.epoch !== save.voyageEpoch ||
    h.startPenalty !== effects.startPenalty
  );
}

export function applyFleetEnsignEffects(
  save: GameState,
  effects: FleetEnsignEffects,
): void {
  if (!fleetEnsignNeeded(save, effects)) return;
  const money =
    typeof save.money === "number" && Number.isFinite(save.money)
      ? Math.floor(save.money)
      : 0;
  save.money = Math.max(0, money - effects.startPenalty);
  save.fleetEnsign = {
    epoch: save.voyageEpoch,
    startPenalty: effects.startPenalty,
  };
}
