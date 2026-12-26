import type { Prisma } from "../../../generated/prisma";
import { db } from "../../lib/db";
import { coversPayments } from "./payments";
import { normalizeDifficulty } from "../../lib/game/difficulty";
import { parseStatsByDifficulty } from "../../lib/game/legacy";
import type { GameState } from "../../lib/game/types";
import {
  applyFleetDebits,
  bountyRedSails,
  captainsThisLeg,
  charterRefusal,
  chartedStartRefusal,
  claimFleetRole,
  createFleetState,
  deliverCommission,
  deliverLevy,
  depositCap,
  depositToTreasury,
  ensignStartingGoldPenalty,
  fleetEnsignsUnlockedFor,
  fleetChartReroll,
  fleetFallbackShare,
  fleetFlagOn,
  fleetFormationSeed,
  fleetLegRound,
  fleetLegStartRound,
  fleetRoomRefusal,
  fleetShare,
  fleetTributeDue,
  huntRedSails,
  isChartPort,
  isFleetEnsignLevel,
  isFleetRole,
  isFleetTalentId,
  isFleetTidingOptionId,
  layUpCaptain,
  normalizeFleetRoster,
  normalizeFleetState,
  pirateWatersShips,
  placeFleetOrder,
  planFleetFormation,
  planFleetSettlement,
  raiseRedSails,
  rememberFleetEvents,
  reportEscortCover,
  resolveFleetCouncil,
  resolveFleetTiding,
  savedItemCount,
  savedPurse,
  setFleetEnsign,
  startFleetAudience,
  startFleetCommissions,
  startFleetTidings,
  voteForTalent,
  voteForTiding,
  volunteerForTiding,
  type FleetAdvanceFields,
  type FleetEvent,
  type FleetRoster,
  type FleetRoleMap,
  type FleetState,
} from "../../lib/game/fleet";
import type { Checkpoint, RealtimeShared, RoomSocketTools } from "./context";

function fleetEnabled(): boolean {
  return fleetFlagOn(process.env.FLEET_ENABLED);
}

type FleetPayload = {
  roomId?: string;
  amount?: unknown;
  purse?: unknown;
  round?: unknown;
  shortfall?: unknown;
  epoch?: unknown;
  sequence?: unknown;
  revision?: unknown;
  port?: unknown;
  role?: unknown;
  target?: unknown;
  commissionId?: unknown;
  item?: unknown;
  units?: unknown;
  talent?: unknown;
  option?: unknown;
  ensign?: unknown;
};

// What a captain's move came to: a refusal code, nothing at all, or events.
type FleetMove =
  | string
  | null
  | {
      events: FleetEvent[];
      confirm?:
        | { event: "fleet:deposited"; body: { amount: number } }
        | {
            event: "fleet:delivered" | "fleet:levied";
            body: { commissionId?: string; item: string; units: number };
          };
    };

// The refusal a move gets outside its own phase.
const WRONG_PHASE = {
  chart: "not_on_chart",
  "2": "not_trading",
  "3": "invalid_round",
} as const;

function isCount(value: unknown, min = 0): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min;
}

type Report<T> = { epoch: number; round: number; value: T };
type Reports<T> = Map<string, Map<string, Report<T>>>;

const billReports: Reports<number> = new Map();
const courseReports: Reports<string> = new Map();

export function clearFleetReports(roomId: string) {
  billReports.delete(roomId);
  courseReports.delete(roomId);
}

// Reject delayed reports before pruning the previous round. A report from
// a stale captain must not evict every other captain's current course or bill.
function fileReport<T>(
  reports: Reports<T>,
  roomId: string,
  userId: string,
  checkpoint: Checkpoint,
  report: Report<T>,
): void {
  if (
    report.epoch !== checkpoint.voyageEpoch ||
    report.round !== checkpoint.round
  )
    return;
  const current = [...(reports.get(roomId) ?? [])].filter(
    ([, r]) => r.epoch === report.epoch && r.round === report.round,
  );
  reports.set(roomId, new Map([...current, [userId, report]]));
}

