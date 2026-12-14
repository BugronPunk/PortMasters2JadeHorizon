// =====================================================================
// [FLEET 09] Fleet Talents 船队天赋 and the Fleet Council 船队会议
// (docs/FLEET_PLAN.md, section 9).
//
// Fleet Honor, earned by passing Assessments and completing Grand
// Commissions, is spent at the Fleet Council: during the Sea Chart of the
// opening round of legs 2 and 3, every captain votes for the next Talent of
// one branch. As the room sets sail the votes are counted and the majority
// buys that Talent, the Flagship (or the host) breaking a tie. A branch is
// bought in order, at 1, 2, 3 and 4 Honor.
//
// Some Talents work inside the server's shared state (a richer commission,
// Treasury interest, an extra Pardon, a lower Tribute, a quiet first round
// of a leg). The rest reach each captain's own save through the optional
// fleetTalents hook, the same guarded shape the Formation, Role and Red
// Sails hooks already use, so nothing here changes a Classic or Horizon
// voyage.
// =====================================================================
import { horizonAssessmentRounds, horizonLegFor } from "../difficulty";
import type { GameState } from "../types";
import type { FleetEvent } from "./events";
import {
  FLEET_TALENT_BRANCHES,
  type Bilingual,
  type FleetTalentBranchId,
} from "./names";
import { fleetTier } from "./tiers";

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

// A branch is bought in order, and its four steps cost 1, 2, 3 and 4 Honor.
export const FLEET_TALENT_COSTS = [1, 2, 3, 4] as const;
export const FLEET_TALENT_MAX_LEVEL = FLEET_TALENT_COSTS.length;

// What the server-side Talents change. The engine-side ones live in the
// hook below.
export const FLEET_TALENT_COMMISSION_SCALE = 0.15;
export const FLEET_TALENT_TREASURY_SHARE = 0.1;
export const FLEET_TALENT_EXTRA_PARDON = 1;
export const FLEET_TALENT_TRIBUTE_SCALE = 0.85;

// What the Fleet Talents hook carries to a captain's own save.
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

// The Talent's own name, from the one table that names all twelve.
export function talentName(id: FleetTalentId): Bilingual {
  const branch = FLEET_TALENT_BRANCHES[talentBranch(id)];
  return branch.talents[talentLevel(id) - 1];
}

// A Talent's Honor cost is its place in its branch.
export function talentCost(id: FleetTalentId): number {
  return FLEET_TALENT_COSTS[talentLevel(id) - 1];
}

export function hasFleetTalent(
  talents: readonly FleetTalentId[],
  id: FleetTalentId,
): boolean {
  return talents.includes(id);
}

// The levels held in one branch, counting only the consecutive run from the
// first, so a damaged list can never skip ahead.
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

// The next Talent a branch can buy, or null once its capstone is held.
export function nextTalentFor(
  talents: readonly FleetTalentId[],
  branch: FleetTalentBranchId,
): FleetTalentId | null {
  const level = branchLevels(talents, branch);
  return level >= FLEET_TALENT_MAX_LEVEL ? null : talentId(branch, level + 1);
}

// Every Talent the Council may vote for right now: the next step of each
// branch that still has one.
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

// Whether a Talent is exactly the next step of its branch: not yet bought,
// and every earlier step held.
export function talentPurchasable(
  talents: readonly FleetTalentId[],
  id: FleetTalentId,
): boolean {
  return nextTalentFor(talents, talentBranch(id)) === id;
}

export type TalentRefusal =
  "unknown_talent" | "talent_owned" | "talent_locked" | "not_enough_honor";

// Buys one Talent with Fleet Honor. Only the Council calls this, after the
// votes are counted; the rules here are the same whenever it is called.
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

