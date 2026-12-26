"use client";

import { useCallback, useEffect, useState } from "react";
import { inVoyage, inRound, type RoundStamp } from "./realtimeTypes";
import type { Socket } from "socket.io-client";
import type {
  AidRequest,
  GrantedLoan,
  LoanReceipt,
  RedirectedLoanClosed,
  RepaidLoan,
} from "./realtimeTypes";

export type {
  AidRequest,
  GrantedLoan,
  RedirectedLoanClosed,
  RepaidLoan,
} from "./realtimeTypes";

export function useAid(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  round: number,
  voyageEpoch: number,
  onGranted: (loan: GrantedLoan, role: "borrower" | "helper") => void,
  onRepaid: (loan: RepaidLoan) => void,
  onRedirectedClosed: (closed: RedirectedLoanClosed) => void,
) {
  type Board = RoundStamp & { requests: AidRequest[] };
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;

    const onUpdate = (data: Board) => {
      if (inRound(data, roomId, voyageEpoch, round)) setBoard(data);
    };
    const onGrantedEvent = (data: LoanReceipt<GrantedLoan>) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      const role =
        data.helperId === myUserId
          ? "helper"
          : data.borrowerId === myUserId
            ? "borrower"
            : null;
      if (role) onGranted(data, role);
    };
    const onRepaidEvent = (data: LoanReceipt<RepaidLoan>) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onRepaid(data);
    };
    const onRedirectedEvent = (data: LoanReceipt<RedirectedLoanClosed>) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onRedirectedClosed(data);
    };
    const onHelpFail = (data: {
      roomId: string;
      requestId: string;
      reason: string;
    }) => {
      if (data.roomId !== roomId) return;
      setError(data.reason);
    };
    const onPostError = (data: { roomId: string; error: string }) => {
      if (data.roomId !== roomId) return;
      setError(data.error);
    };

    socket.on("aid:update", onUpdate);
    socket.on("aid:granted", onGrantedEvent);
    socket.on("aid:repaid", onRepaidEvent);
    socket.on("aid:redirected", onRedirectedEvent);
    socket.on("aid:help:fail", onHelpFail);
    socket.on("aid:error", onPostError);
    socket.emit("aid:state:request", { roomId });

    return () => {
      socket.off("aid:update", onUpdate);
      socket.off("aid:granted", onGrantedEvent);
      socket.off("aid:repaid", onRepaidEvent);
      socket.off("aid:redirected", onRedirectedEvent);
      socket.off("aid:help:fail", onHelpFail);
      socket.off("aid:error", onPostError);
    };
  }, [
    socket,
    roomId,
    myUserId,
    voyageEpoch,
    round,
    onGranted,
    onRepaid,
    onRedirectedClosed,
  ]);

  const post = useCallback(
    (amount: number) => {
      if (!socket) return;
      socket.emit("aid:post", { roomId, amount, round, voyageEpoch });
    },
    [socket, roomId, round, voyageEpoch],
  );

  const cancel = useCallback(() => {
    if (!socket) return;
    socket.emit("aid:cancel", { roomId, round, voyageEpoch });
  }, [socket, roomId, round, voyageEpoch]);

  const help = useCallback(
    (requestId: string) => {
      if (!socket) return;
      setError(null);
      socket.emit("aid:help", { roomId, requestId });
    },
    [socket, roomId],
  );

  const repay = useCallback(
    (lenderId: string, amount: number, debtId: string) => {
      if (!socket) return;
      socket.emit("aid:repay", { roomId, lenderId, amount, debtId });
    },
    [socket, roomId],
  );

  const current =
    board && inRound(board, roomId, voyageEpoch, round) ? board : null;
  return {
    requests: current?.requests ?? [],
    error,
    clearError: () => setError(null),
    post,
    cancel,
    help,
    repay,
  };
}
