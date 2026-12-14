// =====================================================================
// [FLEET 01] Fleet Voyage tiers (docs/FLEET_PLAN.md, section 3).
//
// The base numbers (legs, starting Gold, maintenance, Tribute, Renown) are
// read from the existing difficulty and Horizon tables rather than copied,
// so a retune there carries over to Fleet. Only the rules Fleet adds are
// written here. Fleet reads those tables and never writes them, and nothing
// in an existing mode imports this folder.
// =====================================================================
import {
  DIFFICULTIES,
  HORIZON_LEGS,
  normalizeDifficulty,
  type Difficulty,
} from "../difficulty";

export const FLEET_MIN_CAPTAINS = 2;
export const FLEET_MAX_CAPTAINS = 4;

// The Gold a laid up captain rejoins with at the start of the next leg.
export const LAID_UP_RETURN_GOLD = 30;

export type RescuePolicy =
  { per: "unlimited" } | { per: "leg" | "voyage"; count: number };

type FleetRules = {
  // Failed Assessments the fleet may survive. "unlimited" never impounds.
  pardons: number | "unlimited";
  rescues: RescuePolicy;
  redSailsCap: number;
  commissionsPerLeg: number;
  fleetTidings: boolean;
  finalTest: "assessment" | "imperial_audience";
};

const FLEET_RULES: Record<Difficulty, FleetRules> = {
  fair_winds: {
    pardons: "unlimited",
    rescues: { per: "unlimited" },
    redSailsCap: 5,
    commissionsPerLeg: 1,
    fleetTidings: false,
    finalTest: "assessment",
  },
  open_waters: {
    pardons: 1,
    rescues: { per: "leg", count: 1 },
    redSailsCap: 8,
    commissionsPerLeg: 1,
    fleetTidings: true,
    finalTest: "assessment",
  },
  monsoon: {
    pardons: 0,
    rescues: { per: "voyage", count: 1 },
    redSailsCap: 10,
    commissionsPerLeg: 2,
    fleetTidings: true,
    finalTest: "imperial_audience",
  },
};

export type FleetTier = FleetRules & {
  difficulty: Difficulty;
  legs: readonly number[];
  startingGold: number;
  maintenance: number;
  tributePerCaptain: readonly number[];
  renownMultiplier: number;
};

export function fleetTier(difficulty: unknown): FleetTier {
  const tier = normalizeDifficulty(difficulty);
  const base = DIFFICULTIES[tier];
  const horizon = HORIZON_LEGS[tier];
  return {
    difficulty: tier,
    ...FLEET_RULES[tier],
    legs: horizon.legs,
    startingGold: base.startingGold,
    maintenance: base.maintenance,
    tributePerCaptain: horizon.tribute,
    renownMultiplier: base.renownXpMultiplier,
  };
}