function reportsFor<T>(
  reports: Reports<T>,
  roomId: string,
  epoch: number,
  round: number,
): Map<string, T> {
  const out = new Map<string, T>();
  for (const [userId, report] of reports.get(roomId) ?? [])
    if (report.epoch === epoch && report.round === round)
      out.set(userId, report.value);
  return out;
}

function startLegContent(
  state: FleetState,
  seed: string,
  epoch: number,
): FleetEvent[] {
  return [
    ...startFleetCommissions(state, seed, epoch),
    ...startFleetTidings(state, seed, epoch),
    ...startFleetAudience(state, seed, epoch),
  ];
}

// Every named captain's stored save, or null where it cannot be read.
async function loadSaves(
  roomId: string,
  captains: readonly { userId: string }[],
): Promise<Map<string, GameState | null>> {
  const rows = await db.gameState.findMany({
    where: { roomId, userId: { in: captains.map((c) => c.userId) } },
    select: { userId: true, data: true },
  });
  const byUser = new Map(rows.map((r) => [r.userId, r.data]));
  return new Map(
    captains.map((c) => {
      const save = parseJson(byUser.get(c.userId) ?? null);
      return [
        c.userId,
        save && typeof save === "object" ? (save as GameState) : null,
      ];
    }),
  );
}

async function loadSave(roomId: string, userId: string) {
  const row = await db.gameState.findUnique({
    where: { userId_roomId: { userId, roomId } },
    select: { data: true },
  });
  return row?.data;
}

function loadRoom(roomId: string) {
  return db.room.findUnique({
    where: { id: roomId },
    select: {
      hostId: true,
      started: true,
      mode: true,
      solo: true,
      dailyKey: true,
      voyageEpoch: true,
      difficulty: true,
      sharedChart: true,
    },
  });
}

