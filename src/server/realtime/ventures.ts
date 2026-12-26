import { db } from "../../lib/db";
import type { Prisma } from "../../../generated/prisma";
import {
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_TARGET,
  CONVOY_VENTURE_PAYOUT_MULTIPLIER,
} from "../../lib/game/constants";
import { roundsFor } from "../../lib/game/difficulty";
import {
  computeAcceptedContribution,
  computeSettlements,
  computeVentureDeadlineBounds,
  parseVentureContributions,
  ventureAnnouncementFor,
  ventureTotal,
  type VentureOutcome,
} from "../../lib/game/convoy";
import type { ConvoyVentureSummary } from "../../lib/realtimeTypes";
import type { RealtimeShared, RoomSocketTools, StatusCache } from "./context";
import { currentEpoch } from "./loans";
import {
  PAYMENT_UNAVAILABLE,
  paymentParticipants,
  rememberPayments,
  type Payment,
} from "./payments";

function ventureSummary(v: {
  id: string;
  posterId: string;
  posterName: string;
  targetGold: number;
  deadlineRound: number;
  payoutMultiplier: number;
  contributions: string;
  status: string;
}): ConvoyVentureSummary {
  const contributions = parseVentureContributions(v.contributions);
  return {
    id: v.id,
    posterId: v.posterId,
    posterName: v.posterName,
    targetGold: v.targetGold,
    deadlineRound: v.deadlineRound,
    payoutMultiplier: v.payoutMultiplier,
    status: v.status,
    total: ventureTotal(contributions),
    contributions: Object.entries(contributions).map(([userId, c]) => ({
      userId,
      name: c.name,
      amount: c.amount,
    })),
  };
}

async function hasRoomClaimedVenture(
  roomId: string,
  voyageEpoch: number,
): Promise<boolean> {
  const filled = await db.convoyVenture.findFirst({
    where: { roomId, voyageEpoch, status: "filled" },
    select: { id: true },
  });
  return Boolean(filled);
}

export async function roomVentureState(roomId: string, voyageEpoch: number) {
  const [ventures, locked] = await Promise.all([
    db.convoyVenture.findMany({
      where: { roomId, voyageEpoch, status: "open" },
      orderBy: { createdAt: "asc" },
    }),
    hasRoomClaimedVenture(roomId, voyageEpoch),
  ]);
  return {
    roomId,
    voyageEpoch,
    ventures: ventures.map(ventureSummary),
    locked,
  };
}

async function broadcastVentures(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
): Promise<void> {
  const state = await roomVentureState(roomId, voyageEpoch);
  shared.io.to(`room:${roomId}`).emit("venture:update", state);
}

function ventureResult(
  venture: {
    id: string;
    roomId: string;
    voyageEpoch: number;
    contributions: string;
    payoutMultiplier: number;
  },
  outcome: VentureOutcome,
) {
  const contributions = parseVentureContributions(venture.contributions);
  const { payoutMultiplier } = venture;
  const settlements = computeSettlements(
    contributions,
    outcome,
    payoutMultiplier,
  );
  return {
    roomId: venture.roomId,
    voyageEpoch: venture.voyageEpoch,
    ventureId: venture.id,
    payoutMultiplier,
    outcome,
    settlements,
  };
}

// Omit the round at voyage end to settle every outstanding stake.
export async function closeVoyageVentures(
  tx: Prisma.TransactionClient,
  roomId: string,
  voyageEpoch: number,
  currentRound?: number,
) {
  const closed = await tx.convoyVenture.updateManyAndReturn({
    where: {
      roomId,
      voyageEpoch,
      status: "open",
      ...(currentRound === undefined
        ? {}
        : { deadlineRound: { lt: currentRound } }),
    },
    data: { status: "failed", resolvedAt: new Date() },
  });
  const results = closed.map((v) => ventureResult(v, "failed"));
  await rememberPayments(
    tx,
    roomId,
    voyageEpoch,
    results.flatMap(venturePayments),
  );
  return results;
}

function venturePayments(result: ReturnType<typeof ventureResult>): Payment[] {
  return result.settlements.map((s) => ({
    userId: s.userId,
    receipt: `venture:${result.ventureId}`,
    event: "venture:settled",
    payload: { ...result, settlements: [s] },
  }));
}

