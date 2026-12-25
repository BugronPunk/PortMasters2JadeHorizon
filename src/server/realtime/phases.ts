// =====================================================================
// PortMasters 2: Jade Horizon: the harbor's phase checkpoint
// Every captain readies up, and the whole harbor advances together. The
// Harbor Pulse travels with the advance into the Boon Draft.
// =====================================================================
import { db } from "../../lib/db";
import { roomMemberIds } from "../../lib/rooms";
import { computeHarborPulse } from "../../lib/game/harborPulse";
import { unlockedResources } from "../../lib/game/pools";
import type {
  Checkpoint,
  RealtimeShared,
  RoomSocketTools,
  StatusCache,
} from "./context";
import { fleetAdvance } from "./fleet";

export function createPhaseSync(
  shared: RealtimeShared,
  roomStatuses: StatusCache,
) {
  const { io } = shared;
  const roomCheckpoints = new Map<string, Checkpoint>();
  const roomPulseTallies = new Map<
    string,
    Map<number, Record<string, number>>
  >();
  const roomRoundPulses = new Map<
    string,
    { round: number; pulse: Record<string, number> }
  >();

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

  async function getCheckpoint(roomId: string): Promise<Checkpoint> {
    let cp = roomCheckpoints.get(roomId);
    if (cp) return cp;
    const room = await db.room.findUnique({
      where: { id: roomId },
      select: { currentRound: true, currentPhase: true },
    });
    // Another captain may have asked while this call waited. Everyone must
    // share one checkpoint, or a ready mark is written to a copy nobody reads.
    cp = roomCheckpoints.get(roomId);
    if (cp) return cp;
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

  function forgetPhases(roomId: string) {
    roomCheckpoints.delete(roomId);
    roomPulseTallies.delete(roomId);
    roomRoundPulses.delete(roomId);
  }

  function registerPhaseHandlers({
    socket,
    safeOn,
    requireRoomSocket,
  }: RoomSocketTools) {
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

    safeOn<{ roomId?: string }>("phase:state:request", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const cp = await getCheckpoint(ctx.roomId);
      socket.emit(
        "phase:ready_update",
        await readyStatePayload(ctx.roomId, cp),
      );
    });
  }

  return {
    roomCheckpoints,
    getCheckpoint,
    readyStatePayload,
    broadcastReadyState,
    maybeAdvance,
    forgetPhases,
    registerPhaseHandlers,
  };
}
