import { db } from "../../lib/db";
import { validBarterSide } from "../../lib/game/trade";
import { currentAgeId } from "../../lib/game/ages";
import { canExchange, paymentParticipants, rememberPayments } from "./payments";
import type { BarterOffer } from "../../lib/realtimeTypes";
import {
  removeFromListMap,
  type Checkpoint,
  type RealtimeShared,
  type RoomSocketTools,
  type StatusCache,
} from "./context";

export function createBarterBoard(
  shared: RealtimeShared,
  roomCheckpoints: ReadonlyMap<string, Checkpoint>,
  statuses: StatusCache,
) {
  const { io, sockets, emitOrQueueToUser } = shared;
  const roomBarterOffers = new Map<string, BarterOffer[]>();

  function open(roomId: string, userId: string) {
    const cp = roomCheckpoints.get(roomId);
    return (
      cp?.phase === "barter" &&
      !cp.closed &&
      !cp.solo &&
      !statuses.get(roomId)?.get(userId)?.gameOver &&
      !!shared.latestSocketIdForUser(userId, roomId)
    );
  }

  function barterList(roomId: string): BarterOffer[] {
    return roomBarterOffers.get(roomId) ?? [];
  }

  function sendBarterTo(socketId: string, roomId: string, userId: string) {
    const cp = roomCheckpoints.get(roomId);
    if (!cp) return;
    io.to(socketId).emit("barter:update", {
      roomId,
      voyageEpoch: cp.voyageEpoch,
      round: cp.round,
      offers: barterList(roomId).filter(
        (o) =>
          !o.targetUserId ||
          o.targetUserId === userId ||
          o.fromUserId === userId,
      ),
    });
  }

  function broadcastBarter(roomId: string) {
    for (const [sid, state] of sockets)
      if (state.roomId === roomId) sendBarterTo(sid, roomId, state.userId);
  }

  function notifyPoster(
    roomId: string,
    event: "barter:posted" | "barter:canceled",
    offer: BarterOffer,
  ) {
    const cp = roomCheckpoints.get(roomId);
    if (!cp) return;
    emitOrQueueToUser(offer.fromUserId, roomId, event, {
      roomId,
      voyageEpoch: cp.voyageEpoch,
      round: cp.round,
      offer,
    });
  }

  function clearBarter(roomId: string) {
    if (!roomBarterOffers.has(roomId)) return;
    roomBarterOffers.delete(roomId);
    broadcastBarter(roomId);
  }

  function removeUserBarterOffers(roomId: string, userId: string) {
    for (const offer of barterList(roomId)) {
      if (offer.targetUserId === userId)
        notifyPoster(roomId, "barter:canceled", offer);
    }
    if (
      removeFromListMap(
        roomBarterOffers,
        roomId,
        (o) => o.fromUserId === userId || o.targetUserId === userId,
      )
    ) {
      broadcastBarter(roomId);
    }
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
      round?: number;
      voyageEpoch?: number;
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
      const cp = roomCheckpoints.get(roomId);
      if (
        !open(roomId, s.userId) ||
        cp?.round !== payload.round ||
        cp?.voyageEpoch !== payload.voyageEpoch
      ) {
        socket.emit("barter:error", {
          roomId,
          error: "The barter window has closed.",
        });
        return;
      }
      if (
        typeof offerItem !== "string" ||
        typeof requestItem !== "string" ||
        offerItem === requestItem ||
        !validBarterSide(offerItem, offerAmount) ||
        !validBarterSide(requestItem, requestAmount)
      ) {
        socket.emit("barter:error", { roomId, error: "Invalid barter offer" });
        return;
      }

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
        // The target lookup can span an advance or a voyage restart.
        if (
          s.roomId !== roomId ||
          cp !== roomCheckpoints.get(roomId) ||
          cp?.round !== payload.round ||
          !open(roomId, s.userId)
        ) {
          socket.emit("barter:error", {
            roomId,
            error: "The barter window has closed.",
          });
          return;
        }
        if (!targetMember || !open(roomId, payload.targetUserId)) {
          socket.emit("barter:error", {
            roomId,
            error: "That captain isn't in this harbor.",
          });
          return;
        }
        targetUserId = payload.targetUserId;
        targetName = targetMember.user.displayName;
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
      // Escrow the confirmed lot before publishing the board.
      notifyPoster(roomId, "barter:posted", offer);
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
        if (!canceled || !open(ctx.roomId, ctx.s.userId)) return;
        removeFromListMap(
          roomBarterOffers,
          ctx.roomId,
          (o) => o.id === canceled.id,
        );
        notifyPoster(ctx.roomId, "barter:canceled", canceled);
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
        // An offer survives a short disconnect. Wait for its owner to
        // reload their escrow before allowing the buyer to pay for it.
        const owner =
          offer && shared.latestSocketIdForUser(offer.fromUserId, roomId);
        if (
          !offer ||
          !owner ||
          sockets.get(owner)?.awaitingStatus ||
          !open(roomId, s.userId) ||
          !open(roomId, offer.fromUserId)
        ) {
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
        // Reserve synchronously, before the database write. A concurrent
        // buyer or cancellation can no longer claim this same offer.
        removeFromListMap(roomBarterOffers, roomId, (o) => o.id === offer.id);
        const cp = roomCheckpoints.get(roomId)!;
        const fulfilled = {
          roomId,
          round: cp.round,
          voyageEpoch: cp.voyageEpoch,
          offer,
          accepterId: s.userId,
          // Both sides receive the Age at acceptance, even across midnight.
          age: currentAgeId(Date.now()),
        };
        const payments = [s.userId, offer.fromUserId].map((userId) => ({
          userId,
          receipt: `barter:${offer.id}`,
          event: "barter:fulfilled" as const,
          payload: fulfilled,
        }));
        try {
          const seats = await shared.withRoomLock(roomId, () =>
            db.$transaction(async (tx) => {
              const members = await paymentParticipants(
                tx,
                roomId,
                cp.voyageEpoch,
                [s.userId, offer.fromUserId],
              );
              if (members.size === 2) {
                if (!(await canExchange(tx, roomId, payments))) return null;
                await rememberPayments(tx, roomId, cp.voyageEpoch, payments);
              }
              return members;
            }),
          );
          if (!seats || seats.size !== 2) {
            // The offer was reserved, so departure cleanup could not see it.
            // A public offer still has other buyers. A direct one does not.
            if (cp === roomCheckpoints.get(roomId) && cp.phase === "barter") {
              if (!seats || seats.has(offer.fromUserId)) {
                if (seats && offer.targetUserId)
                  notifyPoster(roomId, "barter:canceled", offer);
                else
                  roomBarterOffers.set(roomId, [...barterList(roomId), offer]);
              }
              broadcastBarter(roomId);
            }
            socket.emit("barter:accept:fail", {
              roomId,
              offerId: offer.id,
              reason: seats
                ? "That offer is no longer available."
                : "Check the available Gold and cargo, then try again after saving.",
            });
            return;
          }
        } catch (error) {
          if (cp === roomCheckpoints.get(roomId) && cp.phase === "barter") {
            roomBarterOffers.set(roomId, [...barterList(roomId), offer]);
            broadcastBarter(roomId);
          }
          socket.emit("barter:accept:fail", {
            roomId,
            offerId: offer.id,
            reason: "Unable to settle that offer.",
          });
          throw error;
        }
        emitOrQueueToUser(s.userId, roomId, "barter:fulfilled", fulfilled);
        emitOrQueueToUser(
          offer.fromUserId,
          roomId,
          "barter:fulfilled",
          fulfilled,
        );
        broadcastBarter(roomId);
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
