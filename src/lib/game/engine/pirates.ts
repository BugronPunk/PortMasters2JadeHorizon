import type { LogLine } from "../logEntry";
import {
  difficultyConfig,
  escortRateFor,
  horizonAssessmentRounds,
  horizonLegFor,
  pirateChanceFor,
} from "../difficulty";
import { createRng } from "../rng";
import { sealDoubleFinalRaid, sealRaidBonus } from "../seals";
import type { GameState } from "../types";
import {
  activeEdict,
  fleetEscortCoversPort,
  fleetEscortScale,
  fleetFormationCut,
  fleetRaidWard,
  fleetRaidsAllowed,
  hasCurio,
  hasModule,
  hasOrigin,
  lineLit,
  sailingTogether,
  streamRng,
} from "./core";
import { activeChartTrait } from "./horizon";

export const FORMATION_RAID_CUT = 0.1;
export const FORMATION_RAID_FLOOR = 0.05;

// One reason to show when more than one protection applies. Always
// acknowledge a paid Warship escort so nobody is charged for another.
export function raidProtection(state: GameState) {
  if (fleetEscortCoversPort(state)) return "warship";
  if (!fleetRaidsAllowed(state)) return "quiet";
  if (fleetRaidWard(state)) return "ward";
  if (activeChartTrait(state) === "divine_wind") return "wind";
  return null;
}

// The chance of any one pirate roll succeeding, before Twice Woken.
export function raidChance(state: GameState): number {
  if (raidProtection(state)) return 0;
  const base = pirateChanceFor(
    state.difficulty,
    state.currentRound,
    state.maxRounds,
  );
  const leak = state.brokerTippedPirates
    ? difficultyConfig(state.difficulty).brokerCorruptionRisk
    : 0;
  const waters = activeChartTrait(state) === "pirate_waters" ? 0.1 : 0;
  const smuggler = hasOrigin(state, "smuggler") ? 0.05 : 0;
  const sealed = sealRaidBonus(state.seal);
  let chance = Math.min(1, base + leak + waters + smuggler + sealed);
  if (state.modifierFlags.pirate_risk_discount)
    chance *= 1 - state.modifierFlags.pirate_risk_discount;
  if (hasModule(state, "persian_dome_compass")) chance *= 0.7;
  if (lineLit(state, "southern_seas", 2)) chance *= 0.9;
  // Formation subtracts percentage points after all multiplicative discounts.
  const together = sailingTogether(state);
  const cut = fleetFormationCut(state) ?? FORMATION_RAID_CUT;
  if (together && chance > FORMATION_RAID_FLOOR)
    chance = Math.max(
      FORMATION_RAID_FLOOR,
      chance - cut * (together.ships - 1),
    );
  return chance;
}

// Twice Woken covers the whole final leg.
export function raidsTwice(state: GameState): boolean {
  if (!sealDoubleFinalRaid(state.seal)) return false;
  return (
    state.assessments.some((a) => a.final && a.round === state.currentRound) ||
    state.currentRound >= state.maxRounds ||
    (state.mode === "horizon" &&
      horizonLegFor(state.difficulty, state.currentRound) ===
        horizonAssessmentRounds(state.difficulty).length)
  );
}

// Combined risk across both rolls for the Settlement screen.
export function raidRisk(state: GameState): number {
  const chance = raidChance(state);
  return raidsTwice(state) ? 1 - (1 - chance) ** 2 : chance;
}

export function raidOutcome(state: GameState): { taken: number; left: number } {
  const left = state.modifierFlags.raid_decoy_gold ?? 0;
  if (left > 0) return { taken: 0, left };
  // A purse already in debt has nothing to take, and the debt stays.
  const purse = Math.max(0, state.money);
  return {
    taken: hasModule(state, "watertight_bulkheads")
      ? Math.floor(purse / 2)
      : purse,
    left: 0,
  };
}

export function quietCrossingGold(state: GameState): number {
  return hasCurio(state, "cricket_cage") ? 8 : 0;
}

export function escortCost(state: GameState): number {
  let escortRate = escortRateFor(state.difficulty);
  if (state.modifierFlags.escort_discount)
    escortRate *= 1 - state.modifierFlags.escort_discount;
  if (hasCurio(state, "monsoon_pennant")) escortRate *= 0.5;
  escortRate *= fleetEscortScale(state);
  // A purse pushed into debt by a fine or a tax bill must never turn the
  // escort fee negative, which would pay the captain to hire one.
  return Math.max(0, Math.floor(state.money * escortRate));
}

export function escortAvailable(state: GameState): boolean {
  return (
    !fleetEscortCoversPort(state) && activeEdict(state) !== "admiralty_envoy"
  );
}

export function resolvePirateAttack(state: GameState, logs: LogLine[]) {
  if (state.phase !== 3 || state.gameOver || state.pirateAttackResolved) return;
  state.pirateAttackResolved = true;
  const chance = raidChance(state);
  // Ships in formation compare the same roll against their own odds.
  const together = sailingTogether(state);
  const rng = together
    ? createRng(`${together.raidSeed}:raid`)
    : streamRng(state, "raid");
  let struck = rng() < chance;
  // Twice Woken grants a second look only after a miss, even when
  // Bulkheads or Borrowed Arrows prevent a first hit taking everything.
  if (!struck && raidsTwice(state)) {
    const second = together
      ? createRng(`${together.raidSeed}:raid2`)
      : streamRng(state, "raid2");
    if (second() < chance) {
      struck = true;
      logs.push({ key: "pirates.secondSail" });
    }
  }
  if (struck) {
    const { taken, left } = raidOutcome(state);
    const bulkheads = hasModule(state, "watertight_bulkheads");
    const delta = left - taken;
    state.money += delta;
    state.roundCrossing = {
      result: left > 0 ? "arrows" : bulkheads ? "bulkheads" : "raid",
      delta,
    };
    logs.push(
      left > 0
        ? { key: "pirates.arrows", params: { gold: left } }
        : bulkheads
          ? { key: "pirates.lostHalf", params: { gold: taken } }
          : { key: "pirates.lostAll", params: { gold: taken } },
    );
  } else {
    logs.push({ key: "pirates.clear" });
    const gold = quietCrossingGold(state);
    state.roundCrossing = {
      result: fleetEscortCoversPort(state) ? "covered" : "clear",
      delta: gold,
    };
    if (gold > 0) {
      state.money += gold;
      logs.push({ key: "curio.cricket", params: { gold } });
    }
  }
}

export function hireEscort(state: GameState, logs: LogLine[]) {
  if (state.phase !== 3 || state.gameOver) return;
  if (state.pirateAttackResolved) {
    logs.push({ key: "escort.tooLate" });
    return;
  }
  if (!escortAvailable(state)) {
    if (!fleetEscortCoversPort(state)) logs.push({ key: "escort.forbidden" });
    return;
  }
  const cost = escortCost(state);
  state.money -= cost;
  state.roundCrossing = { result: "escort", delta: -cost };
  state.escortHired = true;
  state.pirateAttackResolved = true;
  logs.push({ key: "escort.hired", params: { gold: cost } });
}
