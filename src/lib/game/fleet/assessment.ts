import type { LogLine } from "../logEntry";
import { hasCurio, hasOrigin } from "../engine/core";
import {
  DRAGON_KING_TOLL,
  FINAL_ASSESSMENT_REPUTATION,
  currentAssessment,
  dealCurioOffer,
  layUnderWatch,
  liftAssessmentBurdens,
  openingAssessmentLine,
  rollAssessmentSchedule,
  scaledDemand,
  underWatchLine,
} from "../engine/horizon";
import { impound } from "../engine/lifecycle";
import type { GameState } from "../types";
import type { FleetOutcome } from "./names";
import type { FleetState } from "./state";
import { fleetTier } from "./tiers";

type FleetAssessmentResult = "passed" | "pardoned" | "failed";

export type FleetLegVerdict = {
  leg: number;
  final: boolean;
  result: FleetAssessmentResult;
};

export type FleetAdvance = {
  round: number;
  assessment: FleetLegVerdict | null;
  rescues: Record<string, number>;
  laidUp: string[];
  outcome: FleetOutcome | null;
  // Gold the Treasury pays toward a captain's wages (Open the
  // Stores), by user id. Absent outside the order and on verdicts stored
  // before it.
  credits?: Record<string, number>;
  // Older saves recorded only one strike.
  theft?: { userId: string; amount: number };
  // Every strike the Lord made this round, one per captain. The
  // Wrath of the Red Sails Ensign has him strike twice. Absent on every
  // other verdict.
  thefts?: { userId: string; amount: number }[];
  // What the Treasury refunds for goods delivered to a commission
  // that expired unfinished, by user id, paid as the leg settles. Absent
  // unless a commission expired this round.
  commissionRefunds?: Record<string, number>;
};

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

export function fleetAlignmentNeeded(
  state: GameState,
  roomId: string,
): boolean {
  if (state.mode !== "horizon" || state.assessments.length === 0) return false;
  return alignedAssessments(state, roomId).some(
    (a, i) => a !== state.assessments[i],
  );
}

function tributeShare(state: GameState, gold: number): number {
  return gold + (hasOrigin(state, "dragon_debtor") ? DRAGON_KING_TOLL : 0);
}

export function alignFleetAssessments(
  state: GameState,
  roomId: string,
  logs?: LogLine[],
): boolean {
  if (state.mode !== "horizon" || state.assessments.length === 0) return false;
  const aligned = alignedAssessments(state, roomId);
  let changed = aligned.some((a, i) => a !== state.assessments[i]);
  if (changed) state.assessments = aligned;
  // The personal roll can already match every shared figure. The payer
  // still changes, and the Emperor has no personal terms to choose.
  if (logs && state.currentRound === 1) {
    for (const [i, line] of logs.entries()) {
      if (line.key === "origin.chosen")
        logs[i] = { key: "origin.fleetChosen", params: line.params };
      if (line.key === "origin.terms") logs[i] = { key: "origin.fleetTerms" };
      if (
        line.key === "assessments.line" ||
        line.key === "assessments.termsLine"
      ) {
        const a = state.assessments.find((x) => x.round === line.params.round);
        if (!a || a.result) continue;
        const opening = openingAssessmentLine(state, a);
        if (
          opening.key === "assessments.line" &&
          opening.params.demand.kind === "tribute"
        )
          logs[i] = {
            key: "assessments.fleetShare",
            params: {
              round: a.round,
              final: a.final,
              gold: tributeShare(state, opening.params.demand.gold),
            },
          };
      }
      if (logs[i] !== line) changed = true;
    }
  }
  return changed;
}

export function fleetShare(
  state: GameState,
  round: number,
  settled: readonly FleetAdvance[] = [],
): number | null {
  const a = state.assessments?.find((x) => x.round === round);
  if (!a) return null;
  // A leg opens on the server just before clients receive its predecessor's
  // verdict. Project that transition only until the captain catches up.
  const prior = settled.find((v) => v.assessment?.leg === a.leg - 1);
  if (
    prior &&
    state.currentRound <= prior.round &&
    (!state.assessments.find((x) => x.round === prior.round)?.result ||
      state.outcome === "bankrupt")
  ) {
    state = {
      ...state,
      burdens: [...state.burdens],
      curiosSpent: [...state.curiosSpent],
    };
    if (hasCurio(state, "imperial_writ"))
      state.curiosSpent.push("imperial_writ");
    liftAssessmentBurdens(state);
    if (prior.assessment?.result === "pardoned") layUnderWatch(state);
  }
  const demand = scaledDemand(state, a);
  if (demand.kind !== "tribute") return null;
  return tributeShare(state, demand.gold);
}

