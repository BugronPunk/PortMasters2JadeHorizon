// =====================================================================
// [FLEET 04b] What the fleet does as the room leaves Settlement, decided in
// one pure function so it can be tested without a server.
//
// Rescues come first, in the order the captains joined, as a captain's own
// bills come before their Assessment: a sailing captain whose purse cannot
// cover this round's bills is rescued by the Treasury if their tier still
// allows a Rescue and the Treasury holds enough, and laid up otherwise. A
// captain whose own Jade Cicada will see them through is left to it. Each
// claimed shortfall is the one their client reported this round, or failing
// that the one their stored save shows, and is never more than the bills
// their stored save shows and any debt its purse is in, so a doctored client
// cannot draw more from the Treasury than its own bills need.
//
// Then, on a leg's last round, the shared Assessment: the Fleet Tribute is
// every captain's share (see fleetShare), paid from what the Treasury holds
// after the rescues, and the fleet moves to its next leg.
// =====================================================================
import type { GameState } from "../types";
import {
  fleetShare,
  type FleetAdvance,
  type FleetLegVerdict,
} from "./assessment";
import { evaluateFleetAudience } from "./audience";
import {
  holdsJadeCicada,
  settlementBills,
  settlementShortfall,
  settlementWages,
} from "./captain";
import { expireFleetCommissions } from "./commissions";
import type { FleetEvent } from "./events";
import { resolveRedSailsLord } from "./redsails";
import {
  beginNextLeg,
  captainsThisLeg,
  fleetFallbackShare,
  fleetLegForRound,
  rescueCaptain,
  settleFleetTribute,
  type FleetState,
} from "./state";
import { fleetTier } from "./tiers";

type FleetSettlement = { verdict: FleetAdvance; events: FleetEvent[] };

