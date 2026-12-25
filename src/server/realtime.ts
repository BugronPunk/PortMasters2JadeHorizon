// =====================================================================
// PortMasters 2: Jade Horizon: realtime coordinator (Socket.IO)
// Attached to the Next.js HTTP server in server.ts. This file seats captains:
// signing in, joining, leaving, starting and restarting. Each feature a
// harbor offers keeps its state and events in its own file under ./realtime.
// =====================================================================
import type { Server as HttpServer } from "http";
import { Server, type Socket } from "socket.io";
import { db } from "../lib/db";
import { getUserFromToken, SESSION_COOKIE_NAME } from "../lib/auth";
import { publicUser, type PublicUser } from "../lib/publicUser";
import {
  leaveRoomForUser,
  roomMemberIds,
  type LeaveRoomResult,
} from "../lib/rooms";
import { registerRealtimeModeration } from "../lib/admin/bridge";
import {
  TIDEWATCH_SURGE_THRESHOLD,
  WORD_ON_THE_DOCKS_REWARD,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "../lib/game/constants";
import { asOriginId } from "../lib/game/houseRally";
import { normalizeVoyageMode } from "../lib/game/difficulty";
import { normalizeVoyageOutcome } from "../lib/game/types";
import { checkpointRank } from "../lib/game/checkpoint";
import type { CaptainStatus } from "../lib/realtimeTypes";
import {
  createRealtimeShared,
  type RoomSocketTools,
  type SocketState,
  type StatusCache,
} from "./realtime/context";
import { createAidBoard } from "./realtime/aid";
import { createBarterBoard } from "./realtime/barter";
import { registerChatHandlers } from "./realtime/chat";
import { createPhaseSync } from "./realtime/phases";
import {
  clearRoomLoans,
  currentEpoch,
  listRoomLoans,
  pruneStaleLoansOnBoot,
  registerLoanHandlers,
} from "./realtime/loans";
import {
  registerVentureHandlers,
  resolveExpiredVentures,
  roomVentureState,
} from "./realtime/ventures";
import { maybeConcludeVoyage } from "./realtime/conclusion";
import {
  fleetDeparture,
  fleetStartRefusal,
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
    roomMembers,
    latestSocketIdForUser,
    clearPendingForRoom,
  } = shared;

  const roomMutedUsers = new Map<string, Set<string>>();
  const roomStatuses: StatusCache = new Map();
  const departureTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const startingRooms = new Set<string>();
  const restartingRooms = new Set<string>();
  const concludedRooms = new Set<string>();
  const roomDocksWinners = new Map<string, { userId: string; name: string }>();
  const roomSurges = new Set<string>();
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
  } = createBarterBoard(shared, roomCheckpoints);
  const { sendAidTo, clearAid, removeUserAidRequest, registerAidHandlers } =
    createAidBoard(shared, roomCheckpoints);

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
    io.emit("presence:update", { users: onlineUsers() });
  }

  function hasSocketInRoom(roomId: string, userId: string): boolean {
    for (const sid of userSockets.get(userId) ?? []) {
      if (sockets.get(sid)?.roomId === roomId) return true;
    }
    return false;
  }

  async function emitRoomMembers(roomId: string) {
    const members = roomMembers(roomId);
    try {
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: { hostId: true },
      });
      io.to(`room:${roomId}`).emit("room:members", {
        roomId,
        members,
        hostId: room?.hostId ?? null,
        mutedUserIds: Array.from(roomMutedUsers.get(roomId) ?? []),
      });
    } catch (err) {
      console.error(`[room:members] ${roomId}`, err);
    }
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
    forgetPhases(roomId);
    roomStatuses.delete(roomId);
    clearBarter(roomId);
    clearAid(roomId);
    roomDocksWinners.delete(roomId);
    roomSurges.delete(roomId);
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
    // [FLEET 12] A captain who leaves a fleet voyage is laid up on
    // autopilot, so the fleet keeps its size and its demand. Nothing happens
    // in any other harbor or with Fleet switched off.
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
      if (soloRoom?.solo) return;

      const result = await leaveRoomForUser(userId, roomId).catch(() => null);
      if (!result) return;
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
    registerBarterHandlers(tools);
    registerAidHandlers(tools);
    registerLoanHandlers(shared, tools);
    registerVentureHandlers(shared, tools);
    registerChatHandlers(shared, tools, roomMutedUsers, emitRoomMembers);
    // [FLEET 02] Registers nothing unless FLEET_ENABLED is set.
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

      const member = await db.roomMember.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
      });
      if (!member) {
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
      sendBarterTo(socket.id, roomId, s.userId);
      sendAidTo(socket.id, roomId);
      const epoch = await currentEpoch(roomId);
      if (epoch !== null) {
        io.to(socket.id).emit("loans:update", {
          roomId,
          loans: await listRoomLoans(roomId, epoch),
        });
        io.to(socket.id).emit(
          "venture:update",
          await roomVentureState(roomId, epoch),
        );
      }
      if (roomSurges.has(roomId)) {
        io.to(socket.id).emit("tidewatch:surge", { roomId });
      }
      flushPendingDeliveries(s.userId, roomId);
      broadcastPresence();
    });

    safeOn<{ roomId?: string }>("room:leave", async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const roomId = payload?.roomId ?? s.roomId;
      if (!roomId) return;
      // If REST leave or logout already tore down this socket's seat, do not emit
      // a duplicate leave system notice or redundant departure sync.
      if (s.roomId !== roomId && !hasSocketInRoom(roomId, s.userId)) return;
      cancelDeparture(roomId, s.userId);
      socket.leave(`room:${roomId}`);
      if (s.roomId === roomId) s.roomId = null;
      await syncPostDeparture(
        roomId,
        s.userId,
        `${s.user.displayName} left the harbor`,
      );
      broadcastPresence();
    });

    safeOn<{
      roomId?: string;
      round?: number;
      phase?: number | string;
      phaseLabel?: string;
      gold?: number;
      reputation?: number;
      shipLevel?: number;
      gameOver?: boolean;
      outcome?: string | null;
      origin?: string | null;
    }>("game:status", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      if (latestSocketIdForUser(s.userId) !== socket.id) return;

      const broadcast: CaptainStatus = {
        roomId,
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
      rememberStatus(roomId, broadcast);
      io.to(`room:${roomId}`).emit("game:status", broadcast);

      const room = await db.room.findUnique({
        where: { id: roomId },
        select: { started: true, voyageEpoch: true, solo: true },
      });

      if (
        room &&
        !room.solo &&
        !roomSurges.has(roomId) &&
        combinedReputation(roomId) >= TIDEWATCH_SURGE_THRESHOLD
      ) {
        roomSurges.add(roomId);
        io.to(`room:${roomId}`).emit("tidewatch:surge", { roomId });
        io.to(`room:${roomId}`).emit("room:system", {
          roomId,
          content:
            "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins every captain's Port Purchase board, for the rest of this voyage.",
        });
      }

      if (room?.started) {
        await resolveExpiredVentures(
          shared,
          roomId,
          room.voyageEpoch,
          broadcast.round,
          false,
        );
      }

      const cp = await getCheckpoint(roomId);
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
        await db.room
          .update({
            where: { id: roomId },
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

    safeOn<{ roomId?: string }>("docks:claim", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: { solo: true, started: true },
      });
      if (!room || room.solo || !room.started) return;
      if (roomDocksWinners.has(roomId)) return;
      roomDocksWinners.set(roomId, {
        userId: s.userId,
        name: s.user.displayName,
      });
      io.to(`room:${roomId}`).emit("docks:won", {
        roomId,
        winnerId: s.userId,
        winnerName: s.user.displayName,
        reward: WORD_ON_THE_DOCKS_REWARD,
      });
      io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `📣 Word on the Docks: ${s.user.displayName} was first to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders this voyage, and pockets ${WORD_ON_THE_DOCKS_REWARD} Gold for it!`,
      });
    });

    safeOn<{ roomId?: string; targetUserId?: string }>(
      "player:detail:request",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.targetUserId) return;
        const { s, roomId } = ctx;
        const targetSockets = userSockets.get(payload.targetUserId);
        if (!targetSockets || targetSockets.size === 0) {
          socket.emit("player:detail:response", {
            roomId,
            targetUserId: payload.targetUserId,
            data: null,
          });
          return;
        }
        emitToUser(payload.targetUserId, "player:detail:request", {
          roomId,
          targetUserId: payload.targetUserId,
          requesterId: s.userId,
        });
      },
    );

    safeOn<{
      roomId?: string;
      targetUserId?: string;
      requesterId?: string;
      data?: unknown;
    }>("player:detail:response", async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const roomId = payload?.roomId;
      const requesterId = payload?.requesterId;
      if (!roomId || !requesterId || payload?.targetUserId !== s.userId) return;
      emitToUser(requesterId, "player:detail:response", {
        roomId,
        targetUserId: s.userId,
        data: payload?.data ?? null,
      });
    });

    safeOn<{ roomId?: string }>("room:start", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      if (startingRooms.has(roomId)) return;
      const room = await requireHost(
        roomId,
        s.userId,
        "Only the host can start the voyage.",
      );
      if (!room) return;
      if (room.started) {
        socket.emit("room:error", {
          roomId,
          error: "This voyage has already set sail.",
        });
        return;
      }
      const roster = await roomMemberIds(roomId);
      if (!room.solo && roster.length < 2) {
        socket.emit("room:error", {
          roomId,
          error: "Need at least 2 captains in the harbor to set sail.",
        });
        return;
      }
      // [FLEET 12] A chartered fleet holds at most four captains. Null while
      // Fleet is off or the harbor is not chartered.
      const fleetRefusal = await fleetStartRefusal(
        roomId,
        room.voyageEpoch,
        roster.length,
      );
      if (fleetRefusal) {
        socket.emit("room:error", { roomId, error: fleetRefusal });
        return;
      }

      startingRooms.add(roomId);
      try {
        const openingPhase = room.mode === "horizon" ? "chart" : "5";
        await db.room.update({
          where: { id: roomId },
          data: { started: true, currentRound: 1, currentPhase: openingPhase },
        });
        const cp = await getCheckpoint(roomId);
        cp.round = 1;
        cp.phase = openingPhase;
        cp.readyUserIds.clear();
        cp.advancing = false;
        io.to(`room:${roomId}`).emit("room:started", { roomId });
        await broadcastReadyState(roomId, cp);
      } finally {
        startingRooms.delete(roomId);
      }
    });

    safeOn<{ roomId?: string }>("room:restart", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      if (restartingRooms.has(roomId)) return;
      const room = await requireHost(
        roomId,
        s.userId,
        "Only the host can restart the voyage.",
      );
      if (!room) return;
      if (room.dailyKey) {
        socket.emit("room:error", {
          roomId,
          error:
            "A Daily Voyage is one attempt. It can be resumed, but not restarted.",
        });
        return;
      }

      restartingRooms.add(roomId);
      try {
        await resolveExpiredVentures(shared, roomId, room.voyageEpoch, 0, true);
        const restarted = await db.room.update({
          where: { id: roomId },
          data: {
            started: false,
            currentRound: 1,
            currentPhase: "0",
            voyageEpoch: { increment: 1 },
          },
        });
        await db.gameState.deleteMany({ where: { roomId } });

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
    });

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

  function ejectUser(userId: string, notice: string) {
    const rooms = new Set<string>();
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
  ) {
    if (outcomes.length === 0) return;
    const outcomeMap = new Map(outcomes.map((o) => [o.roomId, o.result]));
    for (const sid of Array.from(userSockets.get(userId) ?? [])) {
      const s = sockets.get(sid);
      const live = io.sockets.sockets.get(sid);
      if (s?.roomId && outcomeMap.has(s.roomId)) {
        live?.leave(`room:${s.roomId}`);
        s.roomId = null;
      }
    }
    for (const { roomId, result } of outcomes) {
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
    onlineUserIds: () => Array.from(userSockets.keys()),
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
