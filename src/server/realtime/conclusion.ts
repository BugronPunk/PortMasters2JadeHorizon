import type { Prisma } from "../../../generated/prisma";
import { db } from "../../lib/db";
import {
  BROKERS_FAVOR_UNLOCK_LEVEL,
  WORD_ON_THE_DOCKS_THRESHOLD,
} from "../../lib/game/constants";
import {
  countsAsSolvent,
  crownWinner,
  outcomeOf,
} from "../../lib/game/conclusion";
import {
  normalizeDifficulty,
  normalizeVoyageMode,
  renownMultiplierFor,
  roundsFor,
} from "../../lib/game/difficulty";
import { checkSave, describeFindings } from "../../lib/game/integrity";
import {
  FLEET_TRIUMPH_REPUTATION,
  ensignRenownMultiplier,
  fleetFlagOn,
  fleetMeritsFor,
  fleetRoomRefusal,
  normalizeFleetState,
} from "../../lib/game/fleet";
import {
  levelForRenownXP,
  parseStatsByDifficulty,
  recordVoyageInStats,
  renownPayout,
  renownTitleForLevel,
} from "../../lib/game/legacy";
import { meritById, qualifyingMerits } from "../../lib/game/merits";
import { normalizeSeal, sealRenownMultiplier } from "../../lib/game/seals";
import {
  houseRallyBonusMultiplier,
  houseRallyFor,
} from "../../lib/game/houseRally";
import { clampAgeLenderRenown } from "../../lib/game/ages";
import { rivalMeetingsFor } from "../../lib/game/rivalry";
import { roomMemberIds } from "../../lib/rooms";
import type { VoyageOutcome } from "../../lib/game/types";
import type { PublicUser } from "../../lib/publicUser";
import type { VoyageStanding } from "../../lib/realtimeTypes";
import type { Checkpoint, RealtimeShared, StatusCache } from "./context";
import { sweepDisconnectedLoans } from "./loans";
import { closeVoyageVentures, publishVentureResult } from "./ventures";

type FinishedCaptain = {
  userId: string;
  user: PublicUser;
  reputation: number;
  gold: number;
  saveRevision: number;
  outcome: VoyageOutcome;
};

type SnapshotData = {
  saveRevision: number;
  awaitingRepayment: boolean;
  awaitingDocks: boolean;
  laidUpPurse?: number;
  rounds: number;
  maxRounds: number;
  legsCleared: number;
  origin: string | null;
  // Bonus Renown banked from Age of the
  // Lender backings during the voyage, clamped to its own cap.
  ageLenderRenown: number;
  route: string;
  build: string;
};

function buildVoyageSnapshot(
  rawState: string | undefined,
  roomDifficulty: ReturnType<typeof normalizeDifficulty>,
  roomOrigin: string | null,
): SnapshotData {
  let game: Record<string, unknown> | null = null;
  if (rawState) {
    try {
      const parsed: unknown = JSON.parse(rawState);
      if (parsed && typeof parsed === "object") {
        game = parsed as Record<string, unknown>;
      }
    } catch {
      game = null;
    }
  }
  const assessments = Array.isArray(game?.assessments)
    ? (game.assessments as Array<{ result?: unknown }>)
    : [];
  const route = Array.isArray(game?.route) ? game.route : [];
  const equipped = Array.isArray(game?.equippedModules)
    ? (game.equippedModules as Array<{ id?: unknown }>)
    : [];
  const defaultRounds = roundsFor(roomDifficulty);
  const maxRounds =
    typeof game?.maxRounds === "number" ? game.maxRounds : defaultRounds;
  const rawRound =
    typeof game?.currentRound === "number" ? game.currentRound : maxRounds;

  return {
    saveRevision:
      typeof game?.saveRevision === "number" ? game.saveRevision : 0,
    awaitingRepayment:
      Array.isArray(game?._pendingDebtSettlements) &&
      game._pendingDebtSettlements.length > 0,
    awaitingDocks:
      !game?.docksRewardClaimed &&
      (game?._pendingDocksClaim as { total?: number } | undefined)?.total ===
        WORD_ON_THE_DOCKS_THRESHOLD,
    laidUpPurse:
      (game?.fleetDebits as { refund?: number } | undefined)?.refund &&
      typeof game?.money === "number" &&
      Number.isFinite(game.money)
        ? game.money
        : undefined,
    rounds: Math.max(0, Math.min(rawRound, maxRounds)),
    maxRounds,
    legsCleared: assessments.filter((a) => a?.result === "passed").length,
    origin: typeof game?.origin === "string" ? game.origin : roomOrigin,
    ageLenderRenown: clampAgeLenderRenown(game?.ageLenderRenown),
    route: JSON.stringify(route),
    build: JSON.stringify({
      modules: equipped
        .map((m) => (typeof m?.id === "string" ? m.id : null))
        .filter((id): id is string => id !== null),
      curios: Array.isArray(game?.curios)
        ? (game.curios as unknown[]).filter(
            (c): c is string => typeof c === "string",
          )
        : [],
      shipLevel: typeof game?.shipLevel === "number" ? game.shipLevel : 0,
    }),
  };
}

