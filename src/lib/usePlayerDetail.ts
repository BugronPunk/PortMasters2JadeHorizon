"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { LogLine } from "@/lib/game/logEntry";
import type { GameState } from "@/lib/game/types";
import type { Module } from "@/lib/game/constants";

// A lighter snapshot than the full GameState, just what the detail popup
// (and the bankrupt player spectator view, which reuses the same popup)
// actually shows: cargo, workers, modules, and a short tail of the ledger.
export type PlayerDetailData = {
  money: number;
  score: number;
  shipLevel: number;
  round: number;
  phase: GameState["phase"];
  gameOver: boolean;
  inventory: GameState["inventory"];
  workers: GameState["workers"];
  equippedModules: Module[];
  // The ledger tail in English, for a reader whose build cannot read an entry.
  logs: string[];
  // The same lines as recorded.
  entries?: LogLine[];
};

// How long to wait for another captain's browser before saying so.
const ANSWER_WITHIN_MS = 6000;

/**
 * Fetches another captain's cargo/workers/log on demand instead of
 * broadcasting it to the whole room constantly. Most of a room never
 * opens a given player's detail popup, so this only asks (and answers)
 * when someone actually does. Handles both directions: requesting
 * someone else's detail, and answering when someone asks for "my own."
 */
export function usePlayerDetail(
  socket: Socket | null,
  roomId: string,
  myDetail: () => PlayerDetailData,
) {
  const [detail, setDetail] = useState<Record<string, PlayerDetailData | null>>(
    {},
  );
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const pending = useRef(
    new Map<string, { requestId: string; timer: number }>(),
  );
  const myDetailRef = useRef(myDetail);
  useEffect(() => {
    myDetailRef.current = myDetail;
  }, [myDetail]);

  useEffect(() => {
    if (!socket) return;
    const requests = pending.current;
    const clearRequests = () => {
      for (const request of requests.values())
        window.clearTimeout(request.timer);
      requests.clear();
    };

    // The server only relays this to the sockets it's actually about, so
    // receiving it at all means someone is asking for our own snapshot.
    const onRequest = (data: {
      roomId: string;
      targetUserId: string;
      requesterId: string;
      requestId: string;
    }) => {
      if (data.roomId !== roomId) return;
      socket.emit("player:detail:response", {
        roomId,
        targetUserId: data.targetUserId,
        requesterId: data.requesterId,
        requestId: data.requestId,
        data: myDetailRef.current(),
      });
    };
    const onResponse = (data: {
      roomId: string;
      targetUserId: string;
      requestId: string;
      data: PlayerDetailData | null;
    }) => {
      if (data.roomId !== roomId) return;
      const request = requests.get(data.targetUserId);
      if (!request || request.requestId !== data.requestId) return;
      window.clearTimeout(request.timer);
      requests.delete(data.targetUserId);
      setDetail((prev) => ({ ...prev, [data.targetUserId]: data.data }));
      setLoading((prev) => ({ ...prev, [data.targetUserId]: false }));
    };

    const reset = () => {
      clearRequests();
      setDetail({});
      setLoading({});
    };
    const onRestart = (data: { roomId: string }) => {
      if (data.roomId === roomId) reset();
    };
    socket.on("disconnect", reset);
    socket.on("room:restarted", onRestart);
    socket.on("player:detail:request", onRequest);
    socket.on("player:detail:response", onResponse);
    return () => {
      clearRequests();
      socket.off("disconnect", reset);
      socket.off("room:restarted", onRestart);
      socket.off("player:detail:request", onRequest);
      socket.off("player:detail:response", onResponse);
    };
  }, [socket, roomId]);

  const requestDetail = useCallback(
    (targetUserId: string) => {
      if (!socket) return;
      // A previous voyage's exact detail cannot stand in for a live answer.
      setDetail((prev) => ({ ...prev, [targetUserId]: null }));
      setLoading((prev) => ({ ...prev, [targetUserId]: true }));
      // Replies may reach several tabs. Only the latest request from this
      // tab can fill the card, even when a voyage restarts in the same room.
      const requestId = crypto.getRandomValues(new Uint32Array(4)).join("-");
      const previous = pending.current.get(targetUserId);
      if (previous) window.clearTimeout(previous.timer);
      // The answer comes from that captain's own browser, and a phone with
      // its screen locked never sends one.
      const timer = window.setTimeout(() => {
        pending.current.delete(targetUserId);
        setLoading((prev) => ({ ...prev, [targetUserId]: false }));
      }, ANSWER_WITHIN_MS);
      pending.current.set(targetUserId, { requestId, timer });
      socket.emit("player:detail:request", { roomId, targetUserId, requestId });
    },
    [socket, roomId],
  );

  return { detail, loading, requestDetail };
}
