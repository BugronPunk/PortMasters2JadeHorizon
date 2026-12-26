import type { AidRequest } from "../../lib/realtimeTypes";
import {
  removeFromListMap,
  type Checkpoint,
  type RealtimeShared,
  type RoomSocketTools,
  type StatusCache,
} from "./context";
import { createLoan } from "./loans";
import { PAYMENT_UNAVAILABLE } from "./payments";

export function createAidBoard(
  shared: RealtimeShared,
  roomCheckpoints: ReadonlyMap<string, Checkpoint>,
  statuses: StatusCache,
) {
  const { io, emitOrQueueToUser } = shared;
  const roomAidRequests = new Map<string, AidRequest[]>();

  function aidList(roomId: string): AidRequest[] {
    return roomAidRequests.get(roomId) ?? [];
  }

  function sendAidTo(target: string, roomId: string) {
    const cp = roomCheckpoints.get(roomId);
    if (!cp) return;
    io.to(target).emit("aid:update", {
      roomId,
      round: cp.round,
      voyageEpoch: cp.voyageEpoch,
      requests: aidList(roomId),
    });
  }

  function broadcastAid(roomId: string) {
    sendAidTo(`room:${roomId}`, roomId);
  }

  function clearAid(roomId: string) {
    if (!roomAidRequests.has(roomId)) return;
    roomAidRequests.delete(roomId);
    broadcastAid(roomId);
  }

  function removeUserAidRequest(roomId: string, userId: string) {
    if (
      removeFromListMap(roomAidRequests, roomId, (r) => r.fromUserId === userId)
    ) {
      broadcastAid(roomId);
    }
  }

  function registerAidHandlers({
    socket,
    safeOn,
    requireRoomSocket,
  }: RoomSocketTools) {
    safeOn<{ roomId?: string }>("aid:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      sendAidTo(socket.id, ctx.roomId);
    });

    safeOn<{
      roomId?: string;
      amount?: number;
      round?: number;
      voyageEpoch?: number;
    }>("aid:post", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const amount = payload?.amount;
      if (!Number.isSafeInteger(amount) || (amount as number) < 1) {
        socket.emit("aid:error", { roomId, error: "Invalid aid request" });
        return;
      }
      const cp = roomCheckpoints.get(roomId);
      if (
        !cp ||
        cp.solo ||
        cp.closed ||
        cp.phase !== "3" ||
        cp.round !== payload.round ||
        cp.voyageEpoch !== payload.voyageEpoch ||
        statuses.get(roomId)?.get(s.userId)?.gameOver
      ) {
        socket.emit("aid:error", {
          roomId,
          error: "The aid window has closed.",
        });
        return;
      }
      const request: AidRequest = {
        id: `${roomId}:${s.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        fromUserId: s.userId,
        fromName: s.user.displayName,
        amount: amount as number,
        round: cp.round,
      };
      const others = aidList(roomId).filter((r) => r.fromUserId !== s.userId);
      roomAidRequests.set(roomId, [...others, request]);
      broadcastAid(roomId);
    });

    safeOn<{ roomId?: string; round?: number; voyageEpoch?: number }>(
      "aid:cancel",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const cp = roomCheckpoints.get(ctx.roomId);
        if (
          !cp ||
          cp.round !== payload.round ||
          cp.voyageEpoch !== payload.voyageEpoch
        )
          return;
        removeUserAidRequest(ctx.roomId, ctx.s.userId);
      },
    );

    safeOn<{ roomId?: string; requestId?: string }>(
      "aid:help",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.requestId) return;
        const { s, roomId } = ctx;
        const request = aidList(roomId).find((r) => r.id === payload.requestId);
        const cp = roomCheckpoints.get(roomId);
        const stillOpen = () =>
          !!request &&
          aidList(roomId).includes(request) &&
          !!cp &&
          !cp.solo &&
          !cp.closed &&
          cp === roomCheckpoints.get(roomId) &&
          cp.phase === "3" &&
          cp.round === request.round &&
          [s.userId, request.fromUserId].every(
            (id) =>
              !!shared.latestSocketIdForUser(id, roomId) &&
              !statuses.get(roomId)?.get(id)?.gameOver,
          );
        if (!request || !cp || !stillOpen()) {
          socket.emit("aid:help:fail", {
            roomId,
            requestId: payload.requestId,
            reason: "That request is no longer open.",
          });
          return;
        }
        if (request.fromUserId === s.userId) {
          socket.emit("aid:help:fail", {
            roomId,
            requestId: payload.requestId,
            reason: "You can't fund your own request.",
          });
          return;
        }
        const granted = {
          roomId,
          voyageEpoch: cp.voyageEpoch,
          requestId: request.id,
          borrowerId: request.fromUserId,
          borrowerName: request.fromName,
          helperId: s.userId,
          helperName: s.user.displayName,
          amount: request.amount,
          round: request.round,
        };
        const created = await createLoan(shared, roomId, granted, stillOpen);
        if (!created) {
          socket.emit("aid:help:fail", {
            roomId,
            requestId: request.id,
            reason: stillOpen()
              ? PAYMENT_UNAVAILABLE
              : "That request is no longer open.",
          });
          return;
        }
        removeFromListMap(roomAidRequests, roomId, (r) => r.id === request.id);
        broadcastAid(roomId);
        emitOrQueueToUser(s.userId, roomId, "aid:granted", granted);
        emitOrQueueToUser(request.fromUserId, roomId, "aid:granted", granted);
      },
    );
  }

  return { sendAidTo, clearAid, removeUserAidRequest, registerAidHandlers };
}