async function detectForgedCaptains(
  roomId: string,
  finished: FinishedCaptain[],
  difficultyRounds: number,
): Promise<Set<string>> {
  const forgedUsers = new Set<string>();
  for (const f of finished) {
    const verdict = checkSave(
      { money: f.gold, score: f.reputation },
      difficultyRounds,
    );
    if (verdict.severity !== "ok") {
      console.warn(
        `[integrity] ${verdict.severity} finish user=${f.userId} room=${roomId} ${describeFindings(verdict.findings)}`,
      );
    }
    if (verdict.severity === "impossible") forgedUsers.add(f.userId);
  }
  const marked = await db.gameState.findMany({
    where: { roomId, integritySeverity: "impossible" },
    select: { userId: true, integrityNote: true },
  });
  for (const row of marked) {
    if (!forgedUsers.has(row.userId)) {
      console.warn(
        `[integrity] finish disqualified by an earlier save user=${row.userId} room=${roomId} ${row.integrityNote ?? ""}`,
      );
    }
    forgedUsers.add(row.userId);
  }
  return forgedUsers;
}

// Every seated captain's final standing, or null while one is still sailing.
function finishedCaptains(
  memberIds: readonly string[],
  statuses: NonNullable<ReturnType<StatusCache["get"]>>,
): FinishedCaptain[] | null {
  const finished: FinishedCaptain[] = [];
  for (const id of memberIds) {
    const st = statuses.get(id);
    const phase = st ? String(st.phase) : "";
    if (!st || (phase !== "endgame" && phase !== "bankruptcy")) return null;
    finished.push({
      userId: id,
      user: st.user,
      reputation: st.reputation ?? 0,
      gold: st.gold ?? 0,
      saveRevision: st.saveRevision ?? 0,
      outcome: outcomeOf(st),
    });
  }
  return finished;
}

// The fleet's own row, if this harbor sailed as one: the Ensign its
// captains set, and its outcome for the merits and the triumph bonus. A
// malformed row reads as no fleet and never blocks the conclusion.
async function loadFleet(roomId: string, voyageEpoch: number) {
  const row = await db.fleetVoyage.findUnique({
    where: { roomId_voyageEpoch: { roomId, voyageEpoch } },
    select: { state: true },
  });
  if (!row?.state) return null;
  try {
    return normalizeFleetState(JSON.parse(row.state));
  } catch {
    return null;
  }
}

