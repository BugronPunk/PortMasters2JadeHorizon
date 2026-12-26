import { db } from "../../lib/db";
import { roomMemberIds } from "../../lib/rooms";
import { computeHarborPulse } from "../../lib/game/harborPulse";
import { RESOURCES } from "../../lib/game/constants";
import { unlockedResources } from "../../lib/game/pools";
import type {
  Checkpoint,
  RealtimeShared,
  RoomSocketTools,
  StatusCache,
} from "./context";
import { clearFleetReports, fleetAdvance, fleetLaunch } from "./fleet";
import { hasPendingBarter } from "./payments";

type Vote = {
  roomId?: string;
  voyageEpoch?: number;
  round?: number;
  phase?: string | number;
  revision?: number;
};

type Advance = {
  round: number;
  phase: string;
  harborPulse?: Record<string, number>;
} & NonNullable<Awaited<ReturnType<typeof fleetAdvance>>>;

export function createPhaseSync(
  shared: RealtimeShared,
  roomStatuses: StatusCache,
) {
  const { io } = shared;
  const roomCheckpoints = new Map<string, Checkpoint>();
  // A ready update can replay the committed transition even when all
  // captains missed the advance and nobody reported the next checkpoint.
  const lastAdvances = new WeakMap<Checkpoint, Advance>();
  const roomPulseTallies = new Map<
    string,
    { round: number; reported: Set<string>; counts: Record<string, number> }
  >();
  const roomRoundPulses = new Map<
    string,
    { round: number; pulse: Record<string, number> }
  >();

  // A restart or dropped report must not turn a busy market neutral.
  // Previous purchases still count when the buyer has since left the room.
  async function pulseForDraft(roomId: string, cp: Checkpoint) {
    const round = cp.round - 1;
    if (round < 1) return {};
    const live = roomPulseTallies.get(roomId);
    const reported = live?.round === round ? [...live.reported] : [];
    const room = await db.room.findUniqueOrThrow({
      where: { id: roomId, voyageEpoch: cp.voyageEpoch },
      select: {
        difficulty: true,
        mode: true,
        gameStates: {
          where: { userId: { notIn: reported } },
          select: { userId: true, data: true },
        },
      },
    });
    if (roomCheckpoints.get(roomId) !== cp || cp.round !== round + 1) return {};
    for (const row of room.gameStates) {
      let save;
      try {
        save = JSON.parse(row.data);
      } catch {
        // An unreadable older save cannot contribute a purchase report.
        continue;
      }
      const report = save?.pulseReport;
      if (
        save?.voyageEpoch === cp.voyageEpoch &&
        report?.round === round &&
        report.tally
      )
        addPulseReport(roomId, row.userId, round, report.tally);
    }
    const pulse = roomPulseTallies.get(roomId);
    return computeHarborPulse(
      pulse?.round === round ? pulse.counts : undefined,
      unlockedResources(room, round),
    );
  }

  function addPulseReport(
    roomId: string,
    userId: string,
    round: number,
    tally: Record<string, number>,
  ) {
    let pulse = roomPulseTallies.get(roomId);
    if (!pulse || pulse.round !== round) {
      pulse = { round, reported: new Set(), counts: {} };
      roomPulseTallies.set(roomId, pulse);
    }
    if (pulse.reported.has(userId)) return;
    pulse.reported.add(userId);
    for (const item of RESOURCES) {
      const qty = tally[item];
      if (!Number.isSafeInteger(qty) || qty <= 0) continue;
      pulse.counts[item] = (pulse.counts[item] ?? 0) + qty;
    }
  }

  async function getCheckpoint(roomId: string): Promise<Checkpoint> {
    let cp = roomCheckpoints.get(roomId);
    if (cp) return cp;
    const room = await db.room.findUnique({
      where: { id: roomId },
      select: {
        currentRound: true,
        currentPhase: true,
        voyageEpoch: true,
        solo: true,
        lastAdvance: true,
      },
    });
    // Another captain may have asked while this call waited. Everyone must
    // share one checkpoint, or a ready mark is written to a copy nobody reads.
    cp = roomCheckpoints.get(roomId);
    if (cp) return cp;
    cp = {
      voyageEpoch: room?.voyageEpoch ?? 0,
      solo: room?.solo ?? false,
      round: room?.currentRound ?? 1,
      phase: room?.currentPhase ?? "0",
      readyUserIds: new Set(),
      advancing: false,
    };
    if (room?.lastAdvance) {
      const advance: Advance = JSON.parse(room.lastAdvance);
      lastAdvances.set(cp, advance);
      cp.closed = cp.round === advance.round && cp.phase === advance.phase;
      if (advance.harborPulse)
        roomRoundPulses.set(roomId, {
          round: advance.round,
          pulse: advance.harborPulse,
        });
    }
    roomCheckpoints.set(roomId, cp);
    return cp;
  }

  async function activeRosterSet(roomId: string): Promise<Set<string>> {
    const statuses = roomStatuses.get(roomId);
    const memberIds = await roomMemberIds(roomId);
    const cp = roomCheckpoints.get(roomId);
    const verdict = cp && lastAdvances.get(cp)?.fleet;
    // Every laid-up captain still seated rejoins at this Shipyard. Do
    // not let a faster peer skip it while their old status says bankrupt.
    const rejoining =
      cp?.phase === "4" &&
      verdict?.round === cp.round &&
      !!verdict.assessment &&
      !verdict.assessment.final &&
      !verdict.outcome;
    const out = new Set<string>();
    for (const id of memberIds) {
      const ph = statuses?.get(id)?.phase;
      if ((ph !== "bankruptcy" || rejoining) && ph !== "endgame") out.add(id);
    }
    return out;
  }

  async function readyStatePayload(roomId: string, cp: Checkpoint) {
    const roster = Array.from(await activeRosterSet(roomId));
    // The first checkpoint after a cold restart has no launch broadcast.
    if (
      cp.round === 1 &&
      cp.phase === "chart" &&
      !cp.solo &&
      cp.fleetChartered === undefined
    ) {
      const launch = await fleetLaunch(roomId, cp.voyageEpoch, roster.length);
      cp.fleetChartered = launch.chartered;
      cp.fleetStartPenalty = launch.fleetStartPenalty;
    }
    const cachedPulse = roomRoundPulses.get(roomId);
    const includePulse =
      (cp.phase === "5" || cp.phase === "1") && cachedPulse?.round === cp.round;
    return {
      roomId,
      voyageEpoch: cp.voyageEpoch,
      lastAdvance: lastAdvances.get(cp),
      ...(cp.fleetChartered
        ? { fleetChartered: true, fleetStartPenalty: cp.fleetStartPenalty }
        : {}),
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
    if (
      cp.advancing ||
      cp.closed ||
      cp.solo ||
      cp.phase === "0" ||
      cp.phase === "concluded"
    )
      return;
    const { round, phase } = cp;
    const current = () =>
      roomCheckpoints.get(roomId) === cp &&
      cp.round === round &&
      cp.phase === phase;
    // Claim the lock synchronously before awaiting DB membership so concurrent
    // ready/status events cannot emit duplicate advances.
    cp.advancing = true;
    try {
      const roster = await activeRosterSet(roomId);
      if (!current()) return;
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
      // No more votes or trades after the last vote has been accepted,
      // including while the Fleet settlement is being committed.
      cp.closed = true;
      // An accepted offer must reach both saves before advancing refunds
      // unmatched escrow. Likewise, wages and Rescues must see outstanding
      // transfers before they decide who can still sail.
      if (phase === "barter" || phase === "3") {
        const seats = await shared.withRoomLock(roomId, () =>
          db.roomMember.findMany({
            where: {
              roomId,
              userId: { in: [...roster] },
              pendingPayments: { not: null },
            },
            select: { userId: true, pendingPayments: true },
          }),
        );
        if (!current()) return;
        if (
          seats.some((seat) => {
            const id = shared.latestSocketIdForUser(seat.userId, roomId);
            if (id && shared.sockets.get(id)?.supportsPayments === false)
              return false;
            return phase === "3" || hasPendingBarter(seat.pendingPayments);
          })
        ) {
          cp.closed = false;
          cp.advancing = false;
          return;
        }
      }
      let harborPulse: Record<string, number> | undefined;
      if (cp.phase === "5") {
        harborPulse = await pulseForDraft(roomId, cp);
        if (!current()) return;
        roomRoundPulses.set(roomId, { round: cp.round, pulse: harborPulse });
      }
      // What a fleet decided as the room leaves this phase:
      // the shared Assessment settled on a leg's last round, or the round's
      // Formation on the advance out of the Sea Chart, sent with this advance
      // the way the Harbor Pulse is. Nothing, and no field, unless
      // FLEET_ENABLED is set and the harbor sails as a fleet.
      const fleet = await fleetAdvance(
        shared,
        roomId,
        round,
        phase,
        cp.voyageEpoch,
      );
      if (!current()) return;
      const advance = {
        round,
        phase,
        ...(harborPulse ? { harborPulse } : {}),
        ...(fleet ?? {}),
      };
      // A Fleet verdict commits with its Treasury and Formation changes.
      // Every other advance is persisted here before its broadcast.
      if (!fleet) {
        await db.room.update({
          where: {
            id: roomId,
            voyageEpoch: cp.voyageEpoch,
            currentRound: round,
            currentPhase: phase,
          },
          data: { lastAdvance: JSON.stringify(advance) },
        });
        if (!current()) return;
      }
      lastAdvances.set(cp, advance);
      io.to(`room:${roomId}`).emit("phase:advance", {
        roomId,
        voyageEpoch: cp.voyageEpoch,
        ...advance,
      });
    } catch (err) {
      if (current()) {
        cp.advancing = false;
        cp.closed = false;
      }
      console.error(`[phase:advance] ${roomId}`, err);
    }
  }

  function forgetPhases(roomId: string) {
    clearFleetReports(roomId);
    roomCheckpoints.delete(roomId);
    roomPulseTallies.delete(roomId);
    roomRoundPulses.delete(roomId);
  }

  function registerPhaseHandlers({
    socket,
    safeOn,
    requireRoomSocket,
  }: RoomSocketTools) {
    async function vote(payload: Vote, ready: boolean) {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const cp = await getCheckpoint(roomId);
      if (
        cp.solo ||
        shared.latestSocketIdForUser(s.userId, roomId) !== socket.id
      )
        return;
      if (
        cp.closed ||
        cp.phase === "0" ||
        cp.phase === "concluded" ||
        (payload?.voyageEpoch ?? 0) !== cp.voyageEpoch ||
        payload?.round !== cp.round ||
        String(payload?.phase) !== cp.phase
      ) {
        io.to(socket.id).emit(
          "phase:ready_update",
          await readyStatePayload(roomId, cp),
        );
        return;
      }
      if (ready) cp.readyUserIds.add(s.userId);
      else {
        cp.readyUserIds.delete(s.userId);
        // An advance may already be on its way to this client. Only a
        // withdrawal accepted at the open gate may erase a saved choice.
        socket.emit("phase:withdrawn", {
          roomId,
          voyageEpoch: cp.voyageEpoch,
          round: cp.round,
          phase: cp.phase,
          revision: payload.revision,
        });
      }
      await broadcastReadyState(roomId, cp);
      if (ready) await maybeAdvance(roomId, cp);
    }
    safeOn<Vote>("phase:ready", (payload) => vote(payload, true));
    safeOn<Vote>("phase:unready", (payload) => vote(payload, false));

    safeOn<{
      roomId?: string;
      round?: number;
      voyageEpoch?: number;
      tally?: Record<string, number>;
    }>("harbor:pulse:report", async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      if (typeof payload?.round !== "number" || !payload.tally) return;
      const cp = await getCheckpoint(ctx.roomId);
      // The fastest captain may already have reported the next phase
      // when a peer receives the market advance for this same round.
      if (
        cp.solo ||
        shared.latestSocketIdForUser(ctx.s.userId, ctx.roomId) !== socket.id ||
        (payload.voyageEpoch ?? 0) !== cp.voyageEpoch ||
        cp.round !== payload.round ||
        !["1", "barter", "worker_mgmt", "2", "3", "4"].includes(cp.phase)
      )
        return;
      addPulseReport(ctx.roomId, ctx.s.userId, cp.round, payload.tally);
    });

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
