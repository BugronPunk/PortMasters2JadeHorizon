// Once-per-voyage news and the captain detail relay.
import { db } from "../../lib/db";
import {
  TIDEWATCH_SURGE_THRESHOLD,
  WORD_ON_THE_DOCKS_REWARD,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "../../lib/game/constants";
import { captureSightFor, cargoBand } from "../../lib/game/partialSight";
import type { PlayerDetailData } from "../../lib/usePlayerDetail";
import type { RealtimeShared, RoomSocketTools, SocketState } from "./context";

type HarborRoom = {
  id: string;
  started: boolean;
  solo: boolean;
  currentPhase: string;
  voyageEpoch: number;
  docksWinnerId: string | null;
  tidewatchSurge: boolean;
};

// Claim the winner in the room itself. Two simultaneous fifth orders, a
// repeated report or a server restart can never award the same race twice.
async function claimDocks(
  shared: RealtimeShared,
  s: SocketState,
  roomId: string,
  voyageEpoch: number,
) {
  const won = await db.room.updateMany({
    where: {
      id: roomId,
      voyageEpoch,
      started: true,
      solo: false,
      currentPhase: { not: "concluded" },
      docksWinnerId: null,
      members: { some: { userId: s.userId } },
    },
    data: { docksWinnerId: s.userId },
  });
  if (!won.count) return;
  const harbor = shared.io.to(`room:${roomId}`);
  harbor.emit("docks:won", {
    roomId,
    voyageEpoch,
    winnerId: s.userId,
    winnerName: s.user.displayName,
    reward: WORD_ON_THE_DOCKS_REWARD,
  });
  harbor.emit("room:system", {
    roomId,
    content: `📣 Word on the Docks: ${s.user.displayName} was first to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders this voyage, and pockets ${WORD_ON_THE_DOCKS_REWARD} Gold for it!`,
  });
}

// A status report follows save hydration. Replay only missing effects to
// that socket, even if a reconnect also missed the first claim itself.
export async function syncHarborMilestones(
  shared: RealtimeShared,
  socket: RoomSocketTools["socket"],
  s: SocketState,
  room: HarborRoom,
  report: {
    pendingDocksClaim?: number;
    docksRewardClaimed?: boolean;
    tidewatchSurge?: boolean;
  },
  combinedReputation: number,
) {
  if (room.solo || !room.started || room.currentPhase === "concluded") return;
  const { id: roomId, voyageEpoch } = room;
  const pending = report.pendingDocksClaim === WORD_ON_THE_DOCKS_THRESHOLD;
  if (room.docksWinnerId) {
    if (
      pending ||
      (room.docksWinnerId === s.userId && report.docksRewardClaimed === false)
    ) {
      socket.emit("docks:won", {
        roomId,
        voyageEpoch,
        winnerId: room.docksWinnerId,
        restored: true,
      });
    }
  } else if (pending) {
    await claimDocks(shared, s, roomId, voyageEpoch);
  }
  if (room.tidewatchSurge) {
    if (report.tidewatchSurge === false) {
      socket.emit("tidewatch:surge", { roomId, voyageEpoch });
    }
    return;
  }
  if (
    combinedReputation < TIDEWATCH_SURGE_THRESHOLD ||
    !Number.isFinite(combinedReputation)
  )
    return;
  const surged = await db.room.updateMany({
    where: {
      id: roomId,
      voyageEpoch,
      started: true,
      solo: false,
      currentPhase: { not: "concluded" },
      tidewatchSurge: false,
    },
    data: { tidewatchSurge: true },
  });
  if (!surged.count) return;
  const harbor = shared.io.to(`room:${roomId}`);
  harbor.emit("tidewatch:surge", { roomId, voyageEpoch });
  harbor.emit("room:system", {
    roomId,
    content:
      "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins every captain's Port Purchase board, for the rest of this voyage.",
  });
}

export function registerHarborHandlers(
  shared: RealtimeShared,
  { socket, safeOn, requireRoomSocket }: RoomSocketTools,
) {
  const { io, latestSocketIdForUser } = shared;
  safeOn<{ roomId?: string; voyageEpoch?: number; total?: number }>(
    "docks:claim",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx || payload?.total !== WORD_ON_THE_DOCKS_THRESHOLD) return;
      const { s, roomId } = ctx;
      if (socket.id !== latestSocketIdForUser(s.userId, roomId)) return;
      await claimDocks(shared, s, roomId, payload.voyageEpoch ?? 0);
    },
  );

  safeOn<{ roomId?: string; targetUserId?: string; requestId?: string }>(
    "player:detail:request",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx || !payload?.targetUserId) return;
      const { s, roomId } = ctx;
      const target = latestSocketIdForUser(payload.targetUserId, roomId);
      if (!target) {
        socket.emit("player:detail:response", {
          roomId,
          targetUserId: payload.targetUserId,
          requestId: payload.requestId,
          data: null,
        });
        return;
      }
      io.to(target).emit("player:detail:request", {
        roomId,
        targetUserId: payload.targetUserId,
        requesterId: s.userId,
        requestId: payload.requestId,
      });
    },
  );

  safeOn<{
    roomId?: string;
    targetUserId?: string;
    requesterId?: string;
    requestId?: string;
    data?: PlayerDetailData;
  }>("player:detail:response", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx || payload?.targetUserId !== ctx.s.userId || !payload.requesterId)
      return;
    const { s, roomId } = ctx;
    const { requesterId, data } = payload;
    // Filter while relaying, before another captain's browser gets the
    // snapshot. A band minimum renders the same label in both languages.
    const partial =
      captureSightFor({
        isSelf: requesterId === s.userId,
        sameRoom: true,
        phase: data?.phase,
      }) === "partial";
    const visible =
      data && partial
        ? {
            round: data.round,
            phase: data.phase,
            gameOver: data.gameOver,
            money: data.money,
            score: data.score,
            shipLevel: data.shipLevel,
            inventory: Object.fromEntries(
              Object.entries(data.inventory ?? {}).map(([item, count]) => [
                item,
                cargoBand(count).min,
              ]),
            ),
            workers: {},
            equippedModules: [],
            logs: [],
          }
        : (data ?? null);
    for (const sid of shared.userSockets.get(requesterId) ?? []) {
      if (shared.sockets.get(sid)?.roomId !== roomId) continue;
      io.to(sid).emit("player:detail:response", {
        roomId,
        targetUserId: s.userId,
        requestId: payload.requestId,
        data: visible,
      });
    }
  });
}

// Presence drives live interaction. House Rally counts every seated
// captain, including anyone still in the reconnect grace period.
export async function broadcastHarborRoster(
  shared: RealtimeShared,
  roomId: string,
  roomMutedUsers: Map<string, Set<string>>,
) {
  try {
    const room = await db.room.findUnique({
      where: { id: roomId },
      select: { hostId: true, members: { select: { userId: true } } },
    });
    if (!room) return;
    // Only the host can lift a mute, and the host has no self-mute control.
    roomMutedUsers.get(roomId)?.delete(room.hostId);
    const seatedUserIds = room.members.map((m) => m.userId);
    shared.io.to(`room:${roomId}`).emit("room:members", {
      roomId,
      members: shared
        .roomMembers(roomId)
        .filter((m) => seatedUserIds.includes(m.id)),
      seatedUserIds,
      hostId: room.hostId,
      mutedUserIds: Array.from(roomMutedUsers.get(roomId) ?? []),
    });
  } catch (err) {
    console.error(`[room:members] ${roomId}`, err);
  }
}