export function publishVentureResult(
  shared: RealtimeShared,
  result: ReturnType<typeof ventureResult>,
) {
  const { roomId, outcome, settlements } = result;
  // Every contributor has a durable copy until their next successful save.
  shared.io.to(`room:${roomId}`).emit("venture:settled", result);
  if (settlements.length) {
    shared.io.to(`room:${roomId}`).emit("room:system", {
      roomId,
      content: ventureAnnouncementFor(outcome, result.payoutMultiplier),
    });
  }
}

export async function resolveExpiredVentures(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
  currentRound?: number,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const failed = await db.$transaction((tx) =>
      closeVoyageVentures(tx, roomId, voyageEpoch, currentRound),
    );
    if (!failed.length) return;
    for (const result of failed) publishVentureResult(shared, result);
    await broadcastVentures(shared, roomId, voyageEpoch);
  });
}

export function registerVentureHandlers(
  shared: RealtimeShared,
  { socket, safeOn, requireRoomSocket }: RoomSocketTools,
  statuses: StatusCache,
) {
  const { io, emitOrQueueToUser, withRoomLock } = shared;

  safeOn<{ roomId?: string }>("venture:state:request", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const epoch = await currentEpoch(ctx.roomId);
    if (epoch === null) return;
    socket.emit("venture:update", await roomVentureState(ctx.roomId, epoch));
  });

  safeOn<{
    roomId?: string;
    targetGold?: number;
    deadlineRound?: number;
    voyageEpoch?: number;
  }>("venture:post", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const { targetGold, deadlineRound } = payload ?? {};
    if (
      typeof targetGold !== "number" ||
      typeof deadlineRound !== "number" ||
      !Number.isSafeInteger(targetGold) ||
      !Number.isSafeInteger(deadlineRound)
    ) {
      socket.emit("venture:error", { roomId, error: "Invalid venture." });
      return;
    }
    if (
      targetGold < CONVOY_VENTURE_MIN_TARGET ||
      targetGold > CONVOY_VENTURE_MAX_TARGET
    ) {
      socket.emit("venture:error", {
        roomId,
        error: `Target must be between ${CONVOY_VENTURE_MIN_TARGET} and ${CONVOY_VENTURE_MAX_TARGET} Gold.`,
      });
      return;
    }

    await withRoomLock(roomId, async () => {
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: {
          started: true,
          currentPhase: true,
          voyageEpoch: true,
          currentRound: true,
          difficulty: true,
          solo: true,
        },
      });
      if (
        !room ||
        !room.started ||
        room.currentPhase === "concluded" ||
        room.voyageEpoch !== (payload.voyageEpoch ?? 0) ||
        statuses.get(roomId)?.get(s.userId)?.gameOver
      ) {
        socket.emit("venture:error", { roomId, error: "Invalid venture." });
        return;
      }
      if (room.solo) {
        socket.emit("venture:error", {
          roomId,
          error: "Convoy Ventures are not available on a solo voyage.",
        });
        return;
      }
      if (await hasRoomClaimedVenture(roomId, room.voyageEpoch)) {
        socket.emit("venture:error", {
          roomId,
          error:
            "This harbor has already used its one Convoy Venture for this voyage.",
        });
        return;
      }
      const bounds = computeVentureDeadlineBounds(
        room.currentRound,
        roundsFor(room.difficulty),
        CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
        CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
      );
      if (!bounds) {
        socket.emit("venture:error", {
          roomId,
          error:
            "Too late in the voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward.",
        });
        return;
      }
      if (deadlineRound < bounds.minRound || deadlineRound > bounds.maxRound) {
        socket.emit("venture:error", {
          roomId,
          error: `Deadline must be between round ${bounds.minRound} and round ${bounds.maxRound}.`,
        });
        return;
      }
      const posted = await db.$transaction(async (tx) => {
        const seats = await paymentParticipants(tx, roomId, room.voyageEpoch, [
          s.userId,
        ]);
        if (!seats.has(s.userId)) return false;
        await tx.convoyVenture.create({
          data: {
            roomId,
            voyageEpoch: room.voyageEpoch,
            posterId: s.userId,
            posterName: s.user.displayName,
            targetGold,
            deadlineRound,
            payoutMultiplier: CONVOY_VENTURE_PAYOUT_MULTIPLIER,
          },
        });
        return true;
      });
      if (!posted) {
        socket.emit("venture:error", { roomId, error: "Invalid venture." });
        return;
      }
      await broadcastVentures(shared, roomId, room.voyageEpoch);
      io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `⚓ ${s.user.displayName} posted a Convoy Venture: ${targetGold} Gold needed by Round ${deadlineRound}.`,
      });
    });
  });

  safeOn<{ roomId?: string; ventureId?: string; amount?: number }>(
    "venture:contribute",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const { ventureId, amount } = payload ?? {};
      if (
        typeof ventureId !== "string" ||
        !ventureId ||
        typeof amount !== "number" ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        socket.emit("venture:error", {
          roomId,
          error: "Invalid contribution.",
        });
        return;
      }

      await withRoomLock(roomId, async () => {
        const [venture, room] = await Promise.all([
          db.convoyVenture.findUnique({ where: { id: ventureId } }),
          db.room.findUnique({
            where: { id: roomId },
            select: {
              currentRound: true,
              voyageEpoch: true,
              started: true,
              solo: true,
              currentPhase: true,
            },
          }),
        ]);
        if (
          !room ||
          !room.started ||
          room.solo ||
          room.currentPhase === "concluded" ||
          statuses.get(roomId)?.get(s.userId)?.gameOver ||
          !venture ||
          venture.roomId !== roomId ||
          venture.voyageEpoch !== room.voyageEpoch ||
          venture.status !== "open"
        ) {
          socket.emit("venture:error", {
            roomId,
            error: "That venture is no longer open.",
          });
          return;
        }
        if (await hasRoomClaimedVenture(roomId, venture.voyageEpoch)) {
          socket.emit("venture:error", {
            roomId,
            error:
              "This harbor has already used its one Convoy Venture for this voyage.",
          });
          return;
        }
        if (room.currentRound > venture.deadlineRound) {
          socket.emit("venture:error", {
            roomId,
            error: "That venture's deadline has already passed.",
          });
          return;
        }
        const contributions = parseVentureContributions(venture.contributions);
        const currentTotal = ventureTotal(contributions);
        const existing = contributions[s.userId];
        const accepted = computeAcceptedContribution(
          currentTotal,
          venture.targetGold,
          amount,
          existing?.amount ?? 0,
          CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
        );
        if (accepted <= 0) {
          const atOwnShareCap =
            currentTotal < venture.targetGold &&
            (existing?.amount ?? 0) >=
              Math.ceil(
                venture.targetGold * CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
              );
          socket.emit("venture:error", {
            roomId,
            error: atOwnShareCap
              ? "You've already backed this venture as much as any single captain can. It needs another captain to fund the rest."
              : "That venture is already fully funded.",
          });
          return;
        }

        contributions[s.userId] = {
          name: s.user.displayName,
          amount: (existing?.amount ?? 0) + accepted,
        };
        const stake = {
          roomId,
          voyageEpoch: room.voyageEpoch,
          ventureId,
          accepted,
          total: contributions[s.userId].amount,
        };
        const results = await db.$transaction(async (tx) => {
          const seats = await paymentParticipants(
            tx,
            roomId,
            room.voyageEpoch,
            [s.userId],
            { userId: s.userId, gold: accepted },
          );
          if (!seats.has(s.userId)) return null;
          const filled = currentTotal + accepted >= venture.targetGold;
          const updated = await tx.convoyVenture.update({
            where: { id: ventureId },
            data: {
              contributions: JSON.stringify(contributions),
              ...(filled ? { status: "filled", resolvedAt: new Date() } : {}),
            },
          });
          const payouts: ReturnType<typeof ventureResult>[] = [];
          if (filled) {
            payouts.push(ventureResult(updated, "filled"));
            const where = {
              roomId,
              voyageEpoch: room.voyageEpoch,
              status: "open",
            };
            const others = await tx.convoyVenture.updateManyAndReturn({
              where,
              data: { status: "destroyed", resolvedAt: new Date() },
            });
            for (const other of others)
              payouts.push(ventureResult(other, "destroyed"));
          }
          // Debit first, then return the winning stake and any cancellations.
          await rememberPayments(tx, roomId, room.voyageEpoch, [
            {
              userId: s.userId,
              receipt: `stake:${ventureId}:${stake.total}`,
              event: "venture:contributed",
              payload: stake,
            },
            ...payouts.flatMap(venturePayments),
          ]);
          return payouts;
        });
        if (!results) {
          socket.emit("venture:error", {
            roomId,
            error: PAYMENT_UNAVAILABLE,
          });
          return;
        }
        emitOrQueueToUser(s.userId, roomId, "venture:contributed", stake);
        for (const result of results) publishVentureResult(shared, result);
        await broadcastVentures(shared, roomId, venture.voyageEpoch);
      });
    },
  );
}
