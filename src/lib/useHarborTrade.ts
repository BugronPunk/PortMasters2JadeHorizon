"use client";

// Everything captains do to one another's purses in a harbor: Barter, Aid,
// Backing, Convoy Ventures, Word on the Docks and Tidewatch Alerts. The
// server settles who did what, and each captain's own client applies the
// result to its own save, which is the only place that captain's Gold lives.
import { useCallback, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import type { AgeId } from "@/lib/game/ages";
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
      voyageEpoch?: number;
      accepterId?: string;
      helperId?: string;
    }) => {
      if (data?.roomId !== roomId) return;
      if (
        data.voyageEpoch !== undefined &&
        data.voyageEpoch !== game.voyageEpoch
      )
        return;
      // News of somebody else's side of a trade is not this one's answer.
      if (data.accepterId && data.accepterId !== myUserId) return;
      if (data.helperId && data.helperId !== myUserId) return;
      sentAt.current = 0;
    };
    for (const event of COMMITMENT_ANSWERS) socket.on(event, onAnswer);
    return () => {
      for (const event of COMMITMENT_ANSWERS) socket.off(event, onAnswer);
    };
  }, [socket, roomId, myUserId, game.voyageEpoch]);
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
  saved,
  act,
  pushNews,
}: {
  socket: Socket | null;
  roomId: string;
  myUserId: string;
  game: GameState;
  saved: boolean;
  act: Act;
  pushNews: ReturnType<typeof useNotificationCenter>["push"];
}) {
  // A restart can replace the game before the old listeners detach.
  // Recheck the voyage when the reducer actually applies a receipt.
  const applyReceipt = useCallback<Act>(
    (fn) =>
      act((g, l) => {
        if (g.voyageEpoch === game.voyageEpoch) fn(g, l);
      }),
    [act, game.voyageEpoch],
  );

  const applyBarter = useCallback<Act>(
    (fn) =>
      applyReceipt((g, l) => {
        if (g.currentRound === game.currentRound && g.phase === "barter")
          fn(g, l);
      }),
    [applyReceipt, game.currentRound],
  );

  const onBarterPosted = useCallback(
    (offer: BarterOffer) => {
      applyBarter((g, l) =>
        postBarterOffer(
          g,
          offer.offerItem,
          offer.offerAmount,
          offer.requestItem,
          offer.requestAmount,
          l,
          offer.id,
        ),
      );
    },
    [applyBarter],
  );
  const onBarterCanceled = useCallback(
    (offer: BarterOffer) => {
      applyBarter((g, l) =>
        refundBarterOffer(g, offer.offerItem, offer.offerAmount, l, offer.id),
      );
    },
    [applyBarter],
  );
  const onBarterFulfilled = useCallback(
    (offer: BarterOffer, accepterId: string, age: AgeId) => {
      if (accepterId === myUserId) {
        applyBarter((g, l) =>
          acceptBarterOffer(
            g,
            offer.requestItem,
            offer.requestAmount,
            offer.offerItem,
            offer.offerAmount,
            l,
            age,
            offer.id,
          ),
        );
      } else if (offer.fromUserId === myUserId) {
        applyBarter((g, l) =>
          settleBarterTrade(
            g,
            offer.requestItem,
            offer.requestAmount,
            l,
            age,
            offer.id,
            offer,
          ),
        );
      }
    },
    [applyBarter, myUserId],
  );
  const barter = useBarter(
    socket,
    roomId,
    myUserId,
    game.currentRound,
    game.voyageEpoch,
    onBarterFulfilled,
    onBarterPosted,
    onBarterCanceled,
  );
  // A reload before the post was autosaved can restore an earlier hold
  // while the room still lists the offer. Reconcile just those open IDs.
  useEffect(() => {
    if (game.phase !== "barter") return;
    for (const offer of barter.offers) {
      if (
        offer.fromUserId === myUserId &&
        !game.barterEscrow?.some((e) => e.id === offer.id) &&
        !game.tradeReceipts?.includes(`barter:${offer.id}`) &&
        getOwnedAmount(game, offer.offerItem) >= offer.offerAmount
      )
        onBarterPosted(offer);
    }
  }, [game, barter.offers, myUserId, onBarterPosted]);

  const onAidGranted = useCallback(
    (loan: GrantedLoan, role: "borrower" | "helper") => {
      if (role === "borrower") {
        applyReceipt((g, l) =>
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
        applyReceipt((g, l) =>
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
    [applyReceipt],
  );
  const onAidRepaid = useCallback(
    (loan: RepaidLoan) => {
      applyReceipt((g, l) =>
        receiveRepayment(g, loan.debtId, loan.amount, loan.fromName, l),
      );
    },
    [applyReceipt],
  );
  const onAidRedirectedClosed = useCallback(
    (closed: RedirectedLoanClosed) => {
      applyReceipt((g, l) =>
        clearRedirectedLoan(g, closed.debtId, closed.redirectedToName, l),
      );
    },
    [applyReceipt],
  );
  const aid = useAid(
    socket,
    roomId,
    myUserId,
    game.currentRound,
    game.voyageEpoch,
    onAidGranted,
    onAidRepaid,
    onAidRedirectedClosed,
  );
  const { repay: sendRepayment } = aid;

  const onBackingAccepted = useCallback(
    (loan: OutstandingLoan) => {
      const amount = loan.backedAmount;
      if (amount)
        applyReceipt((g, l) => pledgeBacking(g, amount, l, loan.debtId));
    },
    [applyReceipt],
  );
  const onBackingResolved = useCallback(
    (resolved: BackingResolved) => {
      applyReceipt((g, l) =>
        receiveBackingOutcome(
          g,
          resolved.refundAmount,
          resolved.calledAmount,
          l,
          resolved.age,
          resolved.debtId,
        ),
      );
    },
    [applyReceipt],
  );
  const onBackingCovered = useCallback(
    (covered: BackingCovered) => {
      applyReceipt((g, l) =>
        receiveBackedCoverage(
          g,
          covered.amount,
          covered.backerName,
          covered.borrowerName,
          l,
          covered.debtId,
        ),
      );
    },
    [applyReceipt],
  );
  const backing = useBacking(
    socket,
    roomId,
    myUserId,
    game.voyageEpoch,
    onBackingAccepted,
    onBackingResolved,
    onBackingCovered,
  );

  const onVentureContributed = useCallback(
    (ventureId: string, accepted: number, total: number) => {
      applyReceipt((g, l) =>
        contributeToVenture(g, accepted, l, ventureId, total),
      );
    },
    [applyReceipt],
  );
  const onVentureSettled = useCallback(
    (
      ventureId: string,
      outcome: VentureOutcome,
      settlements: VentureSettlement[],
    ) => {
      const mine = settlements.find((s) => s.userId === myUserId);
      if (!mine) return;
      applyReceipt((g, l) =>
        receiveVentureSettlement(g, mine.amount, l, outcome, ventureId),
      );
    },
    [applyReceipt, myUserId],
  );
  const convoy = useConvoy(
    socket,
    roomId,
    game.voyageEpoch,
    onVentureContributed,
    onVentureSettled,
  );

  // An emit before rejoining the room can be dropped. Retry when the
  // checkpoint arrives and keep each payment until the server confirms
  // it closed the loan. Replaying a closed debt never pays it again.
  useEffect(() => {
    const pending = game._pendingDebtSettlements;
    // Save the debit before closing the server loan and paying the lender.
    // A crash between these steps can then only repeat the acknowledgement.
    if (!saved || !socket || !pending?.length) return;
    const send = () => {
      if (!socket.connected) return;
      for (const s of pending) sendRepayment(s.lenderId, s.amount, s.debtId);
    };
    const onReady = (data: { roomId: string }) => {
      if (data.roomId === roomId) send();
    };
    const onAck = (data: {
      roomId: string;
      voyageEpoch: number;
      debtId: string;
    }) => {
      if (
        data.roomId !== roomId ||
        data.voyageEpoch !== game.voyageEpoch ||
        !pending.some((p) => p.debtId === data.debtId)
      )
        return;
      applyReceipt((g) => {
        g._pendingDebtSettlements = g._pendingDebtSettlements?.filter(
          (s) => s.debtId !== data.debtId,
        );
      });
    };
    socket.on("aid:repay:ack", onAck);
    socket.on("phase:ready_update", onReady);
    send();
    return () => {
      socket.off("aid:repay:ack", onAck);
      socket.off("phase:ready_update", onReady);
    };
  }, [
    saved,
    socket,
    roomId,
    game._pendingDebtSettlements,
    game.voyageEpoch,
    sendRepayment,
    applyReceipt,
  ]);

  // completeOrder (engine.ts) sets this the
  // instant this captain's own running total crosses the threshold; only
  // the server actually knows whether anyone else in the room got there
  // first. Keep the claim until the server responds. A heartbeat can
  // then recover a lost report or a lost award after reconnecting.
  const pendingDocks = game._pendingDocksClaim?.total;
  const epoch = game.voyageEpoch;
  useEffect(() => {
    if (!pendingDocks || !socket) return;
    socket.emit("docks:claim", {
      roomId,
      voyageEpoch: epoch,
      total: pendingDocks,
    });
  }, [pendingDocks, socket, roomId, epoch]);

  // The server has decided who, if anyone, won this voyage's Word on the
  // Docks race. Only the winner's own client actually credits the Gold
  // (claimWordOnTheDocksReward), since Gold is this captain's own local
  // truth; everyone else in the room just hears about it, the same split
  // every other cross player event in this file already follows.
  useEffect(() => {
    if (!socket) return;
    const onDocksWon = (data: {
      roomId: string;
      voyageEpoch: number;
      restored?: boolean;
      winnerId: string;
      winnerName: string;
      reward: number;
    }) => {
      if (data.roomId !== roomId || data.voyageEpoch !== epoch) return;
      const winner = data.winnerId === myUserId;
      if (winner || pendingDocks) {
        act((g, l) => {
          if (g.voyageEpoch !== data.voyageEpoch) return;
          g._pendingDocksClaim = undefined;
          if (winner) claimWordOnTheDocksReward(g, l);
        });
      }
      if (!winner && !data.restored) {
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
  }, [socket, roomId, myUserId, act, pushNews, epoch, pendingDocks]);

  // The server has decided the room's
  // combined Reputation cleared the threshold (see the game:status handler
  // in src/server/realtime.ts). Unlike Word on the Docks there is no winner
  // here, every captain in the room applies the same flip and reads the same
  // line in their own ledger; the room:system chat message is the room wide
  // announcement.
  useEffect(() => {
    if (!socket) return;
    const onSurge = (data: { roomId: string; voyageEpoch: number }) => {
      if (data.roomId !== roomId) return;
      act((g, l) => {
        if (g.voyageEpoch === data.voyageEpoch && !g.solo)
          applyTidewatchSurge(g, l);
      });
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
    },
    [act, game.debts, game.money],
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
