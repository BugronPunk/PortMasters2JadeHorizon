// =====================================================================
// PortMasters 2: Jade Horizon: voyage conclusion, standings, & Renown
// =====================================================================
import { db } from "../../lib/db";
import { BROKERS_FAVOR_UNLOCK_LEVEL } from "../../lib/game/constants";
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
// [FLEET 11] A chartered fleet's voyage carries an Ensign and its own
// merits. The row only exists when the harbor sailed as a fleet.
import {
  FLEET_TRIUMPH_REPUTATION,
  ensignRenownMultiplier,
  fleetMeritsFor,
  normalizeFleetState,
} from "../../lib/game/fleet";
import {
  levelForRenownXP,
  parseStatsByDifficulty,
  recordVoyageInStats,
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
import { resolveExpiredVentures } from "./ventures";

type FinishedCaptain = {
  userId: string;
  user: PublicUser;
  reputation: number;
  gold: number;
  phase: string;
  outcome: VoyageOutcome;
};

type SnapshotData = {
  rounds: number;
  maxRounds: number;
  legsCleared: number;
  origin: string | null;
  // [MANIFEST 10: Ages of the Ledger] Bonus Renown banked from Age of the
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

  const finished: FinishedCaptain[] = [];
  for (const id of memberIds) {
    const st = statuses.get(id);
    const phase = st ? String(st.phase) : "";
    if (!st || (phase !== "endgame" && phase !== "bankruptcy")) return;
    finished.push({
      userId: id,
      user: st.user,
      reputation: st.reputation ?? 0,
      gold: st.gold ?? 0,
      phase,
      outcome: outcomeOf(st),
    });
  }

  concludedRooms.add(roomId);

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: {
      started: true,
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

  // [FLEET 11] The fleet's own row, if this harbor sailed as one: the
  // Ensign its captains set, and its outcome for the merits and the
  // triumph bonus. A malformed row reads as no fleet and never blocks the
  // conclusion.
  const fleetRow =
    roomMode === "horizon"
      ? await db.fleetVoyage.findUnique({
          where: {
            roomId_voyageEpoch: { roomId, voyageEpoch: room.voyageEpoch },
          },
          select: { state: true },
        })
      : null;
  let fleetState: ReturnType<typeof normalizeFleetState> = null;
  if (fleetRow?.state) {
    try {
      fleetState = normalizeFleetState(JSON.parse(fleetRow.state));
    } catch {
      fleetState = null;
    }
  }

  await resolveExpiredVentures(shared, roomId, room.voyageEpoch, 0, true);
  await sweepDisconnectedLoans(shared, roomId, room.voyageEpoch);

  const forgedUsers = await detectForgedCaptains(
    roomId,
    finished,
    roundsFor(roomDifficulty),
  );
  const isForged = (userId: string) => forgedUsers.has(userId);

  const finalStates = await db.gameState.findMany({
    where: { roomId, userId: { in: finished.map((f) => f.userId) } },
    select: { userId: true, data: true },
  });
  const finalStateByUser = new Map(finalStates.map((s) => [s.userId, s.data]));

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
  }
  // [MANIFEST 09: House Rally] Once, from the final saved origins of every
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
  const standings: VoyageStanding[] = [];

  for (const f of finished) {
    const forged = isForged(f.userId);
    const snap = snapshots.get(f.userId)!;
    // [FLEET 11] A captain in a chartered fleet earns Renown at the
    // Ensign's rate, and a Fleet Triumph adds its Reputation before the
    // multipliers.
    const inFleet =
      fleetState !== null &&
      fleetState.captains.some((c) => c.userId === f.userId);
    const fleetEnsign = inFleet ? (fleetState?.ensign ?? 0) : 0;
    const fleetTriumph = inFleet && fleetState?.outcome === "triumph";
    // [MANIFEST 09: House Rally] Captains in the shared origin majority
    // multiply their Renown alongside the difficulty, seal, and fleet
    // multipliers.
    const rallyMultiplier = houseRallyBonusMultiplier(
      snap.origin,
      houseRallyOrigin,
    );
    // [MANIFEST 10: Ages of the Ledger] Age of the Lender's bonus is direct
    // Renown banked during the voyage, added flat after the multipliers.
    const ageRenownBonus = forged
      ? 0
      : clampAgeLenderRenown(snap.ageLenderRenown);
    const xpGained = forged
      ? 0
      : Math.round(
          Math.max(
            0,
            f.reputation + (fleetTriumph ? FLEET_TRIUMPH_REPUTATION : 0),
          ) *
            renownMultiplier *
            ensignRenownMultiplier(fleetEnsign) *
            rallyMultiplier,
        ) + ageRenownBonus;
    const crowned = f.userId === winnerId;
    const bankrupt = !countsAsSolvent(f.outcome);

    const record = await db.$transaction(async (tx) => {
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
      const newVoyagesCompleted =
        (prior?.voyagesCompleted ?? 0) + (forged ? 0 : 1);
      const newConsecutiveSolventVoyages = forged
        ? (prior?.consecutiveSolventVoyages ?? 0)
        : bankrupt
          ? 0
          : (prior?.consecutiveSolventVoyages ?? 0) + 1;
      const priorStats = parseStatsByDifficulty(prior?.statsByDifficulty);
      const newStatsByDifficulty = forged
        ? priorStats
        : recordVoyageInStats(priorStats, roomDifficulty, {
            crowned,
            reputation: f.reputation,
            mode: roomMode,
            seal: roomSeal,
            // A fleet wins or loses as one, so a Fleet Triumph counts as a
            // completed voyage for the Ensign ladder even for a captain
            // whose own ship ended the voyage laid up.
            completed: f.outcome === "completed" || fleetTriumph,
            fleetEnsign,
            fleetTriumph,
          });

      await tx.captainLegacy.upsert({
        where: { userId: f.userId },
        create: {
          userId: f.userId,
          renownXP: newXP,
          renownLevel: newLevel,
          voyagesCompleted: newVoyagesCompleted,
          seaMasterCrowns: crowned ? 1 : 0,
          bestScore: newBestScore,
          consecutiveSolventVoyages: newConsecutiveSolventVoyages,
          statsByDifficulty: JSON.stringify(newStatsByDifficulty),
        },
        update: {
          renownXP: newXP,
          renownLevel: newLevel,
          ...(forged ? {} : { voyagesCompleted: { increment: 1 } }),
          ...(crowned ? { seaMasterCrowns: { increment: 1 } } : {}),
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
            mode: roomMode,
            difficulty: roomDifficulty,
            seal: roomSeal,
            origin: snap.origin,
            dayKey: roomDayKey,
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
        if (roomDayKey) {
          await tx.dailyResult.updateMany({
            where: { userId: f.userId, dayKey: roomDayKey },
            data: {
              legsCleared: snap.legsCleared,
              reputation: f.reputation,
              gold: f.gold,
              outcome: f.outcome,
              completed: true,
            },
          });
        }
      } else if (roomDayKey) {
        // Close a forged Daily attempt without recording impossible figures.
        await tx.dailyResult.updateMany({
          where: { userId: f.userId, dayKey: roomDayKey },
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
        crowned,
        priorSeaMasterCrowns: prior?.seaMasterCrowns ?? 0,
        reputation: f.reputation,
        newRenownLevel: newLevel,
        consecutiveSolventVoyages: newConsecutiveSolventVoyages,
        difficulty: roomDifficulty,
        bankrupt,
      });
      // [FLEET 11] The fleet's own merits are read from its state, and
      // join the voyage's merits before anything is written.
      const fleetMerits =
        forged || !fleetState ? [] : fleetMeritsFor(fleetState, f.userId);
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
      renownTitle: renownTitleForLevel(record.newLevel),
      xpGained,
      houseRally: !forged && rallyMultiplier > 1,
      ageRenownBonus: ageRenownBonus > 0 ? ageRenownBonus : undefined,
      leveledUp: record.leveledUp,
      brokersFavorUnlocked: record.brokersFavorUnlocked,
      newMerits: record.newMerits,
    });
    if (record.leveledUp) {
      shared.io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `${f.user.displayName} reached Renown Level ${record.newLevel}: ${renownTitleForLevel(record.newLevel)}!`,
      });
    }
    for (const meritId of record.newMerits) {
      const merit = meritById(meritId);
      if (!merit) continue;
      shared.io.to(`room:${roomId}`).emit("room:system", {
        roomId,
        content: `${f.user.displayName} earned the Captain's Merit: ${merit.name}!`,
      });
    }
  }

  // [MANIFEST 11: Captain's Rival] Record the head to head for every pair
  // of honest captains who finished this voyage together. Forged finishers
  // are left out entirely so a doctored save never writes a permanent
  // record against another captain, and a failure here never blocks the
  // rest of the conclusion.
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

  // Persist concluded phase so a server restart cannot award a second round of
  // Renown or merits for the same completed solo/Daily voyage.
  await db.room
    .update({ where: { id: roomId }, data: { currentPhase: "concluded" } })
    .catch(() => {});
  const cp = roomCheckpoints.get(roomId);
  if (cp) cp.phase = "concluded";

  standings.sort((a, b) => b.reputation - a.reputation);
  shared.io.to(`room:${roomId}`).emit("room:voyage_complete", {
    roomId,
    winnerId,
    standings,
  });
}