// Writes one captain's voyage down, all of it or none: Renown, crowns and
// streaks, the logbook, the Daily board and any merits it earned. A forged
// finish changes nothing except to close a Daily attempt.
async function recordVoyage(
  tx: Prisma.TransactionClient,
  {
    roomId,
    dayKey,
    captain: f,
    snapshot: snap,
    forged,
    xpGained,
    stats,
    fleetMerits,
  }: {
    roomId: string;
    dayKey: string | null;
    captain: FinishedCaptain;
    snapshot: SnapshotData;
    forged: boolean;
    xpGained: number;
    stats: {
      difficulty: ReturnType<typeof normalizeDifficulty>;
      mode: ReturnType<typeof normalizeVoyageMode>;
      seal: number;
      crowned: boolean;
      completed: boolean;
      fleetEnsign?: number;
      fleetTriumph?: boolean;
    };
    fleetMerits: readonly string[];
  },
) {
  const bankrupt = !countsAsSolvent(f.outcome);
  const prior = await tx.captainLegacy.findUnique({
    where: { userId: f.userId },
  });
  const priorLevel = prior?.renownLevel ?? 1;
  const newXP = (prior?.renownXP ?? 0) + xpGained;
  const newLevel = levelForRenownXP(newXP);
  const leveledUp = newLevel > priorLevel;
  const brokersFavorUnlocked =
    priorLevel < BROKERS_FAVOR_UNLOCK_LEVEL &&
    newLevel >= BROKERS_FAVOR_UNLOCK_LEVEL;
  const newBestScore = forged
    ? (prior?.bestScore ?? 0)
    : Math.max(prior?.bestScore ?? 0, f.reputation);
  const newVoyagesCompleted = (prior?.voyagesCompleted ?? 0) + (forged ? 0 : 1);
  const newConsecutiveSolventVoyages = forged
    ? (prior?.consecutiveSolventVoyages ?? 0)
    : bankrupt
      ? 0
      : (prior?.consecutiveSolventVoyages ?? 0) + 1;
  const priorStats = parseStatsByDifficulty(prior?.statsByDifficulty);
  const newStatsByDifficulty = forged
    ? priorStats
    : recordVoyageInStats(priorStats, stats.difficulty, {
        ...stats,
        reputation: f.reputation,
      });

  await tx.captainLegacy.upsert({
    where: { userId: f.userId },
    create: {
      userId: f.userId,
      renownXP: newXP,
      renownLevel: newLevel,
      voyagesCompleted: newVoyagesCompleted,
      seaMasterCrowns: stats.crowned ? 1 : 0,
      bestScore: newBestScore,
      consecutiveSolventVoyages: newConsecutiveSolventVoyages,
      statsByDifficulty: JSON.stringify(newStatsByDifficulty),
    },
    update: {
      renownXP: newXP,
      renownLevel: newLevel,
      ...(forged ? {} : { voyagesCompleted: { increment: 1 } }),
      ...(stats.crowned ? { seaMasterCrowns: { increment: 1 } } : {}),
      bestScore: newBestScore,
      consecutiveSolventVoyages: newConsecutiveSolventVoyages,
      statsByDifficulty: JSON.stringify(newStatsByDifficulty),
    },
  });

  if (!forged) {
    await tx.voyageRecord.create({
      data: {
        userId: f.userId,
        roomId,
        mode: stats.mode,
        difficulty: stats.difficulty,
        seal: stats.seal,
        origin: snap.origin,
        dayKey,
        rounds: snap.rounds,
        maxRounds: snap.maxRounds,
        legsCleared: snap.legsCleared,
        reputation: f.reputation,
        gold: f.gold,
        outcome: f.outcome,
        route: snap.route,
        build: snap.build,
      },
    });
    const overflow = await tx.voyageRecord.findMany({
      where: { userId: f.userId },
      orderBy: { createdAt: "desc" },
      skip: 50,
      select: { id: true },
    });
    if (overflow.length > 0) {
      await tx.voyageRecord.deleteMany({
        where: { id: { in: overflow.map((r) => r.id) } },
      });
    }
    if (dayKey) {
      await tx.dailyResult.updateMany({
        where: { userId: f.userId, dayKey },
        data: {
          legsCleared: snap.legsCleared,
          reputation: f.reputation,
          gold: f.gold,
          outcome: f.outcome,
          completed: true,
        },
      });
    }
  } else if (dayKey) {
    // Close a forged Daily attempt without recording impossible figures.
    await tx.dailyResult.updateMany({
      where: { userId: f.userId, dayKey },
      data: { outcome: f.outcome, completed: true },
    });
  }

  const existingMerits = await tx.captainMerit.findMany({
    where: { userId: f.userId },
    select: { meritId: true },
  });
  const existingMeritIds = new Set(existingMerits.map((m) => m.meritId));
  const qualifying = qualifyingMerits({
    newVoyagesCompleted,
    crowned: stats.crowned,
    priorSeaMasterCrowns: prior?.seaMasterCrowns ?? 0,
    reputation: f.reputation,
    newRenownLevel: newLevel,
    consecutiveSolventVoyages: newConsecutiveSolventVoyages,
    difficulty: stats.difficulty,
    bankrupt,
  });
  const newMerits = forged
    ? []
    : Array.from(new Set([...qualifying, ...fleetMerits])).filter(
        (id) => !existingMeritIds.has(id),
      );
  for (const meritId of newMerits) {
    await tx.captainMerit.upsert({
      where: { userId_meritId: { userId: f.userId, meritId } },
      create: { userId: f.userId, meritId },
      update: {},
    });
  }

  return { newLevel, leveledUp, brokersFavorUnlocked, newMerits };
}

