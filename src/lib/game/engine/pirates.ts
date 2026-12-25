// =====================================================================
// The one risk the settlement phase turns on: whether raiders find the
// hold this round, and the escort a captain can buy to rule that out.
//
// Both are resolved by the same one shot latch, state.pirateAttackResolved,
// which is why they belong together. Whichever runs first closes the
// round's waters, so hiring an escort after the roll is refused and rolling
// again after an escort cannot happen.
// =====================================================================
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

// [FLEET 05] Ships sailing together in a Fleet Voyage: the raid odds fall 10
// points for each other ship at the port, never below 5%, and odds already
// below 5% are left alone. Only reached through sailingTogether, which is
// null outside a Fleet Voyage.
export const FORMATION_RAID_CUT = 0.1;
export const FORMATION_RAID_FLOOR = 0.05;

// This round's true raid odds, every modifier included. The Settlement
// screen quotes this same figure, so the odds a captain reads are the odds
// they are rolled against; it used to work the number out on its own and
// leave out the Deep Sea Escort Pact and the Persian Dome Compass.
export function raidChance(state: GameState): number {
  // [FLEET 07] Quiet Seas keep the pirates in port, and a Warship's escort
  // covers every ship at its port: either way this round's odds are none.
  // [FLEET 09] Seamanship IV drives the first raid of each leg off.
  if (!fleetRaidsAllowed(state) || fleetEscortCoversPort(state)) return 0;
  if (fleetRaidWard(state)) return 0;
  // [HORIZON 02] The Divine Wind keeps every raider out of its bay.
  if (activeChartTrait(state) === "divine_wind") return 0;
  // [DIFFICULTY] Raid odds come from the room's tier, stepping up past the
  // midpoint on the harder tiers (see pirateChanceFor). A raid still takes
  // every coin, so severity is unchanged; only the odds move.
  const base = pirateChanceFor(
    state.difficulty,
    state.currentRound,
    state.maxRounds,
  );
  // A corrupt broker's leak (see purchaseIntel) adds a one time bump on top.
  const leak = state.brokerTippedPirates
    ? difficultyConfig(state.difficulty).brokerCorruptionRisk
    : 0;
  // [HORIZON 02] Pirate Waters add 10 points to the roll, before the
  // discounts below scale what remains. The chart card promises the same
  // figure this function rolls against.
  const waters = activeChartTrait(state) === "pirate_waters" ? 0.1 : 0;
  // [HORIZON 07] A smuggler's cargo draws more attention: 5 points added
  // before the discounts below, the same shape as Pirate Waters.
  const smuggler = hasOrigin(state, "smuggler") ? 0.05 : 0;
  // [HORIZON 08] Restless Waters adds five points, before the discounts, the
  // same place Smuggler and Pirate Waters already add theirs.
  const sealed = sealRaidBonus(state.seal);
  let chance = Math.min(1, base + leak + waters + smuggler + sealed);
  if (state.modifierFlags.pirate_risk_discount)
    chance *= 1 - state.modifierFlags.pirate_risk_discount;
  if (hasModule(state, "persian_dome_compass")) chance *= 0.7;
  // [HORIZON 05] The Southern Seas line trims a tenth off what is left, the
  // same multiplicative shape as the boon and module discounts above.
  if (lineLit(state, "southern_seas", 2)) chance *= 0.9;
  // [FLEET 05] Last, so the cut is in points of the odds the captain would
  // otherwise face, the way the Formation table states it. [FLEET 09]
  // Seamanship II deepens the cut to 15 points per extra ship.
  const together = sailingTogether(state);
  const cut = fleetFormationCut(state) ?? FORMATION_RAID_CUT;
  if (together && chance > FORMATION_RAID_FLOOR)
    chance = Math.max(
      FORMATION_RAID_FLOOR,
      chance - cut * (together.ships - 1),
    );
  return chance;
}

// What a raid would do to the purse right now. It takes every coin, or half
// of them from a hold with Watertight Bulkheads. Borrowed Arrows turns it
// around: nothing is taken, and the arrows are worth Gold. The Settlement
// screen describes the raid from this, and resolvePirateAttack applies it.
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

