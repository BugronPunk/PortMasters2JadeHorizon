// =====================================================================
// PortMasters 2: Jade Horizon: Convoy Ventures persistence & settlement
// All state transitions run through withRoomLock so concurrent
// contributions cannot overwrite one another or claim a voyage twice.
// =====================================================================
import { db } from "../../lib/db";
import {
  computeSettlements,
  parseVentureContributions,
  ventureAnnouncementFor,
  ventureTotal,
  type VentureOutcome,
} from "../../lib/game/convoy";
import type { ConvoyVentureSummary } from "../../lib/realtimeTypes";
import type { RealtimeShared } from "./context";

export function ventureSummary(v: {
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

export async function hasRoomClaimedVenture(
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

export async function broadcastVentures(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
): Promise<void> {
  const state = await roomVentureState(roomId, voyageEpoch);
  shared.io.to(`room:${roomId}`).emit("venture:update", state);
}

export async function settleVenture(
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

export async function destroyOtherOpenVentures(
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