function applyFleetVerdictBefore(
  state: GameState,
  verdict: FleetAdvance,
  userId: string,
): boolean {
  if (state.mode !== "horizon" || String(state.phase) !== "3") return false;
  if (state.currentRound !== verdict.round) return false;
  const rescue = verdict.rescues[userId] ?? 0;
  if (rescue > 0) state.money += rescue;
  const credit = verdict.credits?.[userId] ?? 0;
  if (credit > 0) {
    // If the unpaid balance still causes bankruptcy, only personal Gold
    // may go to a lender. The Treasury has already paid the artisans.
    state.workerWages += credit;
    state.roundCosts += credit;
  }
  const a = currentAssessment(state);
  if (!verdict.assessment || !a || a.result) return false;
  a.result = verdict.assessment.result === "passed" ? "passed" : "failed";
  return true;
}

function expireAssessmentEffects(state: GameState, logs: LogLine[]) {
  if (hasCurio(state, "imperial_writ")) {
    state.curiosSpent.push("imperial_writ");
    logs.push({ key: "writ.spent" });
  }
  liftAssessmentBurdens(state);
}

// A ship laid up earlier no longer receives the Settlement advance. A
// terminal Assessment has no rejoin to close its demand on that ship.
export function pendingLaidUpAssessment(
  state: GameState,
  fleet: FleetState,
  userId: string,
) {
  if (
    state.mode !== "horizon" ||
    !state.gameOver ||
    state.outcome !== "bankrupt" ||
    !fleet.outcome ||
    !fleet.captains.some(
      (c) => c.userId === userId && c.status === "laid_up",
    ) ||
    !fleet.settled.some(
      (v) => v.round === state.currentRound && v.laidUp.includes(userId),
    )
  )
    return null;
  const end = fleet.settled.find(
    (v) => v.outcome === fleet.outcome && v.round >= state.currentRound,
  );
  if (!end?.assessment) return null;
  const card = state.assessments.find(
    (a) => a.round === end.round && a.leg === end.assessment?.leg,
  );
  if (!card) return null;
  // A prior client could save the verdict without expiring its effects.
  if (card.result && !hasCurio(state, "imperial_writ")) {
    const after = { ...state };
    liftAssessmentBurdens(after);
    if (after.burdens.length === state.burdens.length) return null;
  }
  return { card, result: end.assessment.result };
}

export function applyLaidUpAssessment(
  state: GameState,
  fleet: FleetState,
  userId: string,
  logs: LogLine[],
) {
  const pending = pendingLaidUpAssessment(state, fleet, userId);
  if (!pending) return;
  pending.card.result ??= pending.result === "passed" ? "passed" : "failed";
  expireAssessmentEffects(state, logs);
}

// After finishSettlement, close the demand even for a newly laid-up ship.
// Only captains still sailing receive the reward or personal impoundment.
function applyFleetVerdictAfter(
  state: GameState,
  verdict: FleetAdvance,
  logs: LogLine[],
  userId: string,
  settled: boolean,
): void {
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
  // Match the server's order. Neither refunds nor the final loan collection
  // can change the purse the Lord struck, or undo a layup already decided.
  applyFleetTheft(state, verdict, userId, logs);
  if (!state.gameOver || verdict.outcome)
    state.money += verdict.commissionRefunds?.[userId] ?? 0;
  else if (state.outcome === "bankrupt" && verdict.laidUp.includes(userId))
    state.fleetLayupPurse = state.money;
  if (settled) expireAssessmentEffects(state, logs);
  if (!settled || state.gameOver) {
    if (shipyardHeader) logs.push(shipyardHeader);
    return;
  }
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

export function applyFleetTheft(
  state: GameState,
  verdict: FleetAdvance,
  userId: string,
  logs?: LogLine[],
): void {
  // A verdict may carry several strikes, one per captain; a row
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

export function withFleetVerdict(
  transition: (state: GameState, logs: LogLine[]) => void,
  verdict: FleetAdvance | undefined,
  userId: string,
): (state: GameState, logs: LogLine[]) => void {
  if (!verdict) return transition;
  return (state, logs) => {
    // A duplicate or late advance must not collect a second theft. Where
    // this verdict does not apply, let the ordinary phase guard decide.
    if (
      state.mode !== "horizon" ||
      state.phase !== 3 ||
      state.gameOver ||
      state.currentRound !== verdict.round
    ) {
      return transition(state, logs);
    }
    const settled = applyFleetVerdictBefore(state, verdict, userId);
    transition(state, logs);
    applyFleetVerdictAfter(state, verdict, logs, userId, settled);
  };
}
