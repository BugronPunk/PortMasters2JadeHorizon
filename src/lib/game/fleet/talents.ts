import { horizonAssessmentRounds, horizonLegFor } from "../difficulty";
import type { GameState } from "../types";
import type { FleetEvent } from "./events";
import {
  FLEET_TALENT_BRANCHES,
  type Bilingual,
  type FleetTalentBranchId,
} from "./names";

export const FLEET_TALENT_IDS = [
  "commerce_1",
  "commerce_2",
  "commerce_3",
  "commerce_4",
  "seamanship_1",
  "seamanship_2",
  "seamanship_3",
  "seamanship_4",
  "diplomacy_1",
  "diplomacy_2",
  "diplomacy_3",
  "diplomacy_4",
] as const;

export type FleetTalentId = (typeof FLEET_TALENT_IDS)[number];

export const FLEET_TALENT_BRANCH_IDS: readonly FleetTalentBranchId[] = [
  "commerce",
  "seamanship",
  "diplomacy",
];

export const FLEET_TALENT_COSTS = [1, 2, 3, 4] as const;
export const FLEET_TALENT_MAX_LEVEL = FLEET_TALENT_COSTS.length;

export const FLEET_TALENT_COMMISSION_SCALE = 0.15;
export const FLEET_TALENT_TREASURY_SHARE = 0.1;
export const FLEET_TALENT_EXTRA_PARDON = 1;
export const FLEET_TALENT_TRIBUTE_SCALE = 0.85;

export const FLEET_TALENT_EXTRA_LOTS = 1;
export const FLEET_TALENT_VAT_SCALE = 0.5;
export const FLEET_TALENT_FORMATION_CUT = 0.15;
export const FLEET_TALENT_FREIGHT_FLOOR = 3;
export const FLEET_TALENT_EDICT_SCALE = 0.5;

export function isFleetTalentId(raw: unknown): raw is FleetTalentId {
  return (
    typeof raw === "string" &&
    (FLEET_TALENT_IDS as readonly string[]).includes(raw)
  );
}

export function talentBranch(id: FleetTalentId): FleetTalentBranchId {
  return id.slice(0, id.lastIndexOf("_")) as FleetTalentBranchId;
}

export function talentLevel(id: FleetTalentId): number {
  return Number(id.slice(id.lastIndexOf("_") + 1));
}

export function talentId(
  branch: FleetTalentBranchId,
  level: number,
): FleetTalentId {
  return `${branch}_${level}` as FleetTalentId;
}

export function talentName(id: FleetTalentId): Bilingual {
  const branch = FLEET_TALENT_BRANCHES[talentBranch(id)];
  return branch.talents[talentLevel(id) - 1];
}

export function talentCost(id: FleetTalentId): number {
  return FLEET_TALENT_COSTS[talentLevel(id) - 1];
}

export function hasFleetTalent(
  talents: readonly FleetTalentId[],
  id: FleetTalentId,
): boolean {
  return talents.includes(id);
}

function branchLevels(
  talents: readonly FleetTalentId[],
  branch: FleetTalentBranchId,
): number {
  let level = 0;
  while (level < FLEET_TALENT_MAX_LEVEL) {
    if (!talents.includes(talentId(branch, level + 1))) break;
    level += 1;
  }
  return level;
}

export function nextTalentFor(
  talents: readonly FleetTalentId[],
  branch: FleetTalentBranchId,
): FleetTalentId | null {
  const level = branchLevels(talents, branch);
  return level >= FLEET_TALENT_MAX_LEVEL ? null : talentId(branch, level + 1);
}

export function availableTalents(
  talents: readonly FleetTalentId[],
): FleetTalentId[] {
  const out: FleetTalentId[] = [];
  for (const branch of FLEET_TALENT_BRANCH_IDS) {
    const next = nextTalentFor(talents, branch);
    if (next) out.push(next);
  }
  return out;
}

export function talentPurchasable(
  talents: readonly FleetTalentId[],
  id: FleetTalentId,
): boolean {
  return nextTalentFor(talents, talentBranch(id)) === id;
}

