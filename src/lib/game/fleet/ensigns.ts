// =====================================================================
// [FLEET 11] Fleet Ensigns 船旗 (docs/FLEET_PLAN.md, section 11).
//
// An Ensign is a hardship the host may set for the whole fleet before the
// voyage. Ensigns stack like Jade Seals: every lower Ensign still applies,
// each one adds ten percent to the Renown every captain earns, and a Fleet
// Triumph under one Ensign opens the next on that difficulty tier.
//
// This module owns both the catalogue the picker reads and the effect
// getters the fleet's own rules call, so an Ensign's rule is written once.
// Nothing in the engine imports it: the only effect that reaches a
// captain's own save is the Thin Purses starting Gold, carried by the
// fleetEnsign hook (see applyFleetEnsignEffects below).
// =====================================================================
import type { GameState } from "../types";
import type { StatsByDifficulty } from "../legacy";
import { FLEET_ENSIGNS, type Bilingual } from "./names";

export const MAX_FLEET_ENSIGN = 8;

// What each Ensign changes, in the picker's plain words. The names
// themselves live in ./names, with every other named thing in the mode.
export const FLEET_ENSIGN_RULES: Record<number, Bilingual> = {
  1: {
    en: "The Red Sails start the voyage at level 2.",
    zh: "赤帆在航程开始时即为 2 级。",
  },
  2: {
    en: "Fleet demands are fifteen percent higher.",
    zh: "船队的考核贡金提高一成半。",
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
    en: "Each passed Assessment earns 1 less Fleet Honor.",
    zh: "每次通过考核少得 1 点船队荣誉。",
  },
  8: {
    en: "The Red Sails cap rises to 10, and the Lord strikes twice.",
    zh: "赤帆上限提高到 10 级，赤帆首领劫掠两次。",
  },
};

// The numbers the rules are built on, in one place.
export const FLEET_ENSIGN_STARTING_GOLD = 20;
export const FLEET_ENSIGN_DEMAND_SCALE = 1.15;
export const FLEET_ENSIGN_FAIR_WINDS_PARDONS = 2;
export const FLEET_ENSIGN_RESCUE_SCALE = 1.2;
export const FLEET_ENSIGN_START_RED_SAILS = 2;
export const FLEET_ENSIGN_WRATH_CAP = 10;
export const FLEET_ENSIGN_LORD_STRIKES = 2;
export const FLEET_ENSIGN_RENOWN_STEP = 0.1;

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export function normalizeFleetEnsign(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_FLEET_ENSIGN, Math.floor(value)));
}

// A level the picker and the server both accept: 0 for none, I through
// VIII otherwise.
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

// ========== What each Ensign does ==========
// A level of 0, and every level below an Ensign's own, changes nothing.
export const ensignRedSailsStart = (level: number) =>
  normalizeFleetEnsign(level) >= 1 ? FLEET_ENSIGN_START_RED_SAILS : 0;

export const ensignDemandScale = (level: number) =>
  normalizeFleetEnsign(level) >= 2 ? FLEET_ENSIGN_DEMAND_SCALE : 1;

// Scarce Mercy: a numeric allowance loses one, and an unlimited one
// becomes two, which is the point of the rule on Fair Winds.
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

// Each Ensign raises the voyage's Renown payout by ten percent, stacking,
// so a triumph under Ensign VIII pays eighty percent more.
export const ensignRenownMultiplier = (level: number) =>
  1 + normalizeFleetEnsign(level) * FLEET_ENSIGN_RENOWN_STEP;

// ========== The unlock ladder ==========
// A Fleet Triumph under an Ensign is what opens the next one on that tier.
// No recorded triumph still leaves Ensign I open, exactly as no completed
// seal leaves Seal I open.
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

// ========== The Thin Purses hook ==========
// The one Ensign rule that lands on a captain's own save: starting with
// less Gold. Every other rule lives in the fleet's shared state, so this is
// the only reader the client needs. It is applied once per voyage epoch,
// which the epoch on the hook guards.
export type FleetEnsignEffects = { startPenalty: number };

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

// Writes the starting Gold penalty onto the save. Keeping the same hook
// object when it already matches lets a caller run this on every render
// without writing.
export function applyFleetEnsignEffects(
  save: GameState,
  effects: FleetEnsignEffects,
): void {
  if (save.mode !== "horizon") return;
  const h = save.fleetEnsign;
  const same =
    !!h &&
    h.epoch === save.voyageEpoch &&
    h.startPenalty === effects.startPenalty;
  if (same) return;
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
