"use client";

import { useCallback, useEffect, useState } from "react";
import { inRound, type RoundStamp } from "./realtimeTypes";
import type { Socket } from "socket.io-client";
import type { BarterOffer } from "./realtimeTypes";
import type { AgeId } from "./game/ages";

export type { BarterOffer } from "./realtimeTypes";

export function useBarter(
  socket: Socket | null,
  roomId: string,
  myUserId: string,
  round: number,
  voyageEpoch: number,
  onFulfilled: (offer: BarterOffer, accepterId: string, age: AgeId) => void,
  onPosted: (offer: BarterOffer) => void,
  onCanceled: (offer: BarterOffer) => void,
) {
  type Board = RoundStamp & { offers: BarterOffer[] };
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;

    const onUpdate = (data: Board) => {
      if (inRound(data, roomId, voyageEpoch, round)) setBoard(data);
    };
    const onPostedEvent = (data: RoundStamp & { offer: BarterOffer }) => {
      if (
        !inRound(data, roomId, voyageEpoch, round) ||
        data.offer.fromUserId !== myUserId
      )
        return;
      onPosted(data.offer);
    };
    const onCanceledEvent = (data: RoundStamp & { offer: BarterOffer }) => {
      if (
        !inRound(data, roomId, voyageEpoch, round) ||
        data.offer.fromUserId !== myUserId
      )
        return;
      onCanceled(data.offer);
    };
    const onFulfilledEvent = (data: {
      roomId: string;
      round?: number;
      voyageEpoch?: number;
      offer: BarterOffer;
      accepterId: string;
      age: AgeId;
    }) => {
      if (
        data.roomId !== roomId ||
        (data.round !== undefined && data.round !== round) ||
        (data.voyageEpoch !== undefined && data.voyageEpoch !== voyageEpoch)
      )
        return;
      onFulfilled(data.offer, data.accepterId, data.age);
    };
    const onAcceptFail = (data: {
      roomId: string;
      offerId: string;
      reason: string;
    }) => {
      if (data.roomId !== roomId) return;
      setError(data.reason);
    };
    const onPostError = (data: { roomId: string; error: string }) => {
      if (data.roomId !== roomId) return;
      setError(data.error);
    };

    socket.on("barter:update", onUpdate);
    socket.on("barter:posted", onPostedEvent);
    socket.on("barter:canceled", onCanceledEvent);
    socket.on("barter:fulfilled", onFulfilledEvent);
    socket.on("barter:accept:fail", onAcceptFail);
    socket.on("barter:error", onPostError);
    socket.emit("barter:state:request", { roomId });

    return () => {
      socket.off("barter:update", onUpdate);
      socket.off("barter:posted", onPostedEvent);
      socket.off("barter:canceled", onCanceledEvent);
      socket.off("barter:fulfilled", onFulfilledEvent);
      socket.off("barter:accept:fail", onAcceptFail);
      socket.off("barter:error", onPostError);
    };
  }, [
    socket,
    roomId,
    myUserId,
    round,
    voyageEpoch,
    onFulfilled,
    onPosted,
    onCanceled,
  ]);

  const post = useCallback(
    (
      offerItem: string,
      offerAmount: number,
      requestItem: string,
      requestAmount: number,
      targetUserId?: string,
    ) => {
      if (!socket) return;
      socket.emit("barter:post", {
        roomId,
        round,
        voyageEpoch,
        offerItem,
        offerAmount,
        requestItem,
        requestAmount,
        ...(targetUserId ? { targetUserId } : {}),
      });
    },
    [socket, roomId, round, voyageEpoch],
  );

  const cancel = useCallback(
    (offerId: string) => {
      if (!socket) return;
      socket.emit("barter:cancel", { roomId, offerId });
    },
    [socket, roomId],
  );

  const accept = useCallback(
    (offerId: string) => {
      if (!socket) return;
      setError(null);
      socket.emit("barter:accept", { roomId, offerId });
    },
    [socket, roomId],
  );

  const current =
    board && inRound(board, roomId, voyageEpoch, round) ? board : null;
  return {
    offers: current?.offers ?? [],
    error,
    clearError: () => setError(null),
    post,
    cancel,
    accept,
  };
}