type TalentRefusal =
  "unknown_talent" | "talent_owned" | "talent_locked" | "not_enough_honor";

export function buyFleetTalent(
  state: {
    outcome: unknown;
    honor: number;
    talents: FleetTalentId[];
  },
  id: FleetTalentId,
): { ok: true; value: FleetEvent } | { ok: false; reason: TalentRefusal } {
  if (state.outcome) return { ok: false, reason: "unknown_talent" };
  if (state.talents.includes(id)) return { ok: false, reason: "talent_owned" };
  if (!talentPurchasable(state.talents, id))
    return { ok: false, reason: "talent_locked" };
  const cost = talentCost(id);
  if (state.honor < cost) return { ok: false, reason: "not_enough_honor" };
  state.honor -= cost;
  state.talents.push(id);
  return {
    ok: true,
    value: {
      kind: "talent_purchased",
      talent: id,
      cost,
      honor: state.honor,
    },
  };
}

// The choice a fleet's votes settle on: the most votes wins, and a tie goes
// to the Flagship's vote, then the host's, then the earliest captain in the
// roster who voted for one of the tied choices. Votes from outside the
// roster, and for a choice that is not open, are ignored. Null when nobody
// cast a vote that counts.
export function fleetVoteWinner<T extends string>(
  votes: Readonly<Record<string, T>>,
  captains: readonly { userId: string; role: string | null; status?: string }[],
  hostId: string | null,
  open: (choice: T) => boolean,
): T | null {
  const tally = new Map<T, number>();
  const voters = captains.filter((c) => c.status !== "laid_up");
  for (const [userId, choice] of Object.entries(votes)) {
    if (!voters.some((c) => c.userId === userId) || !open(choice)) continue;
    tally.set(choice, (tally.get(choice) ?? 0) + 1);
  }
  const best = Math.max(...tally.values());
  const tied = [...tally.keys()].filter((c) => tally.get(c) === best);
  const tieBreakers = [
    voters.find((c) => c.role === "flagship")?.userId,
    voters.find((c) => c.userId === hostId)?.userId,
    ...voters.map((c) => c.userId),
  ];
  for (const userId of tieBreakers) {
    const vote = userId ? votes[userId] : undefined;
    if (vote && tied.includes(vote)) return vote;
  }
  return tied[0] ?? null;
}

export function councilWinner(
  votes: Readonly<Record<string, FleetTalentId>>,
  captains: readonly { userId: string; role: string | null }[],
  hostId: string | null,
  talents: readonly FleetTalentId[],
  honor: number,
): FleetTalentId | null {
  return fleetVoteWinner(
    votes,
    captains,
    hostId,
    (id) => talentPurchasable(talents, id) && talentCost(id) <= honor,
  );
}

export function resolveFleetCouncil(
  state: {
    outcome: unknown;
    honor: number;
    talents: FleetTalentId[];
    votes: Record<string, FleetTalentId>;
    councilLeg: number;
    captains: readonly { userId: string; role: string | null }[];
  },
  hostId: string | null,
): FleetEvent[] {
  state.councilLeg = 0;
  if (state.outcome) {
    state.votes = {};
    return [];
  }
  const winner = councilWinner(
    state.votes,
    state.captains,
    hostId,
    state.talents,
    state.honor,
  );
  state.votes = {};
  if (!winner) return [];
  const bought = buyFleetTalent(state, winner);
  return bought.ok ? [bought.value] : [];
}

export function fleetLegStartRound(difficulty: unknown, leg: number): number {
  if (leg <= 1) return 1;
  const rounds = horizonAssessmentRounds(difficulty);
  return (rounds[leg - 2] ?? 0) + 1;
}

// A Council buys at most one step. Include the current leg only while
// its ballot has yet to resolve, including the Shipyard before its chart.
export function fleetCouncilsLeft(state: {
  difficulty: unknown;
  leg: number;
  councilLeg: number;
  outcome: unknown;
}): number {
  if (state.outcome) return 0;
  const future = horizonAssessmentRounds(state.difficulty).length - state.leg;
  return future + Number(state.leg > 1 && state.councilLeg === state.leg);
}

