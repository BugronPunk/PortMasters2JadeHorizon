// =====================================================================
// [FLEET 04] The shared Assessment, as it reaches each captain's own save
// (docs/FLEET_PLAN.md, section 5).
//
// A fleet captain's save is a genuine Horizon voyage, so it carries its own
// Assessments. In a fleet they are aligned to the fleet's: every leg is a
// Tribute of the per captain share, and the edicts come from the room rather
// than the captain, so every captain faces the same rule on the same round.
//
// The server settles the Fleet Tribute once, as the room leaves Settlement
// on a leg's last round, and sends the verdict with that phase advance.
// Each client then applies it around its own finishSettlement: before, the
// captain's own Assessment is marked resolved so the Horizon check does not
// also run; after, the captain's save gets exactly what a Horizon Assessment
// would have given: a curio offer on a pass, Under Watch on a Pardon, an
// impounding on a final failure, the Emperor's commendation on a triumph.
// Only exported engine functions and existing ledger lines are used, so the
// engine itself is unchanged.
// =====================================================================
import type { LogLine } from "../logEntry";
import { hasCurio, hasOrigin } from "../engine/core";
import {
  DRAGON_KING_TOLL,
  FINAL_ASSESSMENT_REPUTATION,
  currentAssessment,
  dealCurioOffer,
  layUnderWatch,
  liftAssessmentBurdens,
  rollAssessmentSchedule,
  scaledDemand,
  underWatchLine,
} from "../engine/horizon";
import { impound } from "../engine/lifecycle";
import type { GameState } from "../types";
import type { FleetOutcome } from "./names";
import { fleetTier } from "./tiers";

type FleetAssessmentResult = "passed" | "pardoned" | "failed";

// The shared Assessment's result for a leg.
export type FleetLegVerdict = {
  leg: number;
  final: boolean;
  result: FleetAssessmentResult;
};

// What the server sends with the phase advance out of a fleet's Settlement,
// on any round where the fleet acted: the Gold the Treasury pays toward each
// rescued captain's bills, the captains laid up, and on a leg's last round
// the shared Assessment.
export type FleetAdvance = {
  round: number;
  assessment: FleetLegVerdict | null;
  rescues: Record<string, number>;
  laidUp: string[];
  outcome: FleetOutcome | null;
  // [FLEET 06] Gold the Treasury pays toward a captain's wages (Open the
  // Stores), by user id. Absent outside the order and on verdicts stored
  // before it.
  credits?: Record<string, number>;
  // [FLEET 07] What the Lord of the Red Sails took at the round's end, and
  // from whom. Absent unless he struck this round. Kept for verdicts stored
  // before [FLEET 11], when he could strike only once.
  theft?: { userId: string; amount: number };
  // [FLEET 11] Every strike the Lord made this round, one per captain. The
  // Wrath of the Red Sails Ensign has him strike twice. Absent on every
  // other verdict.
  thefts?: { userId: string; amount: number }[];
  // [FLEET 08] What the Treasury refunds for goods delivered to a commission
  // that expired unfinished, by user id, paid as the leg settles. Absent
  // unless a commission expired this round.
  commissionRefunds?: Record<string, number>;
};

// The seed every captain in a fleet shares for the Assessment schedule: the
// room's, never the captain's own.
function fleetScheduleSeed(roomId: string): string {
  return `${roomId}:fleet`;
}

// The fleet's version of each of this captain's unsettled Assessments: a
// Tribute of the per captain share, under the room's Edict for that leg. It
// leaves the Uncrowned Emperor nothing to choose, so the second demand goes,
// and the rise that pays for the choice goes with it.
function alignedAssessments(state: GameState, roomId: string) {
  const schedule = rollAssessmentSchedule(
    fleetScheduleSeed(roomId),
    state.difficulty,
    state.voyageEpoch,
  );
  const perCaptain = fleetTier(state.difficulty).tributePerCaptain;
  return state.assessments.map((a, i) => {
    if (a.result) return a;
    const edict = schedule[i]?.edict ?? a.edict;
    const gold = perCaptain[i] ?? 0;
    if (
      a.demand.kind === "tribute" &&
      a.demand.gold === gold &&
      a.edict === edict &&
      !a.terms
    )
      return a;
    const aligned = {
      ...a,
      demand: { kind: "tribute" as const, gold },
      edict,
    };
    delete aligned.terms;
    return aligned;
  });
}

// Whether this captain's save still needs aligning, without changing it, so
// a screen can ask before it writes.
export function fleetAlignmentNeeded(
  state: GameState,
  roomId: string,
): boolean {
  if (state.mode !== "horizon" || state.assessments.length === 0) return false;
  return alignedAssessments(state, roomId).some(
    (a, i) => a !== state.assessments[i],
  );
}

// Aligns the captain's own Assessments to the fleet's. Settled Assessments
// are never rewritten. Returns whether anything changed.
export function alignFleetAssessments(
  state: GameState,
  roomId: string,
): boolean {
  if (!fleetAlignmentNeeded(state, roomId)) return false;
  state.assessments = alignedAssessments(state, roomId);
  return true;
}