export function planFleetSettlement(
  state: FleetState,
  round: number,
  saves: ReadonlyMap<string, GameState | null>,
  reports: ReadonlyMap<string, number>,
): FleetSettlement | null {
  if (state.outcome) return null;
  const events: FleetEvent[] = [];
  const rescues: Record<string, number> = {};
  const laidUp: string[] = [];
  const credits: Record<string, number> = {};

  // [FLEET 06] Open the Stores, given for this round: the Treasury pays up
  // to the target's wages, and the credit rides with the verdict so the
  // target's own settlement can pay the rest. Paid before Rescues, because
  // it lowers what the target is short.
  const stores = state.orders.find(
    (o) =>
      o.leg === state.leg && o.round === round && o.order === "open_stores",
  );
  if (stores?.targetUserId) {
    const target = state.captains.find((c) => c.userId === stores.targetUserId);
    const save = saves.get(stores.targetUserId);
    if (target && target.status === "sailing" && save) {
      try {
        const paid = Math.min(settlementWages(save), state.treasury);
        if (paid > 0) {
          state.treasury -= paid;
          credits[target.userId] = paid;
          events.push({
            kind: "wages_paid",
            userId: target.userId,
            amount: paid,
            treasury: state.treasury,
          });
        }
      } catch {
        // A save that cannot be read pays nothing, like every other rule.
      }
    }
  }

  for (const captain of state.captains) {
    if (state.outcome) break;
    if (captain.status !== "sailing") continue;
    const save = saves.get(captain.userId);
    if (!save) continue;
    // A save that cannot be read is skipped, never allowed to stop the
    // rest of the fleet's settlement or the Assessment after it.
    let shortfall: number;
    try {
      if (holdsJadeCicada(save)) continue;
      const claimed = reports.get(captain.userId) ?? settlementShortfall(save);
      shortfall = Math.min(
        Math.max(0, Math.floor(claimed)),
        settlementBills(save) + Math.max(0, -save.money),
      );
      // [FLEET 06] The wage credit already covers part of those bills.
      shortfall = Math.max(0, shortfall - (credits[captain.userId] ?? 0));
    } catch {
      continue;
    }
    if (!(shortfall > 0)) continue;
    const result = rescueCaptain(state, captain.userId, shortfall);
    if (!result.ok) continue;
    for (const event of result.value) {
      events.push(event);
      if (event.kind === "rescued") rescues[event.userId] = event.amount;
      if (event.kind === "laid_up") laidUp.push(event.userId);
    }
  }

  // [FLEET 07] At the round's end the Lord of the Red Sails strikes the
  // richest ship, unless a Warship shares its port. [FLEET 11] Under the
  // Wrath of the Red Sails he strikes the next richest too. Resolved before
  // the Assessment, so the round he appears in is the round the fleet saw.
  let thefts: FleetAdvance["thefts"];
  if (!state.outcome) {
    // He takes half of what a captain ends the round with, so each purse is
    // reckoned after its bills and after what the Treasury paid toward them.
    // Half of the purse before its bills could be everything left after them.
    const purses = new Map<string, number>();
    for (const captain of state.captains) {
      const save = saves.get(captain.userId);
      if (!save) continue;
      try {
        const paid =
          (rescues[captain.userId] ?? 0) + (credits[captain.userId] ?? 0);
        purses.set(
          captain.userId,
          Math.max(0, save.money + paid - settlementBills(save)),
        );
      } catch {
        // A save whose bills cannot be read keeps its saved purse.
      }
    }
    const lord = resolveRedSailsLord(state, round, saves, purses);
    if (lord) {
      events.push(...lord.events);
      if (lord.thefts.length) thefts = lord.thefts;
    }
  }

  let assessment: FleetLegVerdict | null = null;
  let commissionRefunds: FleetAdvance["commissionRefunds"];
  const at = fleetLegForRound(state.difficulty, round);
  if (!state.outcome && at && at.leg === state.leg) {
    const fallback = fleetFallbackShare(state);
    const shares = captainsThisLeg(state).map((c) => {
      const save = saves.get(c.userId);
      if (!save) return fallback;
      try {
        return fleetShare(save, round) ?? fallback;
      } catch {
        return fallback;
      }
    });
    const tribute = settleFleetTribute(state, shares);
    events.push(...tribute);
    // [FLEET 10] On Monsoon Season the last Tribute is only the first part
    // of the Imperial Audience: the Levy must be complete and the Feat must
    // still stand in the Treasury after the Tribute is paid. Any part
    // failing fails the Audience. A Tribute that failed has already ended
    // the voyage, so the Audience is marked failed and left at that.
    if (
      at.final &&
      fleetTier(state.difficulty).finalTest === "imperial_audience"
    ) {
      if (!state.outcome) events.push(...evaluateFleetAudience(state));
      else if (state.audience) state.audience.passed = false;
    }
    // [FLEET 08] The leg's open Grand Commissions expire as it ends, after
    // the Tribute, so the Emperor is paid first. Every delivered unit is
    // refunded at base price from what the Treasury still holds; each
    // captain's own save receives their share with the verdict.
    const expired = expireFleetCommissions(state, at.leg);
    events.push(...expired.events);
    if (Object.keys(expired.refunds).length)
      commissionRefunds = expired.refunds;
    assessment = {
      leg: at.leg,
      final: at.final,
      result: tribute.some((e) => e.kind === "tribute_paid")
        ? "passed"
        : tribute.some((e) => e.kind === "pardon_used")
          ? "pardoned"
          : "failed",
    };
    if (!state.outcome) events.push(...beginNextLeg(state));
  }

  if (events.length === 0) return null;
  const verdict: FleetAdvance = {
    round,
    assessment,
    rescues,
    laidUp,
    outcome: state.outcome,
    ...(Object.keys(credits).length ? { credits } : {}),
    ...(commissionRefunds ? { commissionRefunds } : {}),
    ...(thefts ? { thefts } : {}),
  };
  state.settled.push(verdict);
  return { verdict, events };
}
