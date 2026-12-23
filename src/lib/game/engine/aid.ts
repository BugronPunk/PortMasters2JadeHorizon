// =====================================================================
// Loans between captains: the local Gold and ledger half of each step.
//
// A loan is real cross player state, the same category of problem as a
// barter trade. Both sides need to agree it happened, but neither side's
// Gold total is the server's to know, so posting a request and finding a
// captain to help happen over the aid:* socket events
// (src/server/realtime/aid.ts, src/lib/useAid.ts) while the functions here
// only move the money on whichever client they run on.
//
// grantHelperReputation lives here rather than in ./backingState because
// lending and backing deliberately share one per voyage Reputation
// ceiling: two separate ceilings would just move the exploit from
// whichever is capped to whichever is not. ./backingState imports it.
// =====================================================================
import type { LogLine } from "../logEntry";
import { AID_REPUTATION_PER_GOLD, helperReputationCapFor } from "../constants";
import type { GameState } from "../types";

// The borrower's side: the Gold arrives and the debt goes on their ledger.
export function receiveLoan(
  state: GameState,
  loan: { id: string; fromUserId: string; fromName: string; amount: number },
  logs: LogLine[],
) {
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

// Reputation earned by helping another captain, whether by lending (see
// grantLoan) or by backing someone else's loan (see receiveBackingOutcome).
// Both share one per voyage ceiling rather than having one each, because
// two separate ceilings would just move the exploit from whichever is
// capped to whichever is not. Returns what was actually granted, which can
// be zero once the ceiling is reached, so the caller can word its own log
// line honestly rather than claiming Reputation the captain did not get.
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
  state.money -= loan.amount;
  state.loansGiven.push({
    id: loan.id,
    counterpartyId: loan.borrowerId,
    counterpartyName: loan.borrowerName,
    amount: loan.amount,
  });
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

// Voluntary, captain initiated repayment. The caller (GameRoom.tsx) reads
// the debt's amount and lender from state.debts before calling this, the
// same already known values pattern the Barter panel uses for posting
// an offer, so it can relay the matching aid:repay itself right after.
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
  state.money -= debt.amount;
  state.debts = state.debts.filter((d) => d.id !== debtId);
  logs.push({
    key: "aid.repaid",
    params: { name: debt.counterpartyName, gold: debt.amount },
  });
}

// The lender's side of either a voluntary repayment or a forced one (see
// settleOutstandingDebts below); both arrive the same way, over aid:repay.
export function receiveRepayment(
  state: GameState,
  debtId: string,
  amount: number,
  fromName: string,
  logs: LogLine[],
) {
  state.loansGiven = state.loansGiven.filter((l) => l.id !== debtId);
  state.money += amount;
  logs.push({
    key: "aid.repaidToYou",
    params: { name: fromName, gold: amount },
  });
}

// [MANIFEST 07: Bequest Routing] Called only on the original lender's own
// client, only for a loan they redirected before it was repaid. No Gold
// changes here: the redirect target already received it via
// receiveRepayment on their own client instead. This only stops a debt
// that is no longer open from sitting in loansGiven forever, which is
// what would otherwise happen since aid:repaid never reaches this client
// for a redirected loan.
export function clearRedirectedLoan(
  state: GameState,
  debtId: string,
  redirectedToName: string,
  logs: LogLine[],
) {
  state.loansGiven = state.loansGiven.filter((l) => l.id !== debtId);
  logs.push({ key: "aid.bequest", params: { name: redirectedToName } });
}

// Called once, at the true end of the final round (see endRound in ./lifecycle), never
// before: any loan a captain hasn't already repaid by then gets forced
// through, paying whatever can be covered. Falling short of the full
// amount owed is what flags defaultedDebt for the endgame screen, rather
// than bankrupting mid voyage, since by this point the voyage is ending
// for everyone regardless.
export function settleOutstandingDebts(state: GameState, logs: LogLine[]) {
  if (!state.debts.length) return;
  logs.push({ key: "aid.settling" });
  const settlements: {
    lenderId: string;
    lenderName: string;
    amount: number;
    debtId: string;
  }[] = [];
  for (const debt of state.debts) {
    // Never below zero: a purse in debt pays nothing, and the server refuses
    // a negative repayment, which would leave the loan open.
    const paid = Math.max(0, Math.min(state.money, debt.amount));
    state.money -= paid;
    // Reported even when paid is 0. This record is not only "credit the
    // lender", it is also the one signal that closes the debt on the server's
    // ledger and resolves any Backing pledge on it (see aid:repay in
    // src/server/realtime/loans.ts). Skipping it for a total default used to strand
    // the loan open forever: the backer's escrowed Gold was neither returned
    // nor called, and the lender never received the coverage that pledge
    // existed for, which is precisely the case Backing is meant to cover.
    settlements.push({
      lenderId: debt.counterpartyId,
      lenderName: debt.counterpartyName,
      amount: paid,
      debtId: debt.id,
    });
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
  state._pendingDebtSettlements = [
    ...(state._pendingDebtSettlements ?? []),
    ...settlements,
  ];
}
