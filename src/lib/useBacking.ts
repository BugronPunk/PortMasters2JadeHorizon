"use client";

import { useCallback, useEffect, useState } from "react";
import { inVoyage, type VoyageStamp } from "./realtimeTypes";
import type { Socket } from "socket.io-client";
import type {
  BackingCovered,
  BackingResolved,
  LoanReceipt,
  OutstandingLoan,
} from "./realtimeTypes";

export type {
  BackingCovered,
  BackingResolved,
  OutstandingLoan,
} from "./realtimeTypes";

export function useBacking(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  voyageEpoch: number,
  onAccepted: (loan: OutstandingLoan) => void,
  onResolved: (resolved: BackingResolved) => void,
  onCovered: (covered: BackingCovered) => void,
) {
  type Board = VoyageStamp & { loans: OutstandingLoan[] };
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;

    const onUpdate = (data: Board) => {
      if (inVoyage(data, roomId, voyageEpoch)) setBoard(data);
    };
    const onAcceptedEvent = (data: LoanReceipt<OutstandingLoan>) => {
      if (!inVoyage(data, roomId, voyageEpoch) || data.backerId !== myUserId)
        return;
      onAccepted(data);
    };
    const onResolvedEvent = (data: LoanReceipt<BackingResolved>) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onResolved(data);
    };
    const onCoveredEvent = (data: LoanReceipt<BackingCovered>) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onCovered(data);
    };
    const onFail = (data: {
      roomId: string;
      debtId: string;
      reason: string;
    }) => {
      if (data.roomId !== roomId) return;
      setError(data.reason);
    };

    socket.on("loans:update", onUpdate);
    socket.on("backing:accepted", onAcceptedEvent);
    socket.on("backing:resolved", onResolvedEvent);
    socket.on("backing:covered", onCoveredEvent);
    socket.on("backing:fail", onFail);
    socket.emit("loans:state:request", { roomId });

    return () => {
      socket.off("loans:update", onUpdate);
      socket.off("backing:accepted", onAcceptedEvent);
      socket.off("backing:resolved", onResolvedEvent);
      socket.off("backing:covered", onCoveredEvent);
      socket.off("backing:fail", onFail);
    };
  }, [
    socket,
    roomId,
    myUserId,
    voyageEpoch,
    onAccepted,
    onResolved,
    onCovered,
  ]);

  const offer = useCallback(
    (debtId: string, amount: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("backing:offer", { roomId, debtId, amount });
    },
    [socket, roomId],
  );

  // Only the lender of one of these loans
  // can call this meaningfully; the server enforces that regardless (see
  // loan:redirect in src/server/realtime/loans.ts). Pass an empty targetUserId
  // to clear an already set redirect.
  const redirect = useCallback(
    (debtId: string, targetUserId: string) => {
      if (!socket) return;
      socket.emit("loan:redirect", { roomId, debtId, targetUserId });
    },
    [socket, roomId],
  );

  const current = board && inVoyage(board, roomId, voyageEpoch) ? board : null;
  return {
    loans: current?.loans ?? [],
    error,
    clearError: () => setError(null),
    offer,
    redirect,
  };
}
