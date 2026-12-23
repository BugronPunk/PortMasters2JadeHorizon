// =====================================================================
// PortMasters 2: Jade Horizon: the Barter board
// Open offers live in memory only: they are cleared the moment the harbor
// leaves the Barter phase. A direct offer reaches just its two captains.
// =====================================================================
import { db } from "../../lib/db";
import type { BarterOffer } from "../../lib/realtimeTypes";
import {
  removeFromListMap,
  type Checkpoint,
  type RealtimeShared,
  type RoomSocketTools,
} from "./context";

function visibleBarterOffers(
  offers: BarterOffer[],
  userId: string,
): BarterOffer[] {
  return offers.filter(
    (o) =>
      !o.targetUserId || o.targetUserId === userId || o.fromUserId === userId,
  );
}

export function createBarterBoard(
  shared: RealtimeShared,
  roomCheckpoints: ReadonlyMap<string, Checkpoint>,
) {
  const { io, sockets, emitToUser } = shared;
  const roomBarterOffers = new Map<string, BarterOffer[]>();

  function barterList(roomId: string): BarterOffer[] {
    return roomBarterOffers.get(roomId) ?? [];
  }

  function broadcastBarter(roomId: string) {
    const offers = barterList(roomId);
    for (const [sid, state] of sockets) {
      if (state.roomId !== roomId) continue;
      io.to(sid).emit("barter:update", {
        roomId,
        offers: visibleBarterOffers(offers, state.userId),
      });
    }
  }

  function clearBarter(roomId: string) {
    if (!roomBarterOffers.has(roomId)) return;
    roomBarterOffers.delete(roomId);
    broadcastBarter(roomId);
  }

  function removeUserBarterOffers(roomId: string, userId: string) {
    if (
      removeFromListMap(
        roomBarterOffers,
        roomId,
        (o) => o.fromUserId === userId,
      )
    ) {
      broadcastBarter(roomId);
    }
  }

  function sendBarterTo(socketId: string, roomId: string, userId: string) {
    io.to(socketId).emit("barter:update", {
      roomId,
      offers: visibleBarterOffers(barterList(roomId), userId),
    });
  }

  function registerBarterHandlers({
    socket,
    safeOn,
    requireRoomSocket,
  }: RoomSocketTools) {
    safeOn<{ roomId?: string }>("barter:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      sendBarterTo(socket.id, ctx.roomId, ctx.s.userId);
    });

    safeOn<{
      roomId?: string;
      offerItem?: string;
      offerAmount?: number;
      requestItem?: string;
      requestAmount?: number;
      targetUserId?: string;
    }>("barter:post", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const { offerItem, offerAmount, requestItem, requestAmount } =
        payload ?? {};
      if (
        typeof offerItem !== "string" ||
        !offerItem ||
        typeof requestItem !== "string" ||
        !requestItem ||
        offerItem === requestItem ||
        !Number.isInteger(offerAmount) ||
        (offerAmount as number) < 1 ||
        !Number.isInteger(requestAmount) ||
        (requestAmount as number) < 1
      ) {
        socket.emit("barter:error", { roomId, error: "Invalid barter offer" });
        return;
      }

      const cpBefore = roomCheckpoints.get(roomId)?.phase;
      let targetUserId: string | undefined;
      let targetName: string | undefined;
      if (payload?.targetUserId) {
        if (payload.targetUserId === s.userId) {
          socket.emit("barter:error", {
            roomId,
            error: "You can't direct an offer to yourself.",
          });
          return;
        }
        const targetMember = await db.roomMember.findUnique({
          where: { userId_roomId: { userId: payload.targetUserId, roomId } },
          include: { user: { select: { displayName: true } } },
        });
        if (!targetMember) {
          socket.emit("barter:error", {
            roomId,
            error: "That captain isn't in this harbor.",
          });
          return;
        }
        targetUserId = payload.targetUserId;
        targetName = targetMember.user.displayName;
        // Abort if the poster left or the room moved off Barter mid await.
        if (s.roomId !== roomId) return;
        const cpAfter = roomCheckpoints.get(roomId)?.phase;
        if (cpBefore === "barter" && cpAfter && cpAfter !== "barter") return;
      }

      const offer: BarterOffer = {
        id: `${roomId}:${s.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        fromUserId: s.userId,
        fromName: s.user.displayName,
        offerItem,
        offerAmount: offerAmount as number,
        requestItem,
        requestAmount: requestAmount as number,
        ...(targetUserId ? { targetUserId, targetName } : {}),
      };
      roomBarterOffers.set(roomId, [...barterList(roomId), offer]);
      // Confirm post to all tabs of the poster BEFORE updating the room board
      // so the poster's client only escrows confirmed offers.
      emitToUser(s.userId, "barter:posted", { roomId, offer });
      broadcastBarter(roomId);
    });

    safeOn<{ roomId?: string; offerId?: string }>(
      "barter:cancel",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.offerId) return;
        const canceled = barterList(ctx.roomId).find(
          (o) => o.id === payload.offerId && o.fromUserId === ctx.s.userId,
        );
        if (!canceled) return;
        removeFromListMap(
          roomBarterOffers,
          ctx.roomId,
          (o) => o.id === canceled.id,
        );
        emitToUser(ctx.s.userId, "barter:canceled", {
          roomId: ctx.roomId,
          offer: canceled,
        });
        broadcastBarter(ctx.roomId);
      },
    );

    safeOn<{ roomId?: string; offerId?: string }>(
      "barter:accept",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.offerId) return;
        const { s, roomId } = ctx;
        const offer = barterList(roomId).find((o) => o.id === payload.offerId);
        if (!offer) {
          socket.emit("barter:accept:fail", {
            roomId,
            offerId: payload.offerId,
            reason: "That offer is no longer available.",
          });
          return;
        }
        if (offer.fromUserId === s.userId) {
          socket.emit("barter:accept:fail", {
            roomId,
            offerId: payload.offerId,
            reason: "You can't accept your own offer.",
          });
          return;
        }
        if (offer.targetUserId && offer.targetUserId !== s.userId) {
          socket.emit("barter:accept:fail", {
            roomId,
            offerId: payload.offerId,
            reason: "That offer is only open to a specific captain.",
          });
          return;
        }
        removeFromListMap(roomBarterOffers, roomId, (o) => o.id === offer.id);
        broadcastBarter(roomId);
        const fulfilled = {
          roomId,
          offer,
          accepterId: s.userId,
        };
        emitToUser(s.userId, "barter:fulfilled", fulfilled);
        emitToUser(offer.fromUserId, "barter:fulfilled", fulfilled);
      },
    );
  }

  return {
    sendBarterTo,
    clearBarter,
    removeUserBarterOffers,
    registerBarterHandlers,
  };
}
