"use client";

// =====================================================================
// Everything captains do to one another's purses in a harbor: Barter, Aid,
// Backing, Convoy Ventures, Word on the Docks and Tidewatch Alerts. The
// server settles who did what, and each captain's own client applies the
// result to its own save, which is the only place that captain's Gold lives.
// =====================================================================
import { useCallback, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { currentAgeId } from "@/lib/game/ages";
import { WORD_ON_THE_DOCKS_THRESHOLD } from "@/lib/game/constants";
import {
  acceptBarterOffer,
  applyTidewatchSurge,
  claimWordOnTheDocksReward,
  clearRedirectedLoan,
  contributeToVenture,
  getOwnedAmount,
  grantLoan,
  pledgeBacking,
  postBarterOffer,
  receiveBackedCoverage,
  receiveBackingOutcome,
  receiveLoan,
  receiveRepayment,
  receiveVentureSettlement,
  refundBarterOffer,
  repayLoan,
  settleBarterTrade,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import {
  useAid,
  type GrantedLoan,
  type RedirectedLoanClosed,
  type RepaidLoan,
} from "@/lib/useAid";
import {
  useBacking,
  type BackingCovered,
  type BackingResolved,
  type OutstandingLoan,
} from "@/lib/useBacking";
import { useBarter, type BarterOffer } from "@/lib/useBarter";
import {
  useConvoy,
  type VentureOutcome,
  type VentureSettlement,
} from "@/lib/useConvoy";
import type { Act } from "@/lib/useGameSession";
import type { useNotificationCenter } from "@/lib/useNotifications";

// Every answer the server gives to a captain who has just committed goods or
// Gold, whether it took them or refused.
const COMMITMENT_ANSWERS = [
  "barter:posted",
  "barter:error",
  "barter:fulfilled",
  "barter:accept:fail",
  "aid:granted",
  "aid:help:fail",
  "backing:accepted",
  "backing:fail",
  "venture:contributed",
  "venture:error",
] as const;

// How long an unanswered commitment holds up the next one, for the few the
// server drops without a word (an offer posted as the phase closed, say).
const COMMITMENT_TIMEOUT_MS = 3000;

// One commitment at a time. The server cannot see a purse or a hold: it
// records what a captain offers, and their own client pays once it hears
// back. A second offer sent before the first was paid for could therefore
// promise the same Gold twice, and somebody would be paid from nothing.
function useCommitment(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  game: GameState,
) {
  const sentAt = useRef(0);
  useEffect(() => {
    if (!socket) return;
    const onAnswer = (data?: {
      roomId?: string;
      accepterId?: string;
      helperId?: string;
    }) => {
      if (data?.roomId !== roomId) return;
      // News of somebody else's side of a trade is not this one's answer.
      if (data.accepterId && data.accepterId !== myUserId) return;
      if (data.helperId && data.helperId !== myUserId) return;
      sentAt.current = 0;
    };
    for (const event of COMMITMENT_ANSWERS) socket.on(event, onAnswer);
    return () => {
      for (const event of COMMITMENT_ANSWERS) socket.off(event, onAnswer);
    };
  }, [socket, roomId, myUserId]);
  return useCallback(
    (item: string, amount: number, send: () => void) => {
      if (getOwnedAmount(game, item) < amount) return;
      if (Date.now() - sentAt.current < COMMITMENT_TIMEOUT_MS) return;
      sentAt.current = Date.now();
      send();
    },
    [game],
  );
}

export function useHarborTrade({
  socket,
  roomId,
  myUserId,
  game,
  act,
  pushNews,
}: {
  socket: Socket | null;
  roomId: string;
  myUserId: string;
  game: GameState;
  act: Act;
  pushNews: ReturnType<typeof useNotificationCenter>["push"];
}) {
  const onBarterPosted = useCallback(
    (offer: BarterOffer) => {
      act((g, l) =>
        postBarterOffer(
          g,
          offer.offerItem,
          offer.offerAmount,
          offer.requestItem,
          offer.requestAmount,
          l,
        ),
      );
    },
    [act],
  );
  const onBarterCanceled = useCallback(
    (offer: BarterOffer) => {
      act((g, l) =>
        refundBarterOffer(g, offer.offerItem, offer.offerAmount, l),
      );
    },
    [act],
  );
  const onBarterFulfilled = useCallback(
    (offer: BarterOffer, accepterId: string) => {
      const age = currentAgeId();
      if (accepterId === myUserId) {
        act((g, l) =>
          acceptBarterOffer(
            g,
            offer.requestItem,
            offer.requestAmount,
            offer.offerItem,
            offer.offerAmount,
            l,
            age,
          ),
        );
      } else if (offer.fromUserId === myUserId) {
        act((g, l) =>
          settleBarterTrade(g, offer.requestItem, offer.requestAmount, l, age),
        );
      }
    },
    [act, myUserId],
  );
  const barter = useBarter(
    socket,
    roomId,
    myUserId,
    onBarterFulfilled,
    onBarterPosted,
    onBarterCanceled,
  );

  // A loan involving me just resolved, on either side: as the helper
  // (debit my Gold, the request I funded is now gone) or as the borrower
  // (credit my Gold, record the debt). Mirrors onBarterFulfilled above.
  const onAidGranted = useCallback(
    (loan: GrantedLoan, role: "borrower" | "helper") => {
      if (role === "borrower") {
        act((g, l) =>
          receiveLoan(
            g,
            {
              id: loan.requestId,
              fromUserId: loan.helperId,
              fromName: loan.helperName,
              amount: loan.amount,
            },
            l,
          ),
        );
      } else {
        act((g, l) =>
          grantLoan(
            g,
            {
              id: loan.requestId,
              borrowerId: loan.borrowerId,
              borrowerName: loan.borrowerName,
              amount: loan.amount,
            },
            l,
          ),
        );
      }
    },
    [act],
  );
  // I'm the lender, being repaid: either a captain paying me back early,
  // or a forced settlement at the end of the final round (see the
  // _pendingDebtSettlements effect below), identical from this side.
  const onAidRepaid = useCallback(
    (loan: RepaidLoan) => {
      act((g, l) =>
        receiveRepayment(g, loan.debtId, loan.amount, loan.fromName, l),
      );
    },
    [act],
  );
  // [MANIFEST 07: Bequest Routing] I was the lender, but redirected this
  // specific loan before it was repaid; the Gold already went to the
  // redirect target's own client via their own onAidRepaid, this only
  // stops my client from carrying a closed debt forever.
  const onAidRedirectedClosed = useCallback(
    (closed: RedirectedLoanClosed) => {
      act((g, l) =>
        clearRedirectedLoan(g, closed.debtId, closed.redirectedToName, l),
      );
    },
    [act],
  );
  const aid = useAid(
    socket,
    roomId,
    myUserId,
    onAidGranted,
    onAidRepaid,
    onAidRedirectedClosed,
  );
  const { repay: sendRepayment } = aid;

  // [MANIFEST 05: Backing] The server just accepted my own pledge to back
  // someone else's loan (see backing:offer in src/server/realtime/loans.ts);
  // escrow it immediately, same as any other cross player commitment.
  const onBackingAccepted = useCallback(
    (loan: OutstandingLoan) => {
      if (loan.backedAmount)
        act((g, l) => pledgeBacking(g, loan.backedAmount!, l));
    },
    [act],
  );
  // A loan I backed just resolved, one way or another: called on (partly
  // or fully) or never needed at all. Mirrors onAidRepaid above.
  const onBackingResolved = useCallback(
    (resolved: BackingResolved) => {
      const age = currentAgeId();
      act((g, l) =>
        receiveBackingOutcome(
          g,
          resolved.refundAmount,
          resolved.calledAmount,
          l,
          age,
        ),
      );
    },
    [act],
  );
  // I'm the lender: a backer just covered part of a shortfall a borrower
  // couldn't pay directly, on top of (never instead of) whatever the
  // borrower themselves paid via onAidRepaid.
  const onBackingCovered = useCallback(
    (covered: BackingCovered) => {
      act((g, l) =>
        receiveBackedCoverage(
          g,
          covered.amount,
          covered.backerName,
          covered.borrowerName,
          l,
        ),
      );
    },
    [act],
  );
  const backing = useBacking(
    socket,
    roomId,
    myUserId,
    onBackingAccepted,
    onBackingResolved,
    onBackingCovered,
  );

  // [MANIFEST 04: Convoy Ventures] The server already confirmed this
  // contribution was accepted (see venture:contribute in
  // src/server/realtime/ventures.ts); this is the one place it actually gets
  // deducted from my own Gold, at exactly the accepted amount, which can be
  // less than what I asked to give if the venture was topped up moments
  // earlier by someone else.
  const onVentureContributed = useCallback(
    (_ventureId: string, accepted: number) => {
      act((g, l) => contributeToVenture(g, accepted, l));
    },
    [act],
  );
  // Fires on every client the moment any venture in the room resolves, for
  // any of the three outcomes; only apply the Gold effect if I actually
  // contributed to this particular one. The ledger line it writes is what
  // tells the captain, like everything else that moves their Gold.
  const onVentureSettled = useCallback(
    (
      _ventureId: string,
      outcome: VentureOutcome,
      settlements: VentureSettlement[],
    ) => {
      const mine = settlements.find((s) => s.userId === myUserId);
      if (!mine) return;
      act((g, l) => receiveVentureSettlement(g, mine.amount, l, outcome));
    },
    [act, myUserId],
  );
  const convoy = useConvoy(
    socket,
    roomId,
    onVentureContributed,
    onVentureSettled,
  );

  // settleOutstandingDebts (engine.ts) runs deep inside the endRound
  // mutation, with no way to call socket.emit itself, so it leaves the
  // settlements it made on this transient field for this effect to relay
  // and clear, the same way _draftChoices/_newModule signal the React
  // layer for other once per round actions.
  useEffect(() => {
    const pending = game._pendingDebtSettlements;
    if (!pending || pending.length === 0) return;
    for (const s of pending) sendRepayment(s.lenderId, s.amount, s.debtId);
    act((g) => {
      g._pendingDebtSettlements = [];
    });
  }, [game._pendingDebtSettlements, sendRepayment, act]);

  // [MANIFEST 02: Word on the Docks] completeOrder (engine.ts) sets this the
  // instant this captain's own running total crosses the threshold; only
  // the server actually knows whether anyone else in the room got there
  // first, so this just reports the claim and clears the flag, the same
  // relay then clear shape as _pendingDebtSettlements above.
  useEffect(() => {
    if (!game._pendingDocksClaim || !socket) return;
    socket.emit("docks:claim", { roomId: roomId });
    act((g) => {
      g._pendingDocksClaim = undefined;
    });
  }, [game._pendingDocksClaim, socket, roomId, act]);

  // The server has decided who, if anyone, won this voyage's Word on the
  // Docks race. Only the winner's own client actually credits the Gold
  // (claimWordOnTheDocksReward), since Gold is this captain's own local
  // truth; everyone else in the room just hears about it, the same split
  // every other cross player event in this file already follows.
  useEffect(() => {
    if (!socket) return;
    const onDocksWon = (data: {
      roomId: string;
      winnerId: string;
      winnerName: string;
      reward: number;
    }) => {
      if (data.roomId !== roomId) return;
      if (data.winnerId === myUserId) {
        act((g, l) => claimWordOnTheDocksReward(g, l));
      } else {
        pushNews({
          icon: "📣",
          title: { en: "Word on the Docks", zh: "码头传闻" },
          lines: [
            {
              en: `${data.winnerName} was first to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders this voyage.`,
              zh: `${data.winnerName} 本段航程抢先完成 ${WORD_ON_THE_DOCKS_THRESHOLD} 笔交易订单。`,
            },
          ],
        });
      }
    };
    socket.on("docks:won", onDocksWon);
    return () => {
      socket.off("docks:won", onDocksWon);
    };
  }, [socket, roomId, myUserId, act, pushNews]);

  // [MANIFEST 03: Tidewatch Alerts] The server has decided the room's
  // combined Reputation cleared the threshold (see the game:status handler
  // in src/server/realtime.ts). Unlike Word on the Docks there is no winner
  // here, every captain in the room applies the same flip and reads the same
  // line in their own ledger; the room:system chat message is the room wide
  // announcement.
  useEffect(() => {
    if (!socket) return;
    const onSurge = (data: { roomId: string }) => {
      if (data.roomId !== roomId) return;
      act((g, l) => applyTidewatchSurge(g, l));
    };
    socket.on("tidewatch:surge", onSurge);
    return () => {
      socket.off("tidewatch:surge", onSurge);
    };
  }, [socket, roomId, act]);

  const handleRepayLoan = useCallback(
    (debtId: string) => {
      const debt = game.debts.find((d) => d.id === debtId);
      // repayLoan pays nothing from a purse too small, so nothing may be sent.
      if (!debt || game.money < debt.amount) return;
      act((g, l) => repayLoan(g, debtId, l));
      sendRepayment(debt.counterpartyId, debt.amount, debtId);
    },
    [act, sendRepayment, game.debts, game.money],
  );

  const commit = useCommitment(socket, roomId, myUserId, game);
  return {
    barter: {
      ...barter,
      post: (...offer: Parameters<typeof barter.post>) =>
        commit(offer[0], offer[1], () => barter.post(...offer)),
      accept: (offerId: string) => {
        const offer = barter.offers.find((o) => o.id === offerId);
        if (offer)
          commit(offer.requestItem, offer.requestAmount, () =>
            barter.accept(offerId),
          );
      },
    },
    aid: {
      ...aid,
      help: (requestId: string) => {
        const request = aid.requests.find((r) => r.id === requestId);
        if (request) commit("Gold", request.amount, () => aid.help(requestId));
      },
    },
    backing: {
      ...backing,
      offer: (debtId: string, amount: number) =>
        commit("Gold", amount, () => backing.offer(debtId, amount)),
    },
    convoy: {
      ...convoy,
      contribute: (ventureId: string, amount: number) =>
        commit("Gold", amount, () => convoy.contribute(ventureId, amount)),
    },
    handleRepayLoan,
  };
}