function loadRow(
  roomId: string,
  voyageEpoch: number,
  client: Prisma.TransactionClient = db,
) {
  return client.fleetVoyage.findUnique({
    where: { roomId_voyageEpoch: { roomId, voyageEpoch } },
  });
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function saveRow(
  rowId: string,
  state: FleetState | FleetRoster,
  client: Prisma.TransactionClient = db,
) {
  await client.fleetVoyage.update({
    where: { id: rowId },
    data: { state: JSON.stringify(state) },
  });
}

// A departure can remove a seat while a socket is waiting for the room
// lock. Only a captain's own action needs this check, not departure cleanup.
function seatedInVoyage(voyageEpoch: number, userId: string) {
  return { voyageEpoch, members: { some: { userId } } };
}

async function saveCaptainAction(
  row: { id: string; voyageEpoch: number },
  userId: string,
  state: FleetState | FleetRoster,
) {
  const saved = await db.fleetVoyage.updateMany({
    where: { id: row.id, room: seatedInVoyage(row.voyageEpoch, userId) },
    data: { state: JSON.stringify(state) },
  });
  return saved.count > 0;
}

async function captainShares(
  roomId: string,
  state: FleetState,
): Promise<number[]> {
  const round = fleetLegRound(state.difficulty, state.leg);
  const fallback = fleetFallbackShare(state);
  const captains = captainsThisLeg(state);
  if (round === null) return captains.map(() => fallback);
  const saves = await loadSaves(roomId, captains);
  return captains.map((c) => {
    const save = saves.get(c.userId);
    if (!save) return fallback;
    try {
      return fleetShare(save, round, state.settled) ?? fallback;
    } catch {
      return fallback;
    }
  });
}

async function currentDue(
  roomId: string,
  state: FleetState | null,
): Promise<number | null> {
  if (!state || state.outcome) return null;
  return fleetTributeDue(state, await captainShares(roomId, state));
}

function rolesFromState(state: FleetState): FleetRoleMap {
  const out: FleetRoleMap = {};
  for (const c of state.captains) if (c.role) out[c.userId] = c.role;
  return out;
}

function loadRoster(raw: string | null): FleetRoster | null {
  return normalizeFleetRoster(parseJson(raw));
}

async function ensignsUnlockedFor(
  hostId: string,
  difficulty: string,
): Promise<number> {
  const legacy = await db.captainLegacy.findUnique({
    where: { userId: hostId },
    select: { statsByDifficulty: true },
  });
  return fleetEnsignsUnlockedFor(
    parseStatsByDifficulty(legacy?.statsByDifficulty),
    normalizeDifficulty(difficulty),
  );
}

async function broadcast(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
  state: FleetState | null,
  events: FleetEvent[],
  roster?: FleetRoster,
) {
  const due = await currentDue(roomId, state);
  const payload: Record<string, unknown> = {
    roomId,
    voyageEpoch,
    chartered: true,
    state,
    events,
    due,
    roles: roster?.roles ?? (state ? rolesFromState(state) : {}),
    ensign: roster?.ensign ?? state?.ensign ?? 0,
  };
  if (!state) {
    const room = await db.room.findUnique({
      where: { id: roomId },
      select: { hostId: true, difficulty: true },
    });
    if (room)
      payload.ensignsUnlocked = await ensignsUnlockedFor(
        room.hostId,
        room.difficulty,
      );
  }
  shared.io.to(`room:${roomId}`).emit("fleet:state", payload);
}

// Commit the shared verdict and the replayable phase advance together.
export async function fleetAdvance(
  shared: RealtimeShared,
  roomId: string,
  round: number,
  phase: string,
  voyageEpoch: number,
): Promise<FleetAdvanceFields | undefined> {
  if (!fleetEnabled() || (phase !== "3" && phase !== "chart")) return undefined;
  return shared.withRoomLock(roomId, async () => {
    const room = await loadRoom(roomId);
    if (!room || room.voyageEpoch !== voyageEpoch) return undefined;
    const row = await loadRow(roomId, room.voyageEpoch);
    const state = row ? normalizeFleetState(parseJson(row.state)) : null;
    if (!row || !state) return undefined;
    // Never expose a changed Treasury without the verdict returning
    // captains need to reconcile their own saves, or vice versa.
    const refunds: { userId: string; before: string; save: GameState }[] = [];
    const commit = async (advance: FleetAdvanceFields) => {
      await db.$transaction([
        db.fleetVoyage.update({
          where: { id: row.id },
          data: { state: JSON.stringify(state) },
        }),
        db.room.update({
          where: {
            id: roomId,
            voyageEpoch,
            currentRound: round,
            currentPhase: phase,
          },
          data: { lastAdvance: JSON.stringify({ round, phase, ...advance }) },
        }),
        ...refunds.map(({ userId, before, save }) =>
          db.gameState.update({
            where: { userId_roomId: { userId, roomId }, data: before },
            data: { data: JSON.stringify(save) },
          }),
        ),
      ]);
      for (const { userId, save } of refunds)
        shared.emitToUser(userId, "fleet:refunded", {
          roomId,
          debits: save.fleetDebits,
        });
    };
    if (phase === "3") {
      const prior = state.settled.find((v) => v.round === round);
      if (prior) return { fleet: prior };
    }
    if (phase === "chart" && state.formation && state.formation.round >= round)
      return state.formation.round === round
        ? { fleetFormation: state.formation }
        : undefined;
    if (state.outcome) return undefined;
    if (phase === "chart") {
      const saves = await loadSaves(roomId, state.captains);
      const plan = planFleetFormation(
        state,
        round,
        reportsFor(courseReports, roomId, room.voyageEpoch, round),
        saves,
        fleetFormationSeed(roomId, room.voyageEpoch, round),
      );
      if (!plan) return undefined;
      // Resolve the Council and Tiding before raising the Red Sails.
      const opening = round === fleetLegStartRound(state.difficulty, state.leg);
      const council =
        state.councilLeg === state.leg && opening
          ? resolveFleetCouncil(state, room.hostId)
          : [];
      const tiding = opening ? resolveFleetTiding(state, room.hostId) : [];
      state.formation = plan.formation;
      const redSails = raiseRedSails(
        state,
        round,
        plan.formation,
        pirateWatersShips(plan.formation.ports, saves),
        `${roomId}:shared`,
        room.voyageEpoch,
      );
      const events = [...council, ...tiding, ...plan.events, ...redSails];
      rememberFleetEvents(state, events);
      await commit({ fleetFormation: plan.formation });
      await broadcast(shared, roomId, room.voyageEpoch, state, events);
      return { fleetFormation: plan.formation };
    }
    const beforeLeg = state.leg;
    const saves = await loadSaves(roomId, state.captains);
    const plan = planFleetSettlement(
      state,
      round,
      saves,
      reportsFor(billReports, roomId, room.voyageEpoch, round),
    );
    if (!plan) return undefined;
    // Earlier layups won't enter a final Settlement or rejoin the next
    // leg. Pay their refunds in the transaction that charges the Treasury.
    if (plan.verdict.outcome) {
      for (const [userId, refund] of Object.entries(
        plan.verdict.commissionRefunds ?? {},
      )) {
        const save = saves.get(userId);
        if (
          !save ||
          save.outcome !== "bankrupt" ||
          save.currentRound >= round ||
          !state.captains.some(
            (c) =>
              c.userId === userId &&
              c.status === "laid_up" &&
              c.departedLeg === null,
          )
        )
          continue;
        const before = JSON.stringify(save);
        const old = save.fleetDebits;
        if (
          applyFleetDebits(save, {
            epoch: voyageEpoch,
            sequence: (old?.sequence ?? 0) + 1,
            gold: old?.gold ?? 0,
            goods: old?.goods ?? {},
            refund,
          })
        )
          refunds.push({ userId, before, save });
      }
    }
    const events = [...plan.events];
    if (state.leg !== beforeLeg && !state.outcome) {
      const seed = `${roomId}:shared`;
      events.push(...startLegContent(state, seed, room.voyageEpoch));
    }
    rememberFleetEvents(state, events);
    await commit({ fleet: plan.verdict });
    await broadcast(shared, roomId, room.voyageEpoch, state, events);
    return { fleet: plan.verdict };
  });
}

async function openFleet(
  row: NonNullable<Awaited<ReturnType<typeof loadRow>>>,
  client: Prisma.TransactionClient,
) {
  const room = await client.room.findUniqueOrThrow({
    where: { id: row.roomId, voyageEpoch: row.voyageEpoch },
    select: {
      difficulty: true,
      members: {
        orderBy: { joinedAt: "asc" },
        select: { userId: true, user: { select: { displayName: true } } },
      },
    },
  });
  const roster = loadRoster(row.state);
  const made = createFleetState(
    room.difficulty,
    room.members.map((m) => ({ userId: m.userId, name: m.user.displayName })),
    roster?.roles,
    roster?.ensign,
  );
  if (!made.ok) return made;
  const fleet = made.value;
  rememberFleetEvents(fleet, [
    ...(fleet.ensign > 0
      ? [{ kind: "ensign_chosen" as const, ensign: fleet.ensign }]
      : []),
    ...startLegContent(fleet, `${row.roomId}:shared`, row.voyageEpoch),
  ]);
  await saveRow(row.id, fleet, client);
  return made;
}

// Read-only on reconnect. Only the transaction starting the room may
// turn the charter into a fleet. No client needs to request the state first.
export async function fleetLaunch(
  roomId: string,
  voyageEpoch: number,
  captains = 0,
  start?: Prisma.TransactionClient,
) {
  const row = fleetEnabled() ? await loadRow(roomId, voyageEpoch, start) : null;
  const refusal = chartedStartRefusal(!!row, captains);
  const stored = parseJson(row?.state ?? null) as
    FleetState | FleetRoster | null;
  const fleetStartPenalty = ensignStartingGoldPenalty(stored?.ensign ?? 0);
  if (start && row && !refusal && stored?.version !== 1) {
    const made = await openFleet(row, start);
    if (!made.ok)
      return { chartered: true, refusal: made.reason, fleetStartPenalty };
  }
  return { chartered: !!row, refusal, fleetStartPenalty };
}

// A departure releases a lobby role or lays up a ship already under way.
export async function fleetDeparture(
  shared: RealtimeShared,
  roomId: string,
  userId: string,
): Promise<void> {
  if (!fleetEnabled()) return;
  try {
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return;
      const row = await loadRow(roomId, room.voyageEpoch);
      if (!row) return;
      if (!room.started) {
        const roster = loadRoster(row.state);
        if (!roster?.roles[userId]) return;
        claimFleetRole(roster, userId, null);
        await saveRow(row.id, roster);
        await broadcast(shared, roomId, room.voyageEpoch, null, [], roster);
        return;
      }
      const state = normalizeFleetState(parseJson(row.state));
      if (!state) return;
      const events = layUpCaptain(state, userId);
      if (events.length === 0) return;
      rememberFleetEvents(state, events);
      await saveRow(row.id, state);
      await broadcast(shared, roomId, room.voyageEpoch, state, events);
    });
  } catch (err) {
    console.error("[realtime:fleet:departure]", err);
  }
}