// This captain's share of the Fleet Tribute on the Assessment that falls on
// this round: the Tribute as their own Assessment card shows it, through
// every one of their own demand modifiers, and the Dragon King's toll for his
// debtor. Read by round rather than as "the
// next one", so a save that has not yet caught up with the fleet's verdict
// still gives the right leg's figure. Null when that Assessment is not an
// aligned Tribute, or the save cannot be read.
export function fleetShare(state: GameState, round: number): number | null {
  const a = state.assessments?.find((x) => x.round === round);
  if (!a) return null;
  const demand = scaledDemand(state, a);
  if (demand.kind !== "tribute") return null;
  return (
    demand.gold + (hasOrigin(state, "dragon_debtor") ? DRAGON_KING_TOLL : 0)
  );
}

// Before finishSettlement: [FLEET 04b] hands this captain any Gold the
// Treasury pays toward their bills, so their own settlement pays in full;
// [FLEET 06] the same for the wages an Open the Stores paid for them; and
// marks this round's own Assessment as settled by the fleet, so the Horizon
// check inside finishSettlement steps aside. Returns whether an Assessment
// was settled, which is when applyFleetVerdictAfter must follow.
export function applyFleetVerdictBefore(
  state: GameState,
  verdict: FleetAdvance,
  userId: string,
): boolean {
  if (state.mode !== "horizon" || String(state.phase) !== "3") return false;
  if (state.currentRound !== verdict.round) return false;
  const rescue = verdict.rescues[userId] ?? 0;
  if (rescue > 0) state.money += rescue;
  const credit = verdict.credits?.[userId] ?? 0;
  if (credit > 0) state.money += credit;
  // [FLEET 08] A commission that expired unfinished pays its delivered goods
  // back at base price before the captain's own settlement runs.
  const refund = verdict.commissionRefunds?.[userId] ?? 0;
  if (refund > 0) state.money += refund;
  const a = currentAssessment(state);
  if (!verdict.assessment || !a || a.result) return false;
  a.result = verdict.assessment.result === "passed" ? "passed" : "failed";
  return true;
}

// After finishSettlement: everything a Horizon Assessment does once it is
// settled, driven by the fleet's verdict, in Horizon's own ledger order. A
// captain whose own bills already ended their voyage this round is left as
// they are.
function applyFleetVerdictAfter(
  state: GameState,
  verdict: FleetAdvance,
  logs: LogLine[],
): void {
  if (state.gameOver) return;
  // finishSettlement has already opened the Shipyard, which a Horizon
  // Assessment only does once it is settled. Its header is set aside and
  // restored last, or left for the curio choice to write, as in Horizon.
  const last = logs[logs.length - 1];
  const shipyardHeader =
    String(state.phase) === "4" &&
    typeof last === "object" &&
    last.key === "shipyard.header"
      ? logs.pop()
      : undefined;
  // The Writ, Under Watch and Owed a Favor each last until this Assessment
  // ends, exactly as settleAssessment lifts them.
  if (hasCurio(state, "imperial_writ")) {
    state.curiosSpent.push("imperial_writ");
    logs.push({ key: "writ.spent" });
  }
  liftAssessmentBurdens(state);
  if (verdict.outcome === "impounded") {
    impound(state, logs);
    return;
  }
  if (verdict.outcome === "triumph") {
    state.score += FINAL_ASSESSMENT_REPUTATION;
    logs.push({ key: "assessment.commends" });
  } else if (verdict.outcome === "completed") {
    logs.push({ key: "assessment.completes" });
  } else if (verdict.assessment?.result === "pardoned") {
    layUnderWatch(state);
    logs.push(underWatchLine(state));
  } else if (
    verdict.assessment?.result === "passed" &&
    !verdict.assessment.final &&
    dealCurioOffer(state, logs)
  ) {
    return;
  }
  if (shipyardHeader !== undefined) logs.push(shipyardHeader);
}

// [FLEET 07] The Lord of the Red Sails takes half the purse from the
// richest ship at the round's end. Applied after the transition, once the
// settlement has paid every bill, so the share is of the purse the captain
// actually ends the round with. A captain he did not strike is untouched.
export function applyFleetTheft(
  state: GameState,
  verdict: FleetAdvance,
  userId: string,
  logs?: LogLine[],
): void {
  // [FLEET 11] A verdict may carry several strikes, one per captain; a row
  // from before them carries the single theft.
  const strikes =
    verdict.thefts && verdict.thefts.length > 0
      ? verdict.thefts
      : verdict.theft
        ? [verdict.theft]
        : [];
  const theft = strikes.find((t) => t.userId === userId);
  if (!theft) return;
  const amount = Math.min(state.money, Math.max(0, Math.floor(theft.amount)));
  if (amount <= 0) return;
  state.money -= amount;
  logs?.push({ key: "fleet.theft", params: { gold: amount } });
}

// The one call usePhaseSync makes: wraps a pending phase transition with the
// fleet's verdict for this captain. With no verdict it returns the
// transition itself, so a harbor that is not a fleet runs exactly what it
// always ran.
export function withFleetVerdict(
  transition: (state: GameState, logs: LogLine[]) => void,
  verdict: FleetAdvance | undefined,
  userId: string,
): (state: GameState, logs: LogLine[]) => void {
  if (!verdict) return transition;
  return (state, logs) => {
    const settled = applyFleetVerdictBefore(state, verdict, userId);
    transition(state, logs);
    if (settled) applyFleetVerdictAfter(state, verdict, logs);
    applyFleetTheft(state, verdict, userId, logs);
  };
}