// [HORIZON 04] What the Cricket Cage brings for a quiet round without an
// escort.
export const CRICKET_CAGE_GOLD = 8;

// What an escort costs right now, the Deep Sea Escort Pact included. Shared
// with the Settlement screen's button for the same reason as raidChance.
export function escortCost(state: GameState): number {
  let escortRate = escortRateFor(state.difficulty);
  if (state.modifierFlags.escort_discount)
    escortRate *= 1 - state.modifierFlags.escort_discount;
  // [HORIZON 04] Monsoon Pennant: escorts cost half.
  if (hasCurio(state, "monsoon_pennant")) escortRate *= 0.5;
  // [FLEET 06] The Warship's escorts cost half, on top of everything else.
  escortRate *= fleetEscortScale(state);
  // A purse pushed into debt by a fine or a tax bill must never turn the
  // escort fee negative, which would pay the captain to hire one.
  return Math.max(0, Math.floor(state.money * escortRate));
}

// [HORIZON 03] Whether an escort can be hired at all this round. The
// Admiralty Envoy's Edict forbids it; the Settlement screen reads this to
// leave the escort button out rather than offer one the engine would refuse.
export function escortAvailable(state: GameState): boolean {
  return activeEdict(state) !== "admiralty_envoy";
}

// Resolved once per round, right after production and before wages or
// maintenance come due, so a hit here can be exactly what tips a captain
// into needing a financial aid request. Personal luck, the same as the
// Salvage Crane refund or the Tax Evasion audit elsewhere in the engine:
// rolled client side, never a room wide checkpoint.
export function resolvePirateAttack(state: GameState, logs: LogLine[]) {
  if (state.pirateAttackResolved) return;
  state.pirateAttackResolved = true;
  const chance = raidChance(state);
  // [HORIZON 10] The roll is seeded per round, so a reload cannot reroll a
  // result the captain already saw.
  // [FLEET 05] Ships sailing together share one roll: every ship at the port
  // draws the same number, each against its own odds.
  const together = sailingTogether(state);
  const rng = together
    ? createRng(`${together.raidSeed}:raid`)
    : streamRng(state, "raid");
  const finalLeg =
    state.assessments.some((a) => a.final && a.round === state.currentRound) ||
    state.currentRound >= state.maxRounds ||
    (state.mode === "horizon" &&
      horizonLegFor(state.difficulty, state.currentRound) ===
        horizonAssessmentRounds(state.difficulty).length);
  let struck = rng() < chance;
  // [HORIZON 08] Twice Woken: across the whole final leg the pirates get a
  // second chance if the first found nothing. A first hit already took
  // everything, so the second roll is only meaningful after a miss. The
  // final Assessment check above still covers a hand built save whose last
  // demand sits on an earlier round.
  if (!struck && sealDoubleFinalRaid(state.seal) && finalLeg) {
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
    state.money += left - taken;
    logs.push(
      left > 0
        ? { key: "pirates.arrows", params: { gold: left } }
        : hasModule(state, "watertight_bulkheads")
          ? { key: "pirates.lostHalf", params: { gold: taken } }
          : { key: "pirates.lostAll", params: { gold: taken } },
    );
  } else {
    logs.push({ key: "pirates.clear" });
    if (hasCurio(state, "cricket_cage")) {
      state.money += CRICKET_CAGE_GOLD;
      logs.push({ key: "curio.cricket", params: { gold: CRICKET_CAGE_GOLD } });
    }
  }
}

// Guarantees safety from the roll above for a share of current Gold,
// instead of risking it. Only available before the attack resolves;
// resolving it the other way (the function above) is what closes this
// off for the round, same as resolving it here closes off that one.
export function hireEscort(state: GameState, logs: LogLine[]) {
  if (state.pirateAttackResolved) {
    logs.push({ key: "escort.tooLate" });
    return;
  }
  if (!escortAvailable(state)) {
    logs.push({ key: "escort.forbidden" });
    return;
  }
  const cost = escortCost(state);
  state.money -= cost;
  state.escortHired = true;
  state.pirateAttackResolved = true;
  logs.push({ key: "escort.hired", params: { gold: cost } });
}
