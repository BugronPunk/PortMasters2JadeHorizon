// =====================================================================
// PortMasters 2: Jade Horizon: the Aid board
// Requests live in memory only: they are cleared the moment the harbor
// leaves Settlement. A funded request becomes a loan, which is stored
// (see loans.ts).
// =====================================================================
import type { AidRequest } from "../../lib/realtimeTypes";
import {
  removeFromListMap,
  type Checkpoint,
  type RealtimeShared,
  type RoomSocketTools,
} from "./context";
import { createLoan } from "./loans";

export function createAidBoard(
  shared: RealtimeShared,
  roomCheckpoints: ReadonlyMap<string, Checkpoint>,
) {
  const { io, emitToUser, emitOrQueueToUser } = shared;
  const roomAidRequests = new Map<string, AidRequest[]>();

  function aidList(roomId: string): AidRequest[] {
    return roomAidRequests.get(roomId) ?? [];
  }

  function broadcastAid(roomId: string) {
    io.to(`room:${roomId}`).emit("aid:update", {
      roomId,
      requests: aidList(roomId),
    });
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

  function sendAidTo(socketId: string, roomId: string) {
    io.to(socketId).emit("aid:update", { roomId, requests: aidList(roomId) });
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

    safeOn<{ roomId?: string; amount?: number }>(
      "aid:post",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        const amount = payload?.amount;
        if (!Number.isInteger(amount) || (amount as number) < 1) {
          socket.emit("aid:error", { roomId, error: "Invalid aid request" });
          return;
        }
        const cp = roomCheckpoints.get(roomId);
        const request: AidRequest = {
          id: `${roomId}:${s.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
          fromUserId: s.userId,
          fromName: s.user.displayName,
          amount: amount as number,
          round: cp?.round ?? 1,
        };
        const others = aidList(roomId).filter((r) => r.fromUserId !== s.userId);
        roomAidRequests.set(roomId, [...others, request]);
        broadcastAid(roomId);
      },
    );

    safeOn<{ roomId?: string }>("aid:cancel", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      removeUserAidRequest(ctx.roomId, ctx.s.userId);
    });

    safeOn<{ roomId?: string; requestId?: string }>(
      "aid:help",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.requestId) return;
        const { s, roomId } = ctx;
        const request = aidList(roomId).find((r) => r.id === payload.requestId);
        if (!request) {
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
        removeFromListMap(roomAidRequests, roomId, (r) => r.id === request.id);
        broadcastAid(roomId);

        const granted = {
          roomId,
          requestId: request.id,
          borrowerId: request.fromUserId,
          borrowerName: request.fromName,
          helperId: s.userId,
          helperName: s.user.displayName,
          amount: request.amount,
          round: request.round,
        };
        await createLoan(shared, roomId, {
          debtId: request.id,
          borrowerId: request.fromUserId,
          borrowerName: request.fromName,
          lenderId: s.userId,
          lenderName: s.user.displayName,
          amount: request.amount,
          round: request.round,
        });
        emitToUser(s.userId, "aid:granted", granted);
        emitOrQueueToUser(request.fromUserId, roomId, "aid:granted", granted);
      },
    );
  }

  return { sendAidTo, clearAid, removeUserAidRequest, registerAidHandlers };
}
