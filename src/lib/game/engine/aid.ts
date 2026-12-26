import type { LogLine } from "../logEntry";
import { AID_REPUTATION_PER_GOLD, helperReputationCapFor } from "../constants";
import type { GameState } from "../types";
import { claimTradeReceipt } from "../trade";

export function receiveLoan(
  state: GameState,
  loan: { id: string; fromUserId: string; fromName: string; amount: number },
  logs: LogLine[],
) {
  if (
    !Number.isSafeInteger(loan.amount) ||
    loan.amount < 1 ||
    state.debts.some((d) => d.id === loan.id) ||
    !claimTradeReceipt(state, `loan:${loan.id}`)
  )
    return;
  state.money += loan.amount;
  state.debts.push({
    id: loan.id,
    counterpartyId: loan.fromUserId,
    counterpartyName: loan.fromName,
    amount: loan.amount,
  });
  logs.push({
    key: "aid.lentToYou",
    params: { name: loan.fromName, gold: loan.amount },
  });
}

// Lending and Backing share a single Reputation cap per voyage.
export function grantHelperReputation(
  state: GameState,
  rawGain: number,
  logs: LogLine[],
): number {
  const cap = helperReputationCapFor(state.difficulty);
  const headroom = Math.max(0, cap - state.helperReputationEarned);
  const granted = Math.min(Math.max(1, rawGain), headroom);
  if (granted <= 0) {
    logs.push({ key: "aid.reputationCapped", params: { cap } });
    return 0;
  }
  state.score += granted;
  state.helperReputationEarned += granted;
  return granted;
}

export function grantLoan(
  state: GameState,
  loan: {
    id: string;
    borrowerId: string;
    borrowerName: string;
    amount: number;
  },
  logs: LogLine[],
) {
  if (
    !Number.isSafeInteger(loan.amount) ||
    loan.amount < 1 ||
    state.money < loan.amount ||
    state.loansGiven.some((l) => l.id === loan.id) ||
    !claimTradeReceipt(state, `loan:${loan.id}`)
  )
    return;
  state.money -= loan.amount;
  // A repayment or redirect can arrive before a missed grant is replayed.
  // The original debit and award still apply, but the loan is already closed.
  if (!state.tradeReceipts?.includes(`repayment:${loan.id}`)) {
    state.loansGiven.push({
      id: loan.id,
      counterpartyId: loan.borrowerId,
      counterpartyName: loan.borrowerName,
      amount: loan.amount,
    });
  }
  const repGain = grantHelperReputation(
    state,
    Math.floor(loan.amount * AID_REPUTATION_PER_GOLD),
    logs,
  );
  if (repGain > 0) {
    logs.push({
      key: "aid.lentForReputation",
      params: {
        name: loan.borrowerName,
        gold: loan.amount,
        reputation: repGain,
      },
    });
  } else {
    logs.push({
      key: "aid.lent",
      params: { name: loan.borrowerName, gold: loan.amount },
    });
  }
}

// Keep the debit until the server acknowledges the repayment.
function recordRepayment(
  state: GameState,
  debt: GameState["debts"][number],
  amount: number,
) {
  if (!claimTradeReceipt(state, `debit:${debt.id}:${amount}`)) return;
  state.money -= amount;
  (state._pendingDebtSettlements ??= []).push({
    lenderId: debt.counterpartyId,
    lenderName: debt.counterpartyName,
    amount,
    debtId: debt.id,
  });
}

export function repayLoan(state: GameState, debtId: string, logs: LogLine[]) {
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) return;
  if (state.money < debt.amount) {
    logs.push({
      key: "aid.cantRepay",
      params: {
        need: debt.amount,
        name: debt.counterpartyName,
        have: state.money,
      },
    });
    return;
  }
  recordRepayment(state, debt, debt.amount);
  state.debts = state.debts.filter((d) => d.id !== debtId);
  logs.push({
    key: "aid.repaid",
    params: { name: debt.counterpartyName, gold: debt.amount },
  });
}

export function receiveRepayment(
  state: GameState,
  debtId: string,
  amount: number,
  fromName: string,
  logs: LogLine[],
) {
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    !claimTradeReceipt(state, `repayment:${debtId}`)
  )
    return;
  state.loansGiven = state.loansGiven.filter((l) => l.id !== debtId);
  state.money += amount;
  logs.push({
    key: "aid.repaidToYou",
    params: { name: fromName, gold: amount },
  });
}

export function clearRedirectedLoan(
  state: GameState,
  debtId: string,
  redirectedToName: string,
  logs: LogLine[],
) {
  if (!claimTradeReceipt(state, `repayment:${debtId}`)) return;
  state.loansGiven = state.loansGiven.filter((l) => l.id !== debtId);
  logs.push({ key: "aid.bequest", params: { name: redirectedToName } });
}

export function settleOutstandingDebts(state: GameState, logs: LogLine[]) {
  if (!state.debts.length) return;
  logs.push({ key: "aid.settling" });
  for (const debt of state.debts) {
    // Never below zero: a purse in debt pays nothing, and the server refuses
    // a negative repayment, which would leave the loan open.
    const paid = Math.max(0, Math.min(state.money, debt.amount));
    // Zero closes the loan and settles any Backing even on a full default.
    recordRepayment(state, debt, paid);
    if (paid < debt.amount) {
      state.defaultedDebt = true;
      logs.push({
        key: "aid.shortfall",
        params: { name: debt.counterpartyName, paid, owed: debt.amount },
      });
    } else {
      logs.push({
        key: "aid.settled",
        params: { name: debt.counterpartyName, gold: paid },
      });
    }
  }
  state.debts = [];
}
