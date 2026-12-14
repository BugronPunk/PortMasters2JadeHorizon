// =====================================================================
// PortMasters 2: Jade Horizon: realtime coordinator (Socket.IO)
// Attached to the Next.js HTTP server in server.ts. Persistent loan,
// venture, and voyage conclusion logic lives under ./realtime/*.
// =====================================================================
import type { Server as HttpServer } from "http";
import { Server, type Socket } from "socket.io";
import { db } from "../lib/db";
import { getUserFromToken, SESSION_COOKIE_NAME } from "../lib/auth";
import {
  PUBLIC_USER_SELECT,
  publicUser,
  type PublicUser,
} from "../lib/publicUser";
import {
  leaveRoomForUser,
  roomMemberIds,
  type LeaveRoomResult,
} from "../lib/rooms";
import { registerRealtimeModeration } from "../lib/admin/bridge";
import {
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MIN_TARGET,
  CONVOY_VENTURE_PAYOUT_MULTIPLIER,
  TIDEWATCH_SURGE_THRESHOLD,
  WORD_ON_THE_DOCKS_REWARD,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "../lib/game/constants";
import { asOriginId } from "../lib/game/houseRally";
import { normalizeVoyageMode, roundsFor } from "../lib/game/difficulty";
import { normalizeVoyageOutcome } from "../lib/game/types";
import {
  computeAcceptedContribution,
  computeVentureDeadlineBounds,
  parseVentureContributions,
  ventureTotal,
} from "../lib/game/convoy";
import { computeHarborPulse } from "../lib/game/harborPulse";
import { checkpointRank } from "../lib/game/checkpoint";
import { unlockedResources } from "../lib/game/pools";
import type {
  AidRequest,
  BarterOffer,
  CaptainStatus,
} from "../lib/realtimeTypes";
import {
  createRealtimeShared,
  removeFromListMap,
  visibleBarterOffers,
  type Checkpoint,
  type SocketState,
  type StatusCache,
} from "./realtime/context";
import {
  broadcastLoans,
  clearRoomLoans,
  createLoan,
  currentEpoch,
  listRoomLoans,
  pruneStaleLoansOnBoot,
  resolveBackingFor,
  toLoanSummary,
} from "./realtime/loans";
import {
  broadcastVentures,
  destroyOtherOpenVentures,
  hasRoomClaimedVenture,
  resolveExpiredVentures,
  roomVentureState,
  settleVenture,
} from "./realtime/ventures";
import { maybeConcludeVoyage } from "./realtime/conclusion";
import {
  fleetAdvance,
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
    emitOrQueueToUser,
    flushPendingDeliveries,
    roomMembers,
    latestSocketIdForUser,
    withRoomLock,
    clearPendingForRoom,
  } = shared;

  const roomMutedUsers = new Map<string, Set<string>>();
  const roomStatuses: StatusCache = new Map();
  const departureTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const roomCheckpoints = new Map<string, Checkpoint>();
  const startingRooms = new Set<string>();
  const restartingRooms = new Set<string>();
  const concludedRooms = new Set<string>();
  const roomBarterOffers = new Map<string, BarterOffer[]>();
  const roomAidRequests = new Map<string, AidRequest[]>();
  const roomPulseTallies = new Map<
    string,
    Map<number, Record<string, number>>
  >();
  const roomRoundPulses = new Map<
    string,
    { round: number; pulse: Record<string, number> }
  >();
  const roomDocksWinners = new Map<string, { userId: string; name: string }>();
  const roomSurges = new Set<string>();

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
    const members = roomMembers(roomId).map(({ socketId: _sid, ...u }) => u);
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

  function clearRoomRuntimeState(roomId: string) {
    roomCheckpoints.delete(roomId);
    roomStatuses.delete(roomId);
    roomBarterOffers.delete(roomId);
    roomAidRequests.delete(roomId);
    roomPulseTallies.delete(roomId);
    roomRoundPulses.delete(roomId);
    roomDocksWinners.delete(roomId);
    roomSurges.delete(roomId);
    concludedRooms.delete(roomId);
    roomMutedUsers.delete(roomId);
    clearPendingForRoom(roomId);
    const suffix = roomId + ":";
    for (const [key, timer] of departureTimers) {
      if (key.startsWith(suffix)) {
        clearTimeout(timer);
        departureTimers.delete(key);
      }
    }
  }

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

  function combinedReputation(roomId: string): number {
    const statuses = roomStatuses.get(roomId);
    if (!statuses) return 0;
    let total = 0;
    for (const st of statuses.values()) total += st.reputation ?? 0;
    return total;
  }

  async function pulseGoodsFor(
    roomId: string,
    round: number,
  ): Promise<string[]> {
    try {
      const room = await db.room.findUnique({
        where: { id: roomId },
        select: { difficulty: true, mode: true },
      });
      return unlockedResources(
        { difficulty: room?.difficulty, mode: room?.mode },
        round,
      );
    } catch {
      return unlockedResources(undefined, round);
    }
  }

  function addPulseReport(
    roomId: string,
    round: number,
    tally: Record<string, number>,
  ) {
    let byRound = roomPulseTallies.get(roomId);
    if (!byRound) {
      byRound = new Map();
      roomPulseTallies.set(roomId, byRound);
    }
    const existing = byRound.get(round) ?? {};
    for (const [item, qty] of Object.entries(tally)) {
      if (typeof qty !== "number" || !Number.isFinite(qty) || qty <= 0) {
        continue;
      }
      existing[item] = (existing[item] ?? 0) + qty;
    }
    byRound.set(round, existing);
  }

  function cancelDeparture(roomId: string, userId: string): boolean {
    const key = `${roomId}:${userId}`;
    const t = departureTimers.get(key);
    if (!t) return false;
    clearTimeout(t);
    departureTimers.delete(key);
    return true;
  }

  async function getCheckpoint(roomId: string): Promise<Checkpoint> {
    let cp = roomCheckpoints.get(roomId);
    if (cp) return cp;
    const room = await db.room.findUnique({
      where: { id: roomId },
      select: { currentRound: true, currentPhase: true },
    });
    cp = {
      round: room?.currentRound ?? 1,
      phase: room?.currentPhase ?? "0",
      readyUserIds: new Set(),
      advancing: false,
    };
    roomCheckpoints.set(roomId, cp);
    return cp;
  }

  async function activeRosterSet(roomId: string): Promise<Set<string>> {
    const statuses = roomStatuses.get(roomId);
    const memberIds = await roomMemberIds(roomId);
    const out = new Set<string>();
    for (const id of memberIds) {
      const ph = statuses?.get(id)?.phase;
      if (ph !== "bankruptcy" && ph !== "endgame") out.add(id);
    }
    return out;
  }

  async function readyStatePayload(roomId: string, cp: Checkpoint) {
    const roster = Array.from(await activeRosterSet(roomId));
    const cachedPulse = roomRoundPulses.get(roomId);
    const includePulse =
      (cp.phase === "5" || cp.phase === "1") && cachedPulse?.round === cp.round;
    return {
      roomId,
      round: cp.round,
      phase: cp.phase,
      readyUserIds: Array.from(cp.readyUserIds).filter((id) =>
        roster.includes(id),
      ),
      requiredUserIds: roster,
      ...(includePulse ? { harborPulse: cachedPulse.pulse } : {}),
    };
  }

  async function broadcastReadyState(roomId: string, cp: Checkpoint) {
    io.to(`room:${roomId}`).emit(
      "phase:ready_update",
      await readyStatePayload(roomId, cp),
    );
  }

  async function maybeAdvance(roomId: string, cp: Checkpoint) {
    if (cp.advancing || cp.phase === "concluded") return;
    // Claim the lock synchronously before awaiting DB membership so concurrent
    // ready/status events cannot emit duplicate advances.
    cp.advancing = true;
    try {
      const roster = await activeRosterSet(roomId);
      if (roomCheckpoints.get(roomId) !== cp) {
        cp.advancing = false;
        return;
      }
      if (roster.size === 0) {
        cp.advancing = false;
        return;
      }
      for (const id of roster) {
        if (!cp.readyUserIds.has(id)) {
          cp.advancing = false;
          return;
        }
      }
      let harborPulse: Record<string, number> | undefined;
      if (cp.phase === "5") {
        const byRound = roomPulseTallies.get(roomId);
        const tally = byRound?.get(cp.round - 1);
        harborPulse = tally
          ? computeHarborPulse(tally, await pulseGoodsFor(roomId, cp.round - 1))
          : {};
        byRound?.delete(cp.round - 1);
        if (roomCheckpoints.get(roomId) !== cp) return;
        roomRoundPulses.set(roomId, { round: cp.round, pulse: harborPulse });
      }
      // [FLEET 04, 05] What a fleet decided as the room leaves this phase:
      // the shared Assessment settled on a leg's last round, or the round's
      // Formation on the advance out of the Sea Chart, sent with this advance
      // the way the Harbor Pulse is. Nothing, and no field, unless
      // FLEET_ENABLED is set and the harbor sails as a fleet.
      const fleet = await fleetAdvance(shared, roomId, cp.round, cp.phase);
      if (fleet && roomCheckpoints.get(roomId) !== cp) return;
      io.to(`room:${roomId}`).emit("phase:advance", {
        roomId,
        round: cp.round,
        phase: cp.phase,
        ...(harborPulse ? { harborPulse } : {}),
        ...(fleet ?? {}),
      });
    } catch (err) {
      cp.advancing = false;
      console.error(`[phase:advance] ${roomId}`, err);
    }
  }

  async function concludeVoyageSafely(roomId: string) {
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

    const requireRoomSocket = async (payload?: {
      roomId?: string;
    }): Promise<{ s: SocketState; roomId: string } | null> => {
      const s = await ensureAuthed();
      if (!s) return null;
      const roomId = payload?.roomId ?? s.roomId;
      if (!roomId || roomId !== s.roomId) return null;
      return { s, roomId };
    };

    const requireHost = async (
      roomId: string,
      userId: string,
      errMsg: string | null,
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

    // [FLEET 02] Fleet Voyage's own events (src/server/realtime/fleet.ts).
    // Registers nothing unless FLEET_ENABLED is set.
    registerFleetHandlers(socket, shared, requireRoomSocket, getCheckpoint);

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
          error: "Not a member of that room",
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

      const wasReconnecting = cancelDeparture(roomId, s.userId);
      s.roomId = roomId;
      socket.join(`room:${roomId}`);
      if (!wasReconnecting) {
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
      io.to(socket.id).emit("barter:update", {
        roomId,
        offers: visibleBarterOffers(barterList(roomId), s.userId),
      });
      io.to(socket.id).emit("aid:update", {
        roomId,
        requests: aidList(roomId),
      });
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

    safeOn<{ roomId?: string; round?: number; phase?: string | number }>(
      "phase:ready",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        const cp = await getCheckpoint(roomId);
        if (cp.phase === "0" || cp.phase === "concluded") return;
        if (
          payload?.round !== cp.round ||
          String(payload?.phase) !== cp.phase
        ) {
          io.to(socket.id).emit(
            "phase:ready_update",
            await readyStatePayload(roomId, cp),
          );
          return;
        }
        cp.readyUserIds.add(s.userId);
        await broadcastReadyState(roomId, cp);
        await maybeAdvance(roomId, cp);
      },
    );

    safeOn<{ roomId?: string }>("phase:unready", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const cp = await getCheckpoint(roomId);
      cp.readyUserIds.delete(s.userId);
      await broadcastReadyState(roomId, cp);
    });

    safeOn<{ roomId?: string; round?: number; tally?: Record<string, number> }>(
      "harbor:pulse:report",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        if (typeof payload?.round !== "number" || !payload.tally) return;
        addPulseReport(ctx.roomId, payload.round, payload.tally);
      },
    );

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
          const contributions = parseVentureContributions(
            venture.contributions,
          );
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

    safeOn<{ roomId?: string }>("barter:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      socket.emit("barter:update", {
        roomId: ctx.roomId,
        offers: visibleBarterOffers(barterList(ctx.roomId), ctx.s.userId),
      });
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
          accepterName: s.user.displayName,
        };
        emitToUser(s.userId, "barter:fulfilled", fulfilled);
        emitToUser(offer.fromUserId, "barter:fulfilled", fulfilled);
      },
    );

    safeOn<{ roomId?: string }>("aid:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      socket.emit("aid:update", {
        roomId: ctx.roomId,
        requests: aidList(ctx.roomId),
      });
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

    safeOn<{
      roomId?: string;
      lenderId?: string;
      amount?: number;
      debtId?: string;
    }>("aid:repay", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const lenderId = payload?.lenderId;
      const amount = payload?.amount;
      const debtId = payload?.debtId;
      if (
        !lenderId ||
        !debtId ||
        !Number.isInteger(amount) ||
        (amount as number) < 0
      ) {
        return;
      }

      await withRoomLock(roomId, async () => {
        const epoch = await currentEpoch(roomId);
        if (epoch === null) return;
        const row = await db.loan.findUnique({ where: { id: debtId } });
        if (
          !row ||
          row.roomId !== roomId ||
          row.voyageEpoch !== epoch ||
          row.borrowerId !== s.userId
        ) {
          return;
        }
        await db.loan.delete({ where: { id: debtId } });
        const loan = toLoanSummary(row);

        if ((amount as number) > 0) {
          emitOrQueueToUser(
            loan.redirectToUserId ?? loan.lenderId,
            roomId,
            "aid:repaid",
            {
              roomId,
              debtId,
              amount,
              fromUserId: s.userId,
              fromName: s.user.displayName,
            },
          );
        }
        if (loan.redirectToUserId) {
          emitOrQueueToUser(loan.lenderId, roomId, "aid:redirected", {
            roomId,
            debtId,
            redirectedToName: loan.redirectToName ?? "another captain",
          });
        }
        resolveBackingFor(shared, roomId, loan, amount as number);
        await broadcastLoans(shared, roomId, epoch);
      });
    });

    safeOn<{ roomId?: string; debtId?: string; targetUserId?: string }>(
      "loan:redirect",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.debtId) return;
        const { s, roomId } = ctx;
        const debtId = payload.debtId;
        const targetUserId = payload.targetUserId ?? "";

        await withRoomLock(roomId, async () => {
          const epoch = await currentEpoch(roomId);
          if (epoch === null) return;
          const row = await db.loan.findUnique({ where: { id: debtId } });
          if (
            !row ||
            row.roomId !== roomId ||
            row.voyageEpoch !== epoch ||
            row.lenderId !== s.userId
          ) {
            return;
          }
          if (!targetUserId) {
            await db.loan.update({
              where: { id: debtId },
              data: { redirectToUserId: null, redirectToName: null },
            });
            await broadcastLoans(shared, roomId, epoch);
            return;
          }
          if (
            targetUserId === row.lenderId ||
            targetUserId === row.borrowerId
          ) {
            return;
          }
          const target = roomMembers(roomId).find((m) => m.id === targetUserId);
          if (!target) return;
          await db.loan.update({
            where: { id: debtId },
            data: {
              redirectToUserId: target.id,
              redirectToName: target.displayName,
            },
          });
          await broadcastLoans(shared, roomId, epoch);
        });
      },
    );

    safeOn<{ roomId?: string }>("loans:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      socket.emit("loans:update", {
        roomId: ctx.roomId,
        loans: await listRoomLoans(ctx.roomId),
      });
    });

    safeOn<{ roomId?: string; debtId?: string; amount?: number }>(
      "backing:offer",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        const debtId = payload?.debtId;
        const amount = payload?.amount;
        if (!debtId || !Number.isInteger(amount) || (amount as number) < 1) {
          return;
        }

        await withRoomLock(roomId, async () => {
          const epoch = await currentEpoch(roomId);
          const row =
            epoch !== null
              ? await db.loan.findUnique({ where: { id: debtId } })
              : null;
          if (!row || row.roomId !== roomId || row.voyageEpoch !== epoch) {
            socket.emit("backing:fail", {
              roomId,
              debtId,
              reason: "That loan is no longer outstanding.",
            });
            return;
          }
          if (row.borrowerId === s.userId || row.lenderId === s.userId) {
            socket.emit("backing:fail", {
              roomId,
              debtId,
              reason: "You can't back a loan you're already part of.",
            });
            return;
          }
          if (row.backerId) {
            socket.emit("backing:fail", {
              roomId,
              debtId,
              reason: "That loan already has a backer.",
            });
            return;
          }
          const accepted = Math.min(amount as number, row.amount);
          const updated = await db.loan.update({
            where: { id: debtId },
            data: {
              backerId: s.userId,
              backerName: s.user.displayName,
              backedAmount: accepted,
            },
          });
          await broadcastLoans(shared, roomId, epoch);
          emitToUser(s.userId, "backing:accepted", {
            ...toLoanSummary(updated),
            roomId,
          });
        });
      },
    );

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

    safeOn<{ roomId?: string; content?: string }>(
      "chat:room",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx) return;
        const { s, roomId } = ctx;
        const content = (payload?.content ?? "").trim();
        if (!content || content.length > 1000) return;
        if (roomMutedUsers.get(roomId)?.has(s.userId)) {
          socket.emit("chat:muted", { roomId });
          return;
        }
        const member = await db.roomMember.findUnique({
          where: { userId_roomId: { userId: s.userId, roomId } },
          select: { id: true },
        });
        if (!member) return;

        const msg = await db.message.create({
          data: { roomId, senderId: s.userId, recipientId: null, content },
          include: { sender: { select: PUBLIC_USER_SELECT } },
        });
        io.to(`room:${roomId}`).emit("chat:room", {
          roomId,
          message: {
            id: msg.id,
            content: msg.content,
            createdAt: msg.createdAt,
            sender: publicUser(msg.sender),
          },
        });
      },
    );

    safeOn<{ content?: string }>("chat:lobby", async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const content = (payload?.content ?? "").trim();
      if (!content || content.length > 1000) return;
      const msg = await db.message.create({
        data: { roomId: null, senderId: s.userId, recipientId: null, content },
        include: { sender: { select: PUBLIC_USER_SELECT } },
      });
      io.to("lobby").emit("chat:lobby", {
        message: {
          id: msg.id,
          content: msg.content,
          createdAt: msg.createdAt,
          sender: publicUser(msg.sender),
        },
      });
    });

    safeOn<{ recipientId?: string; content?: string }>(
      "chat:dm",
      async (payload) => {
        const s = await ensureAuthed();
        if (!s) return;
        const recipientId = payload?.recipientId;
        const content = (payload?.content ?? "").trim();
        if (
          !recipientId ||
          !content ||
          recipientId === s.userId ||
          content.length > 1000
        ) {
          return;
        }
        const recipient = await db.user.findUnique({
          where: { id: recipientId },
          select: { id: true },
        });
        if (!recipient) return;

        const msg = await db.message.create({
          data: { roomId: null, senderId: s.userId, recipientId, content },
          include: {
            sender: { select: PUBLIC_USER_SELECT },
            recipient: { select: PUBLIC_USER_SELECT },
          },
        });
        const messagePayload = {
          id: msg.id,
          content: msg.content,
          createdAt: msg.createdAt,
          sender: publicUser(msg.sender),
          recipient: publicUser(msg.recipient!),
          mine: false,
        };
        socket.emit("chat:dm", { ...messagePayload, mine: true });
        emitToUser(recipientId, "chat:dm", messagePayload);
      },
    );

    safeOn<{ roomId?: string; targetUserId?: string }>(
      "chat:mute",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.targetUserId) return;
        const room = await requireHost(
          ctx.roomId,
          ctx.s.userId,
          "Only the host can mute a captain.",
        );
        if (!room || payload.targetUserId === room.hostId) return;
        let set = roomMutedUsers.get(ctx.roomId);
        if (!set) {
          set = new Set();
          roomMutedUsers.set(ctx.roomId, set);
        }
        set.add(payload.targetUserId);
        await emitRoomMembers(ctx.roomId);
      },
    );

    safeOn<{ roomId?: string; targetUserId?: string }>(
      "chat:unmute",
      async (payload) => {
        const ctx = await requireRoomSocket(payload);
        if (!ctx || !payload?.targetUserId) return;
        const room = await requireHost(ctx.roomId, ctx.s.userId, null);
        if (!room) return;
        const set = roomMutedUsers.get(ctx.roomId);
        if (!set || !set.delete(payload.targetUserId)) return;
        if (set.size === 0) roomMutedUsers.delete(ctx.roomId);
        await emitRoomMembers(ctx.roomId);
      },
    );

    safeOn<{ roomId?: string }>("phase:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const cp = await getCheckpoint(ctx.roomId);
      socket.emit(
        "phase:ready_update",
        await readyStatePayload(ctx.roomId, cp),
      );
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

        roomCheckpoints.delete(roomId);
        roomStatuses.delete(roomId);
        clearBarter(roomId);
        clearAid(roomId);
        await clearRoomLoans(shared, roomId);
        roomPulseTallies.delete(roomId);
        roomRoundPulses.delete(roomId);
        roomDocksWinners.delete(roomId);
        roomSurges.delete(roomId);
        concludedRooms.delete(roomId);
        clearPendingForRoom(roomId);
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
          forgetStatusIfLastRoomSocket(departedRoomId, s.userId);
          io.to(`room:${departedRoomId}`).emit("room:system", {
            roomId: departedRoomId,
            content: `${s.user.displayName} has gone ashore`,
          });
          void emitRoomMembers(departedRoomId);
          if (!hasSocketInRoom(departedRoomId, s.userId)) {
            scheduleDeparture(departedRoomId, s.userId, s.user.displayName);
          }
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
