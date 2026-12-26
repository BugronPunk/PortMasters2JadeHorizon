"use client";

import { useCallback, useEffect, useState } from "react";
import { inVoyage, type VoyageStamp } from "./realtimeTypes";
import type { Socket } from "socket.io-client";
import type { VentureOutcome, VentureSettlement } from "@/lib/game/convoy";
import type { ConvoyVentureSummary as ConvoyVenture } from "./realtimeTypes";

export type { ConvoyVentureSummary as ConvoyVenture } from "./realtimeTypes";

export type { VentureOutcome, VentureSettlement } from "@/lib/game/convoy";

export function useConvoy(
  socket: Socket | null,
  roomId: string,
  voyageEpoch: number,
  onContributed: (ventureId: string, accepted: number, total: number) => void,
  onSettled: (
    ventureId: string,
    outcome: VentureOutcome,
    settlements: VentureSettlement[],
  ) => void,
) {
  type Board = VoyageStamp & { ventures: ConvoyVenture[]; locked: boolean };
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) return;

    const onUpdate = (data: Board) => {
      if (inVoyage(data, roomId, voyageEpoch)) setBoard(data);
    };
    const onContributedEvent = (data: {
      roomId: string;
      ventureId: string;
      accepted: number;
      total: number;
      voyageEpoch: number;
    }) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onContributed(data.ventureId, data.accepted, data.total);
    };
    const onSettledEvent = (data: {
      roomId: string;
      ventureId: string;
      outcome: VentureOutcome;
      settlements: VentureSettlement[];
      voyageEpoch: number;
    }) => {
      if (!inVoyage(data, roomId, voyageEpoch)) return;
      onSettled(data.ventureId, data.outcome, data.settlements);
    };
    const onPostError = (data: { roomId: string; error: string }) => {
      if (data.roomId !== roomId) return;
      setError(data.error);
    };

    socket.on("venture:update", onUpdate);
    socket.on("venture:contributed", onContributedEvent);
    socket.on("venture:settled", onSettledEvent);
    socket.on("venture:error", onPostError);
    socket.emit("venture:state:request", { roomId });

    return () => {
      socket.off("venture:update", onUpdate);
      socket.off("venture:contributed", onContributedEvent);
      socket.off("venture:settled", onSettledEvent);
      socket.off("venture:error", onPostError);
    };
  }, [socket, roomId, voyageEpoch, onContributed, onSettled]);

  const post = useCallback(
    (targetGold: number, deadlineRound: number) => {
      if (!socket) return;
      socket.emit("venture:post", {
        roomId,
        voyageEpoch,
        targetGold,
        deadlineRound,
      });
    },
    [socket, roomId, voyageEpoch],
  );

  const contribute = useCallback(
    (ventureId: string, amount: number) => {
      if (!socket) return;
      setError(null);
      socket.emit("venture:contribute", { roomId, ventureId, amount });
    },
    [socket, roomId],
  );

  const current = board && inVoyage(board, roomId, voyageEpoch) ? board : null;
  return {
    ventures: current?.ventures ?? [],
    locked: current?.locked ?? false,
    error,
    clearError: () => setError(null),
    post,
    contribute,
  };
}