// Record the head to head for every pair
// of honest captains who finished this voyage together. Forged finishers
// are left out entirely so a doctored save never writes a permanent
// record against another captain, and a failure here never blocks the
// rest of the conclusion.
async function recordRivals(
  roomId: string,
  finished: readonly FinishedCaptain[],
  isForged: (userId: string) => boolean,
): Promise<void> {
  try {
    const meetings = rivalMeetingsFor(
      finished.map((f) => ({
        userId: f.userId,
        reputation: f.reputation,
        forged: isForged(f.userId),
      })),
    );
    if (meetings.length > 0) {
      await db.$transaction(async (tx) => {
        for (const m of meetings) {
          await tx.captainRival.upsert({
            where: {
              userAId_userBId: { userAId: m.userAId, userBId: m.userBId },
            },
            create: {
              userAId: m.userAId,
              userBId: m.userBId,
              meetings: 1,
              aWins: m.aWins,
              bWins: m.bWins,
            },
            update: {
              meetings: { increment: 1 },
              ...(m.aWins > 0 ? { aWins: { increment: m.aWins } } : {}),
              ...(m.bWins > 0 ? { bWins: { increment: m.bWins } } : {}),
            },
          });
        }
      });
    }
  } catch (err) {
    console.warn(`[rival] failed to record meetings for room=${roomId}`, err);
  }
}