// The Talent the Council's votes buy: the most votes wins, and a tie goes to
// the Flagship's vote, then the host's, then the earliest captain in the
// roster who voted for one of the tied Talents. Votes for a Talent the
// branch cannot buy yet are ignored, so a stale or doctored vote can never
// skip a step.
export function councilWinner(
  votes: Readonly<Record<string, FleetTalentId>>,
  captains: readonly { userId: string; role: string | null }[],
  hostId: string | null,
  talents: readonly FleetTalentId[],
): FleetTalentId | null {
  const tally = new Map<FleetTalentId, number>();
  for (const [userId, id] of Object.entries(votes)) {
    if (!captains.some((c) => c.userId === userId)) continue;
    if (!talentPurchasable(talents, id)) continue;
    tally.set(id, (tally.get(id) ?? 0) + 1);
  }
  if (tally.size === 0) return null;
  const best = Math.max(...tally.values());
  const tied = [...tally.entries()]
    .filter(([, votes]) => votes === best)
    .map(([id]) => id);
  if (tied.length === 1) return tied[0];
  const tiedVoteOf = (userId: string | undefined): FleetTalentId | null => {
    if (!userId) return null;
    const vote = votes[userId];
    return vote && tied.includes(vote) ? vote : null;
  };
  const flagship = captains.find((c) => c.role === "flagship")?.userId;
  const flagshipVote = tiedVoteOf(flagship);
  if (flagshipVote) return flagshipVote;
  const hostVote = tiedVoteOf(hostId ?? undefined);
  if (hostVote) return hostVote;
  for (const captain of captains) {
    const vote = tiedVoteOf(captain.userId);
    if (vote) return vote;
  }
  return tied[0];
}

// Counts the Council's votes, buys the winner, and clears the ballot. Only
// the server calls this, as the room leaves the Sea Chart on the opening
// round of a leg, with the harbor's host for the tie break.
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
  );
  state.votes = {};
  if (!winner) return [];
  const bought = buyFleetTalent(state, winner);
  return bought.ok ? [bought.value] : [];
}

// The round the given leg opens on: round 1, then the round after the
// previous leg's Assessment.
export function fleetLegStartRound(difficulty: unknown, leg: number): number {
  if (leg <= 1) return 1;
  const rounds = horizonAssessmentRounds(difficulty);
  return (rounds[leg - 2] ?? 0) + 1;
}

// Whether the Fleet Council sits this leg: the opening rounds of legs 2 and
// 3, and never the first leg or after the final Assessment.
export function councilLegFor(difficulty: unknown, leg: number): boolean {
  return (
    leg >= 2 &&
    leg <= fleetTier(difficulty).legs.length &&
    fleetLegStartRound(difficulty, leg) > 1
  );
}

// What one captain's save needs from the Fleet Talents for a round. Null
// when the captain is not in the fleet.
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

// Whether the save's hook still lacks this round's Talents, without changing
// anything, so a screen can ask before it writes.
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

// Writes the round's Talents onto the save. Keeping the same hook object
// when nothing changed lets a caller apply this on every render without
// writing.
export function applyFleetTalentEffects(
  state: GameState,
  effects: FleetTalentEffects,
): void {
  if (state.mode !== "horizon") return;
  const before = state.fleetTalents;
  const same =
    !!before &&
    before.epoch === state.voyageEpoch &&
    before.round === effects.round &&
    before.extraCargoLots === effects.extraCargoLots &&
    before.vatScale === effects.vatScale &&
    before.formationCut === effects.formationCut &&
    before.freightFloor === effects.freightFloor &&
    before.raidWard === effects.raidWard &&
    before.edictScale === effects.edictScale;
  if (same) return;
  state.fleetTalents = {
    epoch: state.voyageEpoch,
    round: effects.round,
    extraCargoLots: effects.extraCargoLots,
    vatScale: effects.vatScale,
    formationCut: effects.formationCut,
    freightFloor: effects.freightFloor,
    raidWard: effects.raidWard,
    edictScale: effects.edictScale,
  };
}

// Reads a stored Talent list defensively. A branch only counts its
// consecutive run from the first step, so a damaged row can never hold a
// capstone without the steps below it.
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

// Reads a Council ballot defensively: only captains of this fleet, and only
// a Talent their branch can buy next.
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