export function registerFleetHandlers(
  shared: RealtimeShared,
  { socket, safeOn, requireRoomSocket }: RoomSocketTools,
  getCheckpoint: (roomId: string) => Promise<Checkpoint>,
): void {
  if (!fleetEnabled()) return;

  const refuse = (roomId: string, code: string) => {
    socket.emit("fleet:error", { roomId, code });
  };

  const on = safeOn<FleetPayload | undefined>;

  on("fleet:charter", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      if ((payload?.epoch ?? 0) !== room.voyageEpoch)
        return refuse(roomId, "invalid_round");
      const refusal = charterRefusal(room, s.userId);
      if (refusal) return refuse(roomId, refusal);
      const row = await db.fleetVoyage.upsert({
        where: {
          roomId_voyageEpoch: { roomId, voyageEpoch: room.voyageEpoch },
        },
        create: { roomId, voyageEpoch: room.voyageEpoch },
        update: {},
      });
      await broadcast(
        shared,
        roomId,
        room.voyageEpoch,
        null,
        [],
        loadRoster(row.state) ?? undefined,
      );
    });
  });

  on("fleet:state", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { roomId } = ctx;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      if (!row) {
        socket.emit("fleet:state", {
          roomId,
          voyageEpoch: room.voyageEpoch,
          chartered: false,
          state: null,
          events: [],
          ensign: 0,
          ensignsUnlocked: 0,
        });
        return;
      }
      const stored = normalizeFleetState(parseJson(row.state));
      const roster = loadRoster(row.state);
      if (stored || !room.started) {
        let events: FleetEvent[] = [];
        if (stored && !stored.outcome) {
          const seed = `${roomId}:shared`;
          events = startLegContent(stored, seed, room.voyageEpoch);
          if (events.length) {
            rememberFleetEvents(stored, events);
            await saveRow(row.id, stored);
          }
        }
        // A disconnected depositor can miss a confirmation. Supply only
        // their own receipt on this private reply, never on a broadcast.
        const save = stored
          ? (parseJson(
              (await loadSave(roomId, ctx.s.userId)) ?? null,
            ) as GameState | null)
          : null;
        socket.emit("fleet:state", {
          roomId,
          voyageEpoch: room.voyageEpoch,
          chartered: true,
          debits: save?.fleetDebits,
          state: stored,
          events,
          due: await currentDue(roomId, stored),
          roles: stored ? rolesFromState(stored) : (roster?.roles ?? {}),
          ensign: stored?.ensign ?? roster?.ensign ?? 0,
          ...(stored
            ? {}
            : {
                ensignsUnlocked: await ensignsUnlockedFor(
                  room.hostId,
                  room.difficulty,
                ),
              }),
        });
        return;
      }
      // Older servers waited for the first state request to form the crew.
      const roomRefusal = fleetRoomRefusal(room);
      if (roomRefusal) return refuse(roomId, roomRefusal);
      const made = await openFleet(row, db);
      if (!made.ok) return refuse(roomId, made.reason);
      await broadcast(
        shared,
        roomId,
        room.voyageEpoch,
        made.value,
        made.value.log,
      );
    });
  });

  // Changes to the roster, before the voyage begins.
  const onRoster = (
    event: string,
    change: (move: {
      payload: FleetPayload | undefined;
      userId: string;
      room: NonNullable<Awaited<ReturnType<typeof loadRoom>>>;
      roster: FleetRoster;
    }) => string | null | Promise<string | null>,
  ) =>
    on(event, async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      await shared.withRoomLock(roomId, async () => {
        const room = await loadRoom(roomId);
        if (!room) return refuse(roomId, "unknown_room");
        if ((payload?.epoch ?? 0) !== room.voyageEpoch)
          return refuse(roomId, "invalid_round");
        if (room.started) return refuse(roomId, "already_started");
        const row = await loadRow(roomId, room.voyageEpoch);
        if (!row) return refuse(roomId, "no_fleet");
        const roster = loadRoster(row.state) ?? {
          version: 0,
          roles: {},
          ensign: 0,
        };
        const refusal = await change({
          payload,
          userId: s.userId,
          room,
          roster,
        });
        if (refusal) return refuse(roomId, refusal);
        if (!(await saveCaptainAction(row, s.userId, roster)))
          return refuse(roomId, "unknown_captain");
        await broadcast(shared, roomId, room.voyageEpoch, null, [], roster);
      });
    });

  const onVoyage = (
    event: string,
    phase: keyof typeof WRONG_PHASE | null,
    play: (move: {
      payload: FleetPayload;
      roomId: string;
      userId: string;
      state: FleetState;
      round: number;
      rawSave?: string;
    }) => FleetMove | Promise<FleetMove>,
  ) =>
    on(event, async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      await shared.withRoomLock(roomId, async () => {
        const room = await loadRoom(roomId);
        if (!room) return refuse(roomId, "unknown_room");
        const row = await loadRow(roomId, room.voyageEpoch);
        const state = row ? normalizeFleetState(parseJson(row.state)) : null;
        if (!row || !state) return refuse(roomId, "no_fleet");
        const cp = await getCheckpoint(roomId);
        if (
          cp.closed ||
          payload?.epoch !== room.voyageEpoch ||
          payload.round !== cp.round
        )
          return refuse(roomId, "invalid_round");
        if (phase && cp.phase !== phase)
          return refuse(roomId, WRONG_PHASE[phase]);
        const transfer =
          event === "fleet:deposit" ||
          event === "fleet:deliver" ||
          event === "fleet:levy";
        const rawSave = transfer ? await loadSave(roomId, s.userId) : undefined;
        const move = await play({
          payload: payload ?? {},
          roomId,
          userId: s.userId,
          state,
          round: cp.round,
          rawSave,
        });
        if (move === null) return;
        if (typeof move === "string") return refuse(roomId, move);
        rememberFleetEvents(state, move.events);
        if (move.confirm) {
          const save = parseJson(rawSave ?? null) as GameState | null;
          if (
            !save ||
            save.gameOver ||
            save.voyageEpoch !== room.voyageEpoch ||
            save.currentRound !== cp.round ||
            (phase && String(save.phase) !== phase) ||
            (payload.revision ?? 0) !== (save.saveRevision ?? 0) ||
            payload.sequence !== (save.fleetDebits?.sequence ?? 0)
          )
            return refuse(roomId, "invalid_round");
          const debits = {
            epoch: room.voyageEpoch,
            sequence: (save.fleetDebits?.sequence ?? 0) + 1,
            gold: save.fleetDebits?.gold ?? 0,
            goods: { ...save.fleetDebits?.goods },
          };
          if (move.confirm.event === "fleet:deposited") {
            debits.gold += move.confirm.body.amount;
          } else {
            const { item, units } = move.confirm.body;
            debits.goods[item] = (debits.goods[item] ?? 0) + units;
          }
          if (!applyFleetDebits(save, debits))
            return refuse(roomId, "invalid_round");
          // Autosave and seat removal can both race the socket. Debit the
          // validated save only while the captain still sits in this voyage.
          const committed = await db.$transaction(async (tx) => {
            if (move.confirm?.event === "fleet:deposited") {
              const seat = await tx.roomMember.findUnique({
                where: { userId_roomId: { roomId, userId: s.userId } },
                select: { pendingPayments: true },
              });
              if (!seat || !coversPayments(save, seat.pendingPayments))
                return false;
            }
            const written = await tx.gameState.updateMany({
              where: {
                roomId,
                userId: s.userId,
                data: rawSave,
                room: seatedInVoyage(room.voyageEpoch, s.userId),
              },
              data: { data: JSON.stringify(save) },
            });
            if (!written.count) return false;
            await tx.fleetVoyage.update({
              where: { id: row.id },
              data: { state: JSON.stringify(state) },
            });
            return true;
          });
          if (!committed) return refuse(roomId, "invalid_round");
          shared.emitToUser(s.userId, move.confirm.event, {
            roomId,
            debits,
            ...move.confirm.body,
          });
        } else if (!(await saveCaptainAction(row, s.userId, state))) {
          return refuse(roomId, "unknown_captain");
        }
        await broadcast(shared, roomId, room.voyageEpoch, state, move.events);
      });
    });

  onRoster("fleet:role", ({ payload, userId, roster }) => {
    const role = payload?.role;
    if (role !== null && !isFleetRole(role)) return "invalid_role";
    return claimFleetRole(roster, userId, role);
  });

  onRoster("fleet:ensign", async ({ payload, userId, room, roster }) => {
    const ensign = payload?.ensign;
    if (!isFleetEnsignLevel(ensign)) return "unknown_ensign";
    if (room.hostId !== userId) return "not_host";
    const unlocked = await ensignsUnlockedFor(room.hostId, room.difficulty);
    if (ensign > unlocked) return "ensign_locked";
    setFleetEnsign(roster, ensign);
    return null;
  });

  onVoyage(
    "fleet:order",
    "chart",
    async ({ payload, roomId, userId, state, round }) => {
      const target =
        typeof payload.target === "string" ? payload.target : undefined;
      const scout = state.captains.find(
        (c) => c.userId === userId && c.role === "scout",
      );
      const save = scout && (await loadSaves(roomId, [scout])).get(userId);
      const result = placeFleetOrder(
        state,
        userId,
        round,
        target,
        state.treasury > 0,
        !save?.chart ||
          save.currentRound !== round ||
          save.phase !== "chart" ||
          !!fleetChartReroll(save),
      );
      if (!result.ok) return result.reason;
      return { events: [{ kind: "order_used", ...result.value }] };
    },
  );

  const councilRound = (state: FleetState) =>
    fleetLegStartRound(state.difficulty, state.leg);

  onVoyage("fleet:vote", "chart", ({ payload, userId, state, round }) => {
    const { talent } = payload;
    if (!isFleetTalentId(talent)) return "unknown_talent";
    if (state.councilLeg !== state.leg || round !== councilRound(state))
      return "no_council";
    const result = voteForTalent(state, userId, talent);
    return result.ok ? { events: [] } : result.reason;
  });

  const tidingOpen = (state: FleetState, round: number) =>
    state.tiding?.leg === state.leg && round === councilRound(state);

  onVoyage("fleet:tiding", "chart", ({ payload, userId, state, round }) => {
    const { option } = payload;
    if (!isFleetTidingOptionId(option)) return "unknown_tiding";
    if (!tidingOpen(state, round)) return "no_tiding";
    const result = voteForTiding(state, userId, option);
    return result.ok ? { events: [] } : result.reason;
  });

  onVoyage("fleet:volunteer", "chart", ({ userId, state, round }) => {
    if (!tidingOpen(state, round)) return "no_tiding";
    const result = volunteerForTiding(state, userId);
    return result.ok ? { events: [] } : result.reason;
  });

  onVoyage("fleet:levy", "2", ({ payload, rawSave, userId, state }) => {
    const { item, units } = payload;
    if (typeof item !== "string" || !isCount(units, 1)) return null;
    const held = savedItemCount(rawSave, item) ?? 0;
    const result = deliverLevy(state, userId, item, units, held);
    if (!result.ok) return result.reason;
    return {
      events: result.value.events,
      confirm: { event: "fleet:levied", body: { item, units } },
    };
  });

  onVoyage("fleet:hunt", "chart", ({ userId, state, round }) => {
    const result = huntRedSails(state, userId, round);
    return result.ok ? { events: [result.value] } : result.reason;
  });

  onVoyage("fleet:bounty", "chart", ({ state, userId }) => {
    const result = bountyRedSails(state, userId);
    return result.ok ? { events: [result.value] } : result.reason;
  });

  onVoyage(
    "fleet:escort",
    "3",
    async ({ payload, roomId, userId, state, round }) => {
      const { port } = payload;
      if (!isCount(payload.round, 1) || !isChartPort(port)) return null;
      if (payload.round !== round) return "invalid_round";
      const result = reportEscortCover(state, userId, round, port);
      if (!result.ok) return result.reason;
      if (!result.value) return null;
      const save = parseJson(
        (await loadSave(roomId, userId)) ?? null,
      ) as GameState | null;
      if (
        !save ||
        save.voyageEpoch !== payload.epoch ||
        save.currentRound !== round ||
        save.phase !== 3 ||
        save.portOfCall !== port ||
        !save.pirateAttackResolved ||
        save.escortHired !== true
      )
        return "escort_not_hired";
      return { events: [result.value] };
    },
  );

  onVoyage("fleet:deliver", "2", ({ payload, rawSave, userId, state }) => {
    const { commissionId, item, units } = payload;
    if (
      typeof commissionId !== "string" ||
      typeof item !== "string" ||
      !isCount(units, 1)
    )
      return null;
    const held = savedItemCount(rawSave, item) ?? 0;
    const result = deliverCommission(
      state,
      userId,
      commissionId,
      item,
      units,
      held,
    );
    if (!result.ok) return result.reason;
    return {
      events: result.value.events,
      confirm: {
        event: "fleet:delivered",
        body: { commissionId, item, units },
      },
    };
  });

  onVoyage("fleet:deposit", null, ({ payload, rawSave, userId, state }) => {
    const amount = typeof payload.amount === "number" ? payload.amount : NaN;
    const saved = savedPurse(rawSave);
    const cap = depositCap(payload.purse, saved);
    const result = depositToTreasury(state, userId, amount, cap);
    if (!result.ok) return result.reason;
    return {
      events: [result.value],
      confirm: { event: "fleet:deposited", body: { amount } },
    };
  });

  on("fleet:bills", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { epoch, round, shortfall } = payload ?? {};
    if (!isCount(epoch) || !isCount(round) || !isCount(shortfall)) return;
    fileReport(
      billReports,
      ctx.roomId,
      ctx.s.userId,
      await getCheckpoint(ctx.roomId),
      {
        epoch,
        round,
        value: shortfall,
      },
    );
  });

  on("fleet:courses", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { epoch, round, port } = payload ?? {};
    if (!isCount(epoch) || !isCount(round, 1) || !isChartPort(port)) return;
    fileReport(
      courseReports,
      ctx.roomId,
      ctx.s.userId,
      await getCheckpoint(ctx.roomId),
      {
        epoch,
        round,
        value: port,
      },
    );
  });
}
