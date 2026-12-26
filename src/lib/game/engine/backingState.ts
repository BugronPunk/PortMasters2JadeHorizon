import type { LogLine } from "../logEntry";
import { BACKING_REPUTATION_PER_GOLD } from "../constants";
import {
  ageLenderRenownBonusFor,
  clampAgeLenderRenown,
  type AgeId,
} from "../ages";
import type { GameState } from "../types";
import { claimTradeReceipt, escrowGold } from "../trade";
import { grantHelperReputation } from "./aid";

export function pledgeBacking(
  state: GameState,
  amount: number,
  logs: LogLine[],
  debtId?: string,
) {
  escrowGold(state, amount, logs, "backing", debtId && `pledge:${debtId}`);
}

export function receiveBackingOutcome(
  state: GameState,
  refundAmount: number,
  calledAmount: number,
  logs: LogLine[],
  age: AgeId | null = null,
  debtId?: string,
) {
  if (
    !Number.isSafeInteger(refundAmount) ||
    !Number.isSafeInteger(calledAmount) ||
    refundAmount < 0 ||
    calledAmount < 0 ||
    refundAmount + calledAmount === 0
  )
    return;
  if (debtId && !claimTradeReceipt(state, `backing:${debtId}`)) return;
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
  // A backing that returned untouched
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

export function receiveBackedCoverage(
  state: GameState,
  amount: number,
  backerName: string,
  borrowerName: string,
  logs: LogLine[],
  debtId?: string,
) {
  if (!Number.isSafeInteger(amount) || amount < 1) return;
  if (debtId && !claimTradeReceipt(state, `coverage:${debtId}`)) return;
  state.money += amount;
  logs.push({
    key: "backing.covered",
    params: { backer: backerName, gold: amount, borrower: borrowerName },
  });
}