export type FleetTalentEffects = {
  round: number;
  // Commerce I: one extra cargo lot.
  extraCargoLots: number;
  // Commerce III: VAT as a multiplier of the usual charge.
  vatScale: number;
  // Seamanship II: points cut from a convoy's raid odds per extra ship, or
  // 0 to keep the usual cut.
  formationCut: number;
  // Seamanship III: the freight floor, or 0 for none.
  freightFloor: number;
  // Seamanship IV: this round's raid is driven off, on a leg's first round.
  raidWard: boolean;
  // Diplomacy II: edict price effects as a multiplier, 0.5 half.
  edictScale: number;
};

export function fleetTalentEffects(
  state: {
    difficulty: unknown;
    talents: readonly FleetTalentId[];
    captains: readonly { userId: string }[];
  },
  userId: string,
  round: number,
): FleetTalentEffects | null {
  if (!state.captains.some((c) => c.userId === userId)) return null;
  const talents = state.talents;
  const leg = horizonLegFor(state.difficulty, round);
  return {
    round,
    extraCargoLots: hasFleetTalent(talents, "commerce_1")
      ? FLEET_TALENT_EXTRA_LOTS
      : 0,
    vatScale: hasFleetTalent(talents, "commerce_3")
      ? FLEET_TALENT_VAT_SCALE
      : 1,
    formationCut: hasFleetTalent(talents, "seamanship_2")
      ? FLEET_TALENT_FORMATION_CUT
      : 0,
    freightFloor: hasFleetTalent(talents, "seamanship_3")
      ? FLEET_TALENT_FREIGHT_FLOOR
      : 0,
    raidWard:
      hasFleetTalent(talents, "seamanship_4") &&
      round === fleetLegStartRound(state.difficulty, leg),
    edictScale: hasFleetTalent(talents, "diplomacy_2")
      ? FLEET_TALENT_EDICT_SCALE
      : 1,
  };
}

export function fleetTalentNeeded(
  state: GameState,
  effects: FleetTalentEffects,
): boolean {
  if (state.mode !== "horizon") return false;
  const h = state.fleetTalents;
  return (
    !h ||
    h.epoch !== state.voyageEpoch ||
    h.round !== effects.round ||
    h.extraCargoLots !== effects.extraCargoLots ||
    h.vatScale !== effects.vatScale ||
    h.formationCut !== effects.formationCut ||
    h.freightFloor !== effects.freightFloor ||
    h.raidWard !== effects.raidWard ||
    h.edictScale !== effects.edictScale
  );
}

export function applyFleetTalentEffects(
  state: GameState,
  effects: FleetTalentEffects,
): void {
  if (!fleetTalentNeeded(state, effects)) return;
  state.fleetTalents = { epoch: state.voyageEpoch, ...effects };
}

export function normalizeFleetTalents(raw: unknown): FleetTalentId[] {
  if (!Array.isArray(raw)) return [];
  const out: FleetTalentId[] = [];
  for (const v of raw) {
    if (!isFleetTalentId(v)) continue;
    const branch = talentBranch(v);
    const level = talentLevel(v);
    if (level !== branchLevels(out, branch) + 1) continue;
    out.push(v);
  }
  return out;
}

export function normalizeFleetVotes(
  raw: unknown,
  captains: readonly { userId: string }[],
  talents: readonly FleetTalentId[],
): Record<string, FleetTalentId> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const members = new Set(captains.map((c) => c.userId));
  const available = availableTalents(talents);
  const out: Record<string, FleetTalentId> = {};
  for (const [userId, id] of Object.entries(raw as Record<string, unknown>)) {
    if (!members.has(userId)) continue;
    if (!isFleetTalentId(id) || !available.includes(id)) continue;
    out[userId] = id;
  }
  return out;
}
