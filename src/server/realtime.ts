import type { Server as HttpServer } from "http";
import { Server, type Socket } from "socket.io";
import { db } from "../lib/db";
import { getUserFromToken, SESSION_COOKIE_NAME } from "../lib/auth";
import { publicUser, type PublicUser } from "../lib/publicUser";
import { leaveRoomForUser, type LeaveRoomResult } from "../lib/rooms";
import { registerRealtimeModeration } from "../lib/admin/bridge";
import { confirmQuickStartSeat } from "./quickStartQueue";
import { normalizeRole } from "../lib/admin/rules";
import {
  broadcastHarborRoster,
  registerHarborHandlers,
  syncHarborMilestones,
} from "./realtime/harbor";
import { asOriginId } from "../lib/game/houseRally";
import { normalizeVoyageMode } from "../lib/game/difficulty";
import { normalizeVoyageOutcome } from "../lib/game/types";
import { checkpointRank } from "../lib/game/checkpoint";
import type { CaptainStatus, VoyageStanding } from "../lib/realtimeTypes";
import {
  createRealtimeShared,
  type RoomSocketTools,
  type SocketState,
  type StatusCache,
} from "./realtime/context";
import { createAidBoard } from "./realtime/aid";
import { replayPayments } from "./realtime/payments";
import { createBarterBoard } from "./realtime/barter";
import { registerChatHandlers } from "./realtime/chat";
import { createPhaseSync } from "./realtime/phases";
import {
  clearRoomLoans,
  currentEpoch,
  roomLoanState,
  pruneStaleLoansOnBoot,
  registerLoanHandlers,
  resolveBorrowerDeparture,
} from "./realtime/loans";
import {
  registerVentureHandlers,
  resolveExpiredVentures,
  roomVentureState,
} from "./realtime/ventures";
import { maybeConcludeVoyage } from "./realtime/conclusion";
import {
  fleetDeparture,
  fleetLaunch,
  registerFleetHandlers,
} from "./realtime/fleet";

const DEPARTURE_GRACE_MS = 30_000;

function readSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === SESSION_COOKIE_NAME) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function attachRealtime(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  const shared = createRealtimeShared(io);
  const {
    sockets,
    userSockets,
    emitToUser,
    flushPendingDeliveries,
    latestSocketIdForUser,
    clearPendingForRoom,
  } = shared;

  const roomMutedUsers = new Map<string, Set<string>>();
  const roomStatuses: StatusCache = new Map();
  const departureTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const startingRooms = new Set<string>();
  const restartingRooms = new Set<string>();
  const concludedRooms = new Set<string>();
  const {
    roomCheckpoints,
    getCheckpoint,
    readyStatePayload,
    broadcastReadyState,
    maybeAdvance,
    forgetPhases,
    registerPhaseHandlers,
  } = createPhaseSync(shared, roomStatuses);
  const {
    sendBarterTo,
    clearBarter,
    removeUserBarterOffers,
    registerBarterHandlers,
  } = createBarterBoard(shared, roomCheckpoints, roomStatuses);
  const { sendAidTo, clearAid, removeUserAidRequest, registerAidHandlers } =
    createAidBoard(shared, roomCheckpoints, roomStatuses);

  function onlineUsers(): Array<PublicUser & { roomId: string | null }> {
    const seen = new Map<string, PublicUser & { roomId: string | null }>();
    for (const s of sockets.values()) {
      if (s.authed && s.userId && !seen.has(s.userId)) {
        seen.set(s.userId, { ...s.user, roomId: s.roomId });
      }
    }
    return Array.from(seen.values());
  }

  function broadcastPresence() {
    io.to("lobby").emit("presence:update", { users: onlineUsers() });
  }

  function hasSocketInRoom(roomId: string, userId: string): boolean {
    for (const sid of userSockets.get(userId) ?? []) {
      if (sockets.get(sid)?.roomId === roomId) return true;
    }
    return false;
  }

  function emitRoomMembers(roomId: string) {
    return broadcastHarborRoster(shared, roomId, roomMutedUsers);
  }

  function rememberStatus(roomId: string, payload: CaptainStatus) {
    let m = roomStatuses.get(roomId);
    if (!m) {
      m = new Map();
      roomStatuses.set(roomId, m);
    }
    m.set(payload.user.id, payload);
  }

  function sendStatusBatchTo(roomId: string, socketId: string) {
    const m = roomStatuses.get(roomId);
    if (!m) return;
    for (const st of m.values()) {
      io.to(socketId).emit("game:status", st);
    }
  }

  function forgetStatus(roomId: string, userId: string) {
    const m = roomStatuses.get(roomId);
    if (!m) return;
    m.delete(userId);
    if (m.size === 0) roomStatuses.delete(roomId);
  }

  function forgetStatusIfLastRoomSocket(roomId: string, userId: string) {
    if (!hasSocketInRoom(roomId, userId)) forgetStatus(roomId, userId);
  }

  // Everything a harbor keeps in memory for one voyage. The host's mutes last
  // as long, but a restart has to announce those itself.
  function clearVoyageState(roomId: string) {
    clearBarter(roomId);
    clearAid(roomId);
    forgetPhases(roomId);
    roomStatuses.delete(roomId);
    concludedRooms.delete(roomId);
    clearPendingForRoom(roomId);
  }

  function clearRoomRuntimeState(roomId: string) {
    clearVoyageState(roomId);
    roomMutedUsers.delete(roomId);
    const prefix = `${roomId}:`;
    for (const [key, timer] of departureTimers) {
      if (key.startsWith(prefix)) {
        clearTimeout(timer);
        departureTimers.delete(key);
      }
    }
  }

  function combinedReputation(roomId: string): number {
    const statuses = roomStatuses.get(roomId);
    if (!statuses) return 0;
    let total = 0;
    for (const st of statuses.values()) total += st.reputation ?? 0;
    return total;
  }

  function cancelDeparture(roomId: string, userId: string): boolean {
    const key = `${roomId}:${userId}`;
    const t = departureTimers.get(key);
    if (!t) return false;
    clearTimeout(t);
    departureTimers.delete(key);
    return true;
  }

  // The last round's loans are settled as the voyage ends, so a lender or a
  // backer may still be adding up what they were just paid. The conclusion
  // waits for that report, or their Renown would be reckoned without it.
  const waitingToConclude = new Set<string>();

  async function concludeVoyageSafely(roomId: string) {
    const wait = shared.settlingFor(roomId);
    if (wait > 0) {
      if (waitingToConclude.has(roomId)) return;
      waitingToConclude.add(roomId);
      setTimeout(() => {
        waitingToConclude.delete(roomId);
        void concludeVoyageSafely(roomId);
      }, wait);
      return;
    }
    try {
      await maybeConcludeVoyage(
        shared,
        roomId,
        roomStatuses,
        roomCheckpoints,
        concludedRooms,
      );
    } catch (err) {
      concludedRooms.delete(roomId);
      console.error(`[voyage:conclude] ${roomId}`, err);
    }
  }

  async function syncPostDeparture(
    roomId: string,
    userId: string,
    notice: string | null,
    roomDeletedHint?: boolean,
  ) {
    forgetStatus(roomId, userId);
    removeUserBarterOffers(roomId, userId);
    removeUserAidRequest(roomId, userId);

    const stillExists =
      roomDeletedHint !== undefined
        ? !roomDeletedHint
        : Boolean(
            await db.room.findUnique({
              where: { id: roomId },
              select: { id: true },
            }),
          );
    if (!stillExists) {
      clearRoomRuntimeState(roomId);
      return;
    }

    if (notice) {
      io.to(`room:${roomId}`).emit("room:system", { roomId, content: notice });
    }
    // A captain who leaves a fleet voyage is laid up on
    // autopilot, so the fleet keeps its size and its demand. Nothing happens
    // in any other harbor or with Fleet switched off.
    await resolveBorrowerDeparture(shared, roomId, userId, roomStatuses);
    await fleetDeparture(shared, roomId, userId);
    await emitRoomMembers(roomId);
    const cp = await getCheckpoint(roomId);
    await broadcastReadyState(roomId, cp);
    await maybeAdvance(roomId, cp);
    await concludeVoyageSafely(roomId);
  }

  function scheduleDeparture(
    roomId: string,
    userId: string,
    displayName: string,
  ) {
    const key = `${roomId}:${userId}`;
    cancelDeparture(roomId, userId);
    const t = setTimeout(async () => {
      departureTimers.delete(key);
      if (hasSocketInRoom(roomId, userId)) return;
      const soloRoom = await db.room
        .findUnique({ where: { id: roomId }, select: { solo: true } })
        .catch(() => ({ solo: true }));
      if (soloRoom?.solo || hasSocketInRoom(roomId, userId)) return;

      const result = await leaveRoomForUser(userId, roomId).catch(() => null);
      if (!result || result.skipped) return;
      await syncPostDeparture(
        roomId,
        userId,
        result.roomDeleted
          ? null
          : `${displayName}'s voyage has ended; they are no longer a member of this harbor`,
        result.roomDeleted,
      );
    }, DEPARTURE_GRACE_MS);
    departureTimers.set(key, t);
  }

  async function authenticate(socket: Socket): Promise<PublicUser | null> {
    const token = readSessionCookie(socket.handshake?.headers?.cookie);
    if (!token) {
      socket.emit("auth:fail", { error: "Missing session" });
      return null;
    }
    const row = await getUserFromToken(token);
    if (!row) {
      socket.emit("auth:fail", { error: "Invalid or expired session" });
      return null;
    }
    const user = publicUser(row);
    const state = sockets.get(socket.id);
    if (!state) return null;

    if (state.authed && state.userId && state.userId !== user.id) {
      const oldUserId = state.userId;
      const oldSet = userSockets.get(oldUserId);
      if (oldSet) {
        oldSet.delete(socket.id);
        if (oldSet.size === 0) userSockets.delete(oldUserId);
      }
      if (state.roomId) {
        const oldRoomId = state.roomId;
        socket.leave(`room:${oldRoomId}`);
        state.roomId = null;
        forgetStatusIfLastRoomSocket(oldRoomId, oldUserId);
        void emitRoomMembers(oldRoomId);
      }
    }

    state.userId = user.id;
    state.user = user;
    state.authed = true;
    socket.join("lobby");

    let set = userSockets.get(user.id);
    if (!set) {
      set = new Set();
      userSockets.set(user.id, set);
    }
    set.add(socket.id);
    socket.emit("auth:ok", { user });
    socket.emit("auth:role", { id: user.id, role: normalizeRole(row.role) });
    broadcastPresence();
    return user;
  }

  io.on("connection", (socket) => {
    sockets.set(socket.id, {
      userId: "",
      user: { id: "", username: "", displayName: "", avatarHue: 0 },
      roomId: null,
      authed: false,
    });

    let authInFlight: Promise<PublicUser | null> = authenticate(socket).catch(
      (err) => {
        console.error("[realtime:auth]", err);
        return null;
      },
    );

    const ensureAuthed = async (): Promise<SocketState | null> => {
      await authInFlight;
      const s = sockets.get(socket.id);
      if (!s || !s.authed) {
        socket.emit("auth:fail", { error: "Authenticate first" });
        return null;
      }
      return s;
    };

    const requireRoomSocket: RoomSocketTools["requireRoomSocket"] = async (
      payload,
    ) => {
      const s = await ensureAuthed();
      if (!s) return null;
      const roomId = payload?.roomId ?? s.roomId;
      if (!roomId || roomId !== s.roomId) return null;
      return { s, roomId };
    };

    const requireHost: RoomSocketTools["requireHost"] = async (
      roomId,
      userId,
      errMsg,
    ) => {
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: {
          hostId: true,
          started: true,
          solo: true,
          mode: true,
          voyageEpoch: true,
          dailyKey: true,
        },
      });
      if (!room || room.hostId !== userId) {
        if (errMsg) socket.emit("room:error", { roomId, error: errMsg });
        return null;
      }
      return room;
    };

    function safeOn<T>(
      event: string,
      handler: (payload: T) => Promise<void> | void,
    ) {
      socket.on(event, (payload: T) => {
        Promise.resolve(handler(payload)).catch((err) => {
          console.error(`[realtime:${event}]`, err);
        });
      });
    }

    const tools: RoomSocketTools = {
      socket,
      safeOn,
      ensureAuthed,
      requireRoomSocket,
      requireHost,
    };
    registerPhaseHandlers(tools);
    registerHarborHandlers(shared, tools);
    registerBarterHandlers(tools);
    registerAidHandlers(tools);
    registerLoanHandlers(shared, tools, roomStatuses, roomCheckpoints);
    registerVentureHandlers(shared, tools, roomStatuses);
    registerChatHandlers(shared, tools, roomMutedUsers, emitRoomMembers);
    // Registers nothing unless FLEET_ENABLED is set.
    registerFleetHandlers(shared, tools, getCheckpoint);

    safeOn<void>("auth", async () => {
      authInFlight = authenticate(socket);
      await authInFlight;
    });

    safeOn<{ roomId?: string }>("room:join", async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const roomId = payload?.roomId;
      if (!roomId) return;

      await confirmQuickStartSeat(s.userId, roomId);
      const member = await db.roomMember.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
      });
      if (!member) {
        socket.emit("room:left", { roomId });
        socket.emit("room:error", {
          roomId,
          error: "Not a member of that harbor",
        });
        return;
      }

      if (s.roomId && s.roomId !== roomId) {
        const previousRoomId = s.roomId;
        socket.leave(`room:${previousRoomId}`);
        s.roomId = null;
        if (!hasSocketInRoom(previousRoomId, s.userId)) {
          const left = await leaveRoomForUser(s.userId, previousRoomId).catch(
            () => null,
          );
          await syncPostDeparture(
            previousRoomId,
            s.userId,
            left?.roomDeleted
              ? null
              : `${s.user.displayName} set sail for another port`,
            left?.roomDeleted,
          );
        } else {
          await emitRoomMembers(previousRoomId);
        }
      }

      // A second tab, or a captain back within the grace period, never left.
      const neverLeft =
        cancelDeparture(roomId, s.userId) || hasSocketInRoom(roomId, s.userId);
      if (s.roomId !== roomId) s.awaitingStatus = true;
      s.roomId = roomId;
      socket.join(`room:${roomId}`);
      if (!neverLeft) {
        io.to(`room:${roomId}`).emit("room:system", {
          roomId,
          content: `${s.user.displayName} entered the harbor`,
        });
      }
      await emitRoomMembers(roomId);

      sendStatusBatchTo(roomId, socket.id);
      const cp = await getCheckpoint(roomId);
      io.to(socket.id).emit(
        "phase:ready_update",
        await readyStatePayload(roomId, cp),
      );
      // A reconnect may have missed the original completion broadcast.
      // Replay the committed result to this member without running payouts.
      if (cp.phase === "concluded") {
        const room = await db.room.findUnique({
          where: {
            id: roomId,
            currentPhase: "concluded",
            members: { some: { userId: s.userId } },
          },
          select: { finalStandings: true },
        });
        if (room?.finalStandings && roomCheckpoints.get(roomId) === cp) {
          const standings: VoyageStanding[] = JSON.parse(room.finalStandings);
          socket.emit("room:voyage_complete", {
            roomId,
            voyageEpoch: cp.voyageEpoch,
            winnerId: standings.find((s) => s.crowned)?.userId ?? null,
            standings,
            restored: true,
          });
        }
      }
      sendBarterTo(socket.id, roomId, s.userId);
      sendAidTo(socket.id, roomId);
      const epoch = await currentEpoch(roomId);
      if (epoch !== null) {
        socket.emit("loans:update", await roomLoanState(roomId, epoch));
        io.to(socket.id).emit(
          "venture:update",
          await roomVentureState(roomId, epoch),
        );
      }
      broadcastPresence();
    });

    safeOn<{ roomId?: string }>("room:leave", async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const roomId = payload?.roomId ?? s.roomId;
      if (!roomId) return;
      // If REST leave or logout already tore down this socket's seat, do not emit
      // a duplicate leave system notice or redundant departure sync.
      if (s.roomId !== roomId) return;
      // A delayed notification from an earlier seat must never evict a
      // rejoined captain or settle a loan while the borrower is still aboard.
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: {
          members: { where: { userId: s.userId }, select: { id: true } },
        },
      });
      if (s.roomId !== roomId || room?.members.length) return;
      leaveRoomsForUser(s.userId, s.user.displayName, [
        { roomId, result: { roomDeleted: !room } },
      ]);
    });

    safeOn<{
      roomId?: string;
      voyageEpoch?: number;
      saveRevision?: number;
      tradeReceipts?: string[];
      round?: number;
      phase?: number | string;
      phaseLabel?: string;
      gold?: number;
      reputation?: number;
      pendingDocksClaim?: number;
      docksRewardClaimed?: boolean;
      tidewatchSurge?: boolean;
      shipLevel?: number;
      gameOver?: boolean;
      outcome?: string | null;
      origin?: string | null;
    }>("game:status", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      // The host can restart while an old heartbeat is still in flight.
      // Check before updating the crew, ready gate or conclusion cache.
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: {
          id: true,
          started: true,
          voyageEpoch: true,
          solo: true,
          currentPhase: true,
          currentRound: true,
          docksWinnerId: true,
          tidewatchSurge: true,
          members: {
            where: { userId: s.userId },
            select: { pendingPayments: true },
          },
        },
      });
      if (
        !room?.members.length ||
        (payload?.voyageEpoch ?? 0) !== room.voyageEpoch
      )
        return;
      if (latestSocketIdForUser(s.userId, roomId) !== socket.id) return;
      const revision = payload?.saveRevision ?? 0;
      const previous = roomStatuses.get(roomId)?.get(s.userId);
      if (
        !Number.isSafeInteger(revision) ||
        revision < (previous?.saveRevision ?? 0)
      )
        return;

      const broadcast: CaptainStatus = {
        roomId,
        saveRevision: revision,
        user: s.user,
        round: payload?.round ?? 0,
        phase: payload?.phase ?? 0,
        phaseLabel: payload?.phaseLabel ?? "",
        gold: payload?.gold ?? 0,
        reputation: payload?.reputation ?? 0,
        shipLevel: payload?.shipLevel ?? 0,
        gameOver: Boolean(payload?.gameOver),
        outcome: normalizeVoyageOutcome(payload?.outcome),
        origin:
          typeof payload?.origin === "string"
            ? asOriginId(payload.origin)
            : null,
        at: Date.now(),
      };
      s.awaitingStatus = false;
      s.supportsPayments = Array.isArray(payload.tradeReceipts);
      rememberStatus(roomId, broadcast);
      // Joining the socket room can beat loading the captain's save. Only
      // the first status confirms queued settlements can safely land.
      flushPendingDeliveries(s.userId, roomId);
      if (
        Array.isArray(payload.tradeReceipts) &&
        replayPayments(
          socket,
          room.members[0]?.pendingPayments ?? null,
          payload.tradeReceipts,
          room.voyageEpoch,
        )
      )
        shared.noteSettlement(roomId);
      io.to(`room:${roomId}`).emit("game:status", broadcast);

      await syncHarborMilestones(
        shared,
        socket,
        s,
        room,
        payload,
        combinedReputation(roomId),
      );

      // Venture deadlines are inclusive. Check on a new round or reconnect,
      // leaving routine status updates free of write transactions.
      if (
        room.started &&
        !room.solo &&
        room.currentPhase !== "concluded" &&
        broadcast.round > 1 &&
        (!previous || broadcast.round > room.currentRound)
      ) {
        await resolveExpiredVentures(
          shared,
          roomId,
          room.voyageEpoch,
          broadcast.round,
        );
      }

      const cp = await getCheckpoint(roomId);
      if (cp.voyageEpoch !== room.voyageEpoch) return;
      const phaseStr = String(broadcast.phase);
      const newRank = checkpointRank(broadcast.round, phaseStr);
      const curRank = checkpointRank(cp.round, cp.phase);
      if (
        room?.started &&
        cp.phase !== "concluded" &&
        newRank !== null &&
        (curRank === null || newRank > curRank)
      ) {
        cp.round = broadcast.round;
        cp.phase = phaseStr;
        cp.readyUserIds.clear();
        cp.advancing = false;
        cp.closed = false;
        await db.room
          .updateMany({
            where: {
              id: roomId,
              voyageEpoch: room.voyageEpoch,
              currentPhase: { not: "concluded" },
            },
            data: { currentRound: cp.round, currentPhase: cp.phase },
          })
          .catch(() => {});
        if (cp.phase !== "barter") clearBarter(roomId);
        if (cp.phase !== "3") clearAid(roomId);
      }

      await broadcastReadyState(roomId, cp);
      await maybeAdvance(roomId, cp);
      if (
        room?.started &&
        !restartingRooms.has(roomId) &&
        cp.phase !== "concluded" &&
        broadcast.gameOver
      ) {
        await concludeVoyageSafely(roomId);
      }
    });

    safeOn<{ roomId?: string; voyageEpoch?: number }>(
      "room:start",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        if (startingRooms.has(roomId)) return;
        const room = await requireHost(
          roomId,
          s.userId,
          "Only the host can start the voyage.",
        );
        if (!room || (payload?.voyageEpoch ?? 0) !== room.voyageEpoch) return;
        if (room.started) {
          socket.emit("room:error", {
            roomId,
            error: "This voyage has already set sail.",
          });
          return;
        }
        if (startingRooms.has(roomId) || restartingRooms.has(roomId)) return;
        startingRooms.add(roomId);
        try {
          // Serialize with chartering so the opening and the stored roster
          // always describe the same voyage, even on consecutive clicks.
          await shared.withRoomLock(roomId, async () => {
            const openingPhase = room.mode === "horizon" ? "chart" : "5";
            const launch = await db.$transaction(async (tx) => {
              const where = {
                id: roomId,
                hostId: s.userId,
                voyageEpoch: room.voyageEpoch,
                started: false,
              };
              const current = await tx.room.findUnique({
                where,
                select: { _count: { select: { members: true } } },
              });
              if (!current) return null;
              const count = current._count.members;
              if (!room.solo && count < 2)
                return "Need at least 2 captains in the harbor to set sail.";
              const fleet = await fleetLaunch(
                roomId,
                room.voyageEpoch,
                count,
                tx,
              );
              if (fleet.refusal) return fleet.refusal;
              await tx.room.update({
                where,
                data: {
                  started: true,
                  currentRound: 1,
                  currentPhase: openingPhase,
                },
              });
              return fleet;
            });
            if (!launch) return;
            if (typeof launch === "string") {
              socket.emit("room:error", { roomId, error: launch });
              return;
            }
            const { chartered, fleetStartPenalty } = launch;
            const cp = await getCheckpoint(roomId);
            cp.round = 1;
            cp.phase = openingPhase;
            cp.readyUserIds.clear();
            cp.advancing = false;
            cp.closed = false;
            cp.fleetChartered = chartered;
            cp.fleetStartPenalty = fleetStartPenalty;
            io.to(`room:${roomId}`).emit("room:started", {
              roomId,
              voyageEpoch: room.voyageEpoch,
              fleetChartered: chartered,
              fleetStartPenalty,
            });
            await broadcastReadyState(roomId, cp);
          });
        } finally {
          startingRooms.delete(roomId);
        }
      },
    );

    safeOn<{ roomId?: string; voyageEpoch?: number }>(
      "room:restart",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        if (restartingRooms.has(roomId)) return;
        const room = await requireHost(
          roomId,
          s.userId,
          "Only the host can restart the voyage.",
        );
        if (!room || (payload?.voyageEpoch ?? 0) !== room.voyageEpoch) return;
        if (room.dailyKey) {
          socket.emit("room:error", {
            roomId,
            error:
              "A Daily Voyage is one attempt. It can be resumed, but not restarted.",
          });
          return;
        }

        if (restartingRooms.has(roomId) || startingRooms.has(roomId)) return;
        restartingRooms.add(roomId);
        try {
          await resolveExpiredVentures(shared, roomId, room.voyageEpoch);
          const [restarted] = await db.$transaction([
            db.room.update({
              where: {
                id: roomId,
                hostId: s.userId,
                voyageEpoch: room.voyageEpoch,
              },
              data: {
                started: false,
                currentRound: 1,
                currentPhase: "0",
                lastAdvance: null,
                finalStandings: null,
                docksWinnerId: null,
                tidewatchSurge: false,
                voyageEpoch: { increment: 1 },
              },
            }),
            db.gameState.deleteMany({ where: { roomId } }),
            db.roomMember.updateMany({
              where: { roomId },
              data: { pendingPayments: null },
            }),
          ]);

          clearVoyageState(roomId);
          await clearRoomLoans(shared, roomId);
          if (roomMutedUsers.delete(roomId)) await emitRoomMembers(roomId);

          io.to(`room:${roomId}`).emit("room:restarted", {
            roomId,
            voyageEpoch: restarted.voyageEpoch,
            difficulty: restarted.difficulty,
            mode: normalizeVoyageMode(restarted.mode),
            solo: restarted.solo,
          });
          const cp = await getCheckpoint(roomId);
          await broadcastReadyState(roomId, cp);
        } finally {
          restartingRooms.delete(roomId);
        }
      },
    );

    socket.on("disconnect", () => {
      const s = sockets.get(socket.id);
      sockets.delete(socket.id);
      if (s && s.authed && s.userId) {
        const set = userSockets.get(s.userId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) userSockets.delete(s.userId);
        }
        if (s.roomId) {
          const departedRoomId = s.roomId;
          // Closing one of two tabs leaves the captain aboard.
          if (!hasSocketInRoom(departedRoomId, s.userId)) {
            forgetStatus(departedRoomId, s.userId);
            io.to(`room:${departedRoomId}`).emit("room:system", {
              roomId: departedRoomId,
              content: `${s.user.displayName} has gone ashore`,
            });
            scheduleDeparture(departedRoomId, s.userId, s.user.displayName);
          }
          void emitRoomMembers(departedRoomId);
        }
        broadcastPresence();
      }
    });

    socket.on("error", (err) => {
      console.error("[realtime] socket error", socket.id, err);
    });
  });

  function ejectUser(userId: string, notice: string, roomIds: string[]) {
    // A seat counts at the ready gate even before its socket connects.
    const rooms = new Set(roomIds);
    for (const sid of Array.from(userSockets.get(userId) ?? [])) {
      const s = sockets.get(sid);
      const live = io.sockets.sockets.get(sid);
      if (s?.roomId) {
        rooms.add(s.roomId);
        live?.leave(`room:${s.roomId}`);
        s.roomId = null;
      }
      live?.emit("auth:revoked", { reason: notice });
      live?.disconnect(true);
    }
    const suffix = `:${userId}`;
    for (const key of Array.from(departureTimers.keys())) {
      if (!key.endsWith(suffix)) continue;
      const roomId = key.slice(0, -suffix.length);
      rooms.add(roomId);
      cancelDeparture(roomId, userId);
    }
    for (const roomId of rooms) {
      void syncPostDeparture(roomId, userId, notice).catch((err) =>
        console.error(`[ejectUser] ${roomId}`, err),
      );
    }
    broadcastPresence();
  }

  function leaveRoomsForUser(
    userId: string,
    displayName: string,
    outcomes: Array<{ roomId: string; result: LeaveRoomResult }>,
    signedOutToken?: string,
  ) {
    const departures = outcomes.filter(({ result }) => !result.skipped);
    if (departures.length === 0 && !signedOutToken) return;
    const removed = new Set(departures.map((o) => o.roomId));
    for (const sid of Array.from(userSockets.get(userId) ?? [])) {
      const s = sockets.get(sid);
      const live = io.sockets.sockets.get(sid);
      if (s?.roomId && removed.has(s.roomId)) {
        live?.leave(`room:${s.roomId}`);
        if (!signedOutToken) live?.emit("room:left", { roomId: s.roomId });
        s.roomId = null;
      }
      if (
        signedOutToken &&
        live &&
        readSessionCookie(live.handshake.headers.cookie) === signedOutToken
      ) {
        live.emit("auth:revoked", { reason: "" });
        live.disconnect(true);
      }
    }
    for (const { roomId, result } of departures) {
      cancelDeparture(roomId, userId);
      void syncPostDeparture(
        roomId,
        userId,
        result.roomDeleted ? null : `${displayName} left the harbor`,
        result.roomDeleted,
      ).catch((err) => console.error(`[leaveRoomsForUser] ${roomId}`, err));
    }
    broadcastPresence();
  }

  registerRealtimeModeration({
    ejectUser,
    roleChanged: (id, role) => emitToUser(id, "auth:role", { id, role }),
    onlineUserIds: () => Array.from(userSockets.keys()),
    otherSessionRooms(userId, signedOutToken) {
      const rooms = new Set<string>();
      for (const sid of userSockets.get(userId) ?? []) {
        const live = io.sockets.sockets.get(sid);
        const roomId = sockets.get(sid)?.roomId;
        if (
          roomId &&
          live &&
          readSessionCookie(live.handshake.headers.cookie) !== signedOutToken
        )
          rooms.add(roomId);
      }
      return rooms;
    },
    leaveRoomsForUser,
  });

  async function reconcileOnBoot() {
    await pruneStaleLoansOnBoot();
    const members = await db.roomMember.findMany({
      select: {
        roomId: true,
        userId: true,
        user: { select: { displayName: true } },
      },
    });
    for (const m of members) {
      scheduleDeparture(m.roomId, m.userId, m.user.displayName);
    }
  }
  reconcileOnBoot().catch((err) => {
    console.error("[realtime] boot reconciliation failed", err);
  });

  return io;
}
