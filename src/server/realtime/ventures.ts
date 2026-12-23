// =====================================================================
// PortMasters 2: Jade Horizon: Convoy Ventures persistence & settlement
// All state transitions run through withRoomLock so concurrent
// contributions cannot overwrite one another or claim a voyage twice.
// =====================================================================
import { db } from "../../lib/db";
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
import type { RealtimeShared, RoomSocketTools } from "./context";
import { currentEpoch } from "./loans";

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

async function settleVenture(
  shared: RealtimeShared,
  venture: { id: string; roomId: string; contributions: string },
  outcome: VentureOutcome,
): Promise<void> {
  const contributions = parseVentureContributions(venture.contributions);
  const settlements = computeSettlements(contributions, outcome);
  await db.convoyVenture.update({
    where: { id: venture.id },
    data: { status: outcome, resolvedAt: new Date() },
  });
  // Emit room wide for all connected tabs, plus queue individual settlement
  // delivery if any contributor was offline/reconnecting during resolution.
  shared.io.to(`room:${venture.roomId}`).emit("venture:settled", {
    roomId: venture.roomId,
    ventureId: venture.id,
    outcome,
    settlements,
  });
  for (const s of settlements) {
    if ((shared.userSockets.get(s.userId)?.size ?? 0) === 0) {
      shared.emitOrQueueToUser(s.userId, venture.roomId, "venture:settled", {
        roomId: venture.roomId,
        ventureId: venture.id,
        outcome,
        settlements: [s],
      });
    }
  }
  if (settlements.length) {
    shared.io.to(`room:${venture.roomId}`).emit("room:system", {
      roomId: venture.roomId,
      content: ventureAnnouncementFor(outcome),
    });
  }
}

async function destroyOtherOpenVentures(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
  exceptVentureId: string,
): Promise<void> {
  const others = await db.convoyVenture.findMany({
    where: {
      roomId,
      voyageEpoch,
      status: "open",
      id: { not: exceptVentureId },
    },
  });
  for (const v of others) await settleVenture(shared, v, "destroyed");
}

export async function resolveExpiredVentures(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
  currentRound: number,
  forceAll: boolean,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const open = await db.convoyVenture.findMany({
      where: { roomId, voyageEpoch, status: "open" },
    });
    let anyResolved = false;
    for (const v of open) {
      if (forceAll || currentRound > v.deadlineRound) {
        await settleVenture(shared, v, "failed");
        anyResolved = true;
      }
    }
    if (anyResolved) await broadcastVentures(shared, roomId, voyageEpoch);
  });
}

export function registerVentureHandlers(
  shared: RealtimeShared,
  { socket, safeOn, requireRoomSocket }: RoomSocketTools,
) {
  const { io, emitToUser, withRoomLock } = shared;

  safeOn<{ roomId?: string }>("venture:state:request", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const epoch = await currentEpoch(ctx.roomId);
    if (epoch === null) return;
    socket.emit("venture:update", await roomVentureState(ctx.roomId, epoch));
  });

  safeOn<{ roomId?: string; targetGold?: number; deadlineRound?: number }>(
    "venture:post",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const targetGold = Math.floor(Number(payload?.targetGold));
      const deadlineRound = Math.floor(Number(payload?.deadlineRound));
      if (!Number.isFinite(targetGold) || !Number.isFinite(deadlineRound)) {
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
        if (!room || !room.started || room.currentPhase === "concluded") {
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
        if (
          deadlineRound < bounds.minRound ||
          deadlineRound > bounds.maxRound
        ) {
          socket.emit("venture:error", {
            roomId,
            error: `Deadline must be between round ${bounds.minRound} and round ${bounds.maxRound}.`,
          });
          return;
        }
        await db.convoyVenture.create({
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
        await broadcastVentures(shared, roomId, room.voyageEpoch);
        io.to(`room:${roomId}`).emit("room:system", {
          roomId,
          content: `⚓ ${s.user.displayName} posted a Convoy Venture: ${targetGold} Gold needed by Round ${deadlineRound}.`,
        });
      });
    },
  );

  safeOn<{ roomId?: string; ventureId?: string; amount?: number }>(
    "venture:contribute",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const ventureId = payload?.ventureId;
      const amount = Math.floor(Number(payload?.amount));
      if (!ventureId || !Number.isFinite(amount) || amount <= 0) {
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
            select: { currentRound: true, voyageEpoch: true, started: true },
          }),
        ]);
        if (
          !room ||
          !room.started ||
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
        const updated = await db.convoyVenture.update({
          where: { id: ventureId },
          data: { contributions: JSON.stringify(contributions) },
        });
        emitToUser(s.userId, "venture:contributed", {
          roomId,
          ventureId,
          accepted,
        });
        if (currentTotal + accepted >= venture.targetGold) {
          await settleVenture(shared, updated, "filled");
          await destroyOtherOpenVentures(
            shared,
            roomId,
            venture.voyageEpoch,
            venture.id,
          );
        }
        await broadcastVentures(shared, roomId, venture.voyageEpoch);
      });
    },
  );
}
