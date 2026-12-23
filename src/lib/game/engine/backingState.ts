// =====================================================================
// [MANIFEST 05: Backing] The client side Gold effects of backing another
// captain's loan. The resolution math itself (how much of a pledge is
// actually called on versus returned) is pure and already lives in
// ../backing.ts; this file is only the part that moves money on whichever
// client it runs on.
//
// grantHelperReputation is imported from ./aid rather than duplicated,
// because lending and backing share one per voyage Reputation ceiling.
// =====================================================================
import type { LogLine } from "../logEntry";
import { BACKING_REPUTATION_PER_GOLD } from "../constants";
import {
  ageLenderRenownBonusFor,
  clampAgeLenderRenown,
  type AgeId,
} from "../ages";
import type { GameState } from "../types";
import { grantHelperReputation } from "./aid";

// [MANIFEST 05: Backing] Escrows a pledge immediately, the same escrow on
// commitment timing every other cross player commitment in this game
// already uses. The server (see backing:offer in src/server/realtime/loans.ts)
// is what actually decided how much of the requested pledge a loan still
// has room for, the same relationship venture contributions have with
// their own overflow cap, so amount here is always already the correct,
// server confirmed figure, never the raw request.
export function pledgeBacking(
  state: GameState,
  amount: number,
  logs: LogLine[],
) {
  if (amount <= 0) return;
  if (state.money < amount) {
    logs.push({
      key: "backing.needGold",
      params: { need: amount, have: state.money },
    });
    return;
  }
  state.money -= amount;
  logs.push({ key: "backing.pledged", params: { gold: amount } });
}

// [MANIFEST 05: Backing] The backer's own side of however the loan they
// backed actually resolved. refundAmount is whatever was never called on
// and comes back untouched; calledAmount is whatever genuinely went to
// cover the lender's shortfall and is gone for good. The Reputation bonus
// only applies when nothing at all was called, since that's the case the
// backer's own real risk never actually needed catching, see
// BACKING_REPUTATION_PER_GOLD.
export function receiveBackingOutcome(
  state: GameState,
  refundAmount: number,
  calledAmount: number,
  logs: LogLine[],
  age: AgeId | null = null,
) {
  if (refundAmount > 0) state.money += refundAmount;
  if (calledAmount <= 0) {
    const repGain = grantHelperReputation(
      state,
      Math.floor(refundAmount * BACKING_REPUTATION_PER_GOLD),
      logs,
    );
    logs.push(
      repGain > 0
        ? {
            key: "backing.returnedWithReputation",
            params: { gold: refundAmount, reputation: repGain },
          }
        : { key: "backing.returned", params: { gold: refundAmount } },
    );
  } else if (refundAmount > 0) {
    logs.push({
      key: "backing.partial",
      params: { spent: calledAmount, returned: refundAmount },
    });
  } else {
    logs.push({ key: "backing.full", params: { gold: calledAmount } });
  }
  // [MANIFEST 10: Ages of the Ledger] A backing that returned untouched
  // earns direct Renown on top, banked on the save for the conclusion.
  if (age === "lender") {
    const already = clampAgeLenderRenown(state.ageLenderRenown);
    const bonus = ageLenderRenownBonusFor(refundAmount, calledAmount, already);
    if (bonus > 0) {
      state.ageLenderRenown = already + bonus;
      logs.push({ key: "backing.ageLender", params: { renown: bonus } });
    }
  }
}

// [MANIFEST 05: Backing] The lender's side of a called backing pledge,
// arriving separately from, and in addition to, whatever the borrower
// themselves managed to pay through the ordinary receiveRepayment above.
// From the lender's perspective these are two distinct, unrelated
// captains paying them, so they arrive as two distinct calls rather than
// one merged figure.
export function receiveBackedCoverage(
  state: GameState,
  amount: number,
  backerName: string,
  borrowerName: string,
  logs: LogLine[],
) {
  state.money += amount;
  logs.push({
    key: "backing.covered",
    params: { backer: backerName, gold: amount, borrower: borrowerName },
  });
}