export async function maybeConcludeVoyage(
  shared: RealtimeShared,
  roomId: string,
  roomStatuses: StatusCache,
  roomCheckpoints: Map<string, Checkpoint>,
  concludedRooms: Set<string>,
): Promise<void> {
  if (concludedRooms.has(roomId)) return;
  const memberIds = await roomMemberIds(roomId);
  if (memberIds.length === 0) return;
  const statuses = roomStatuses.get(roomId);
  if (!statuses) return;

  const finished = finishedCaptains(memberIds, statuses);
  if (!finished) return;

  // Every captain's last report asks for the conclusion, and they arrive
  // together, so a call that waited on the roster above asks again before it
  // claims the voyage. Nothing awaits between this check and the claim, which
  // is what pays each captain exactly once.
  if (concludedRooms.has(roomId)) return;
  concludedRooms.add(roomId);

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: {
      started: true,
      hostId: true,
      sharedChart: true,
      currentPhase: true,
      difficulty: true,
      voyageEpoch: true,
      solo: true,
      mode: true,
      origin: true,
      seal: true,
      dailyKey: true,
    },
  });
  // Refuse concluding an already concluded voyage twice (including after process
  // restarts on solo/Daily rooms) or a room that has been reset.
  if (!room || !room.started || room.currentPhase === "concluded") {
    if (!room || !room.started) concludedRooms.delete(roomId);
    return;
  }

  const roomDifficulty = normalizeDifficulty(room.difficulty);
  const soloVoyage = Boolean(room.solo);
  const roomMode = normalizeVoyageMode(room.mode);
  const roomSeal = roomMode === "horizon" ? normalizeSeal(room.seal ?? 0) : 0;
  const roomDayKey = room.dailyKey ?? null;
  const renownMultiplier =
    renownMultiplierFor(roomDifficulty) *
    (roomMode === "horizon" ? sealRenownMultiplier(roomSeal) : 1);

  const fleetState =
    fleetFlagOn(process.env.FLEET_ENABLED) && !fleetRoomRefusal(room)
      ? await loadFleet(roomId, room.voyageEpoch)
      : null;

  await sweepDisconnectedLoans(shared, roomId, room.voyageEpoch, roomStatuses);

  const forgedUsers = await detectForgedCaptains(
    roomId,
    finished,
    roundsFor(roomDifficulty),
  );
  const isForged = (userId: string) => forgedUsers.has(userId);

  // Claim this exact voyage and pay the entire roster in one commit. An
  // interrupted payout must leave both the room and every account retryable.
  const result = await shared.withRoomLock(roomId, () =>
    db.$transaction(async (tx) => {
      // Read acknowledgements and saves together. A repayment that closes a
      // loan and a PUT that retires its receipt must land on the same side of
      // the final standings as the Gold and Reputation they represent.
      const roster = await tx.roomMember.findMany({
        where: { roomId },
        select: { userId: true, pendingPayments: true },
      });
      if (
        roster.length !== memberIds.length ||
        roster.some((m) => !memberIds.includes(m.userId))
      )
        return null;
      const pending = new Set(
        roster.filter((m) => m.pendingPayments).map((m) => m.userId),
      );
      const finalStates = await tx.gameState.findMany({
        where: { roomId, userId: { in: finished.map((f) => f.userId) } },
        select: { userId: true, data: true },
      });
      const finalStateByUser = new Map(
        finalStates.map((s) => [s.userId, s.data]),
      );

      const snapshots = new Map<string, SnapshotData>();
      for (const f of finished) {
        snapshots.set(
          f.userId,
          buildVoyageSnapshot(
            finalStateByUser.get(f.userId),
            roomDifficulty,
            room.origin ?? null,
          ),
        );
        // A heartbeat carrying the updated purse can arrive after the save.
        // Wait for that revision even when the timer for slow links has fired.
        const snap = snapshots.get(f.userId)!;
        const sid = shared.latestSocketIdForUser(f.userId, roomId);
        const socket = sid ? shared.sockets.get(sid) : undefined;
        if (socket?.awaitingStatus) return null;
        // The last heartbeat can itself claim the fifth-order prize. Read the
        // winner alongside the saves, since another captain can win meanwhile.
        // A losing claim can never change its captain's balance.
        if (
          !soloVoyage &&
          snap.awaitingDocks &&
          socket?.supportsPayments !== false
        ) {
          const race = await tx.room.findUniqueOrThrow({
            where: { id: roomId },
            select: { docksWinnerId: true },
          });
          if (!race.docksWinnerId || race.docksWinnerId === f.userId)
            return null;
        }
        if (
          socket?.supportsPayments !== false &&
          (pending.has(f.userId) ||
            snap.saveRevision > f.saveRevision ||
            snap.awaitingRepayment)
        )
          return null;
        // The Treasury may refund a terminal commission after this laid-up
        // captain sent the last bankruptcy status.
        const credited = snap.laidUpPurse;
        if (fleetState && f.outcome === "bankrupt" && credited !== undefined)
          f.gold = credited;
      }
      // Once, from the final saved origins of every
      // captain seated in a multiplayer Horizon harbor. A solo or Classic
      // voyage never rallies.
      const houseRally =
        roomMode === "horizon" && !soloVoyage
          ? houseRallyFor(
              finished.map((f) => snapshots.get(f.userId)?.origin ?? null),
            )
          : null;
      const houseRallyOrigin = houseRally?.origin ?? null;

      const winnerId = crownWinner(finished, { solo: soloVoyage, isForged });
      const claimed = await tx.room.updateMany({
        where: {
          id: roomId,
          voyageEpoch: room.voyageEpoch,
          started: true,
          currentPhase: { not: "concluded" },
        },
        data: { currentPhase: "concluded" },
      });
      if (!claimed.count) return null;
      const refunds = await closeVoyageVentures(tx, roomId, room.voyageEpoch);
      for (const refund of refunds) {
        for (const payment of refund.settlements) {
          const captain = finished.find((c) => c.userId === payment.userId);
          if (captain) captain.gold += payment.amount;
        }
      }
      const standings: VoyageStanding[] = [];

      for (const f of finished) {
        const forged = isForged(f.userId);
        const snap = snapshots.get(f.userId)!;
        // A captain in a chartered fleet earns Renown at the
        // Ensign's rate, and a Fleet Triumph adds its Reputation before the
        // multipliers.
        const inFleet =
          fleetState !== null &&
          fleetState.captains.some((c) => c.userId === f.userId);
        const fleetEnsign = inFleet ? (fleetState?.ensign ?? 0) : 0;
        const fleetTriumph = inFleet && fleetState?.outcome === "triumph";
        const ensignMultiplier = ensignRenownMultiplier(fleetEnsign);
        const triumphBonus = fleetTriumph ? FLEET_TRIUMPH_REPUTATION : 0;
        // Captains in the shared origin majority
        // multiply their Renown alongside the difficulty, seal, and fleet
        // multipliers.
        const rallyMultiplier = houseRallyBonusMultiplier(
          snap.origin,
          houseRallyOrigin,
        );
        // Age of the Lender's bonus is direct
        // Renown banked during the voyage, added flat after the multipliers.
        const ageRenownBonus = forged ? 0 : snap.ageLenderRenown;
        const xpGained = forged
          ? 0
          : renownPayout(
              f.reputation + triumphBonus,
              renownMultiplier * ensignMultiplier * rallyMultiplier,
            ) + ageRenownBonus;
        const crowned = f.userId === winnerId;
        const bankrupt = !countsAsSolvent(f.outcome);

        // A fleet wins or loses as one, so a Fleet Triumph counts as a completed
        // voyage for the Ensign ladder even for a captain whose own ship ended the
        // voyage laid up.
        const record = await recordVoyage(tx, {
          roomId,
          dayKey: roomDayKey,
          captain: f,
          snapshot: snap,
          forged,
          xpGained,
          stats: {
            difficulty: roomDifficulty,
            mode: roomMode,
            seal: roomSeal,
            crowned,
            completed: f.outcome === "completed" || fleetTriumph,
            // Keep an active Seal in the record and XP calculation. Only
            // an ordinary Horizon completion opens the next Jade Seal.
            ...(inFleet ? { fleetEnsign, fleetTriumph } : {}),
          },
          fleetMerits: fleetState ? fleetMeritsFor(fleetState, f.userId) : [],
        });

        standings.push({
          userId: f.userId,
          displayName: f.user.displayName,
          avatarHue: f.user.avatarHue,
          reputation: f.reputation,
          gold: f.gold,
          crowned,
          bankrupt,
          renownLevel: record.newLevel,
          xpGained,
          houseRally: !forged && rallyMultiplier > 1,
          fleetTriumphBonus: !forged && triumphBonus ? triumphBonus : undefined,
          fleetEnsignPercent:
            !forged && ensignMultiplier > 1
              ? Math.round((ensignMultiplier - 1) * 100)
              : undefined,
          ageRenownBonus: ageRenownBonus > 0 ? ageRenownBonus : undefined,
          leveledUp: record.leveledUp,
          brokersFavorUnlocked: record.brokersFavorUnlocked,
          newMerits: record.newMerits,
        });
      }
      standings.sort((a, b) => b.reputation - a.reputation);
      await tx.room.update({
        where: { id: roomId },
        data: { finalStandings: JSON.stringify(standings) },
      });
      return { standings, refunds, winnerId };
    }),
  );
  if (!result) {
    // Another terminal heartbeat or a departure can retry once the roster
    // has settled. The database still protects an already paid voyage.
    concludedRooms.delete(roomId);
    return;
  }
  const { standings, refunds, winnerId } = result;
  for (const refund of refunds) publishVentureResult(shared, refund);
  if (refunds.length)
    shared.io.to(`room:${roomId}`).emit("venture:update", {
      roomId,
      voyageEpoch: room.voyageEpoch,
      ventures: [],
      locked: false,
    });

  const cp = roomCheckpoints.get(roomId);
  if (cp?.voyageEpoch === room.voyageEpoch) cp.phase = "concluded";

  // Do not announce levels or merits until all rewards are durable.
  for (const record of standings) {
    if (record.leveledUp) {
      shared.io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `${record.displayName} reached Renown Level ${record.renownLevel}: ${renownTitleForLevel(record.renownLevel)}!`,
      });
    }
    for (const meritId of record.newMerits) {
      const merit = meritById(meritId);
      if (!merit) continue;
      shared.io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `${record.displayName} earned the Captain's Merit: ${merit.name}!`,
      });
    }
  }

  await recordRivals(roomId, finished, isForged);

  shared.io.to(`room:${roomId}`).emit("room:voyage_complete", {
    roomId,
    voyageEpoch: room.voyageEpoch,
    winnerId,
    standings,
  });
}
