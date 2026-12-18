// =====================================================================
// [FLEET 02] Fleet Voyage on the server (docs/FLEET_PLAN.md, wave 02).
//
// Registers the fleet's own socket events, and only when FLEET_ENABLED is
// set. With it unset, registerFleetHandlers returns before registering
// anything, so the server behaves exactly as it did before Fleet.
//
// The fleet's shared state lives in its own FleetVoyage table, one row per
// harbor and voyage, and changes only under the room's lock. Like a Convoy
// Venture contribution, a deposit is checked and recorded here, then the
// captain's own client takes the Gold from its own save when it hears
// "fleet:deposited". Refusals travel as codes, never English text, so the
// client can show them in either language.
//
// Events:
//   fleet:charter  {roomId}                 host, before the voyage starts
//   fleet:state    {roomId}                 any captain; starts the fleet
//                                           state once the voyage has begun
//   fleet:deposit  {roomId, amount, purse}  a sailing captain
//   fleet:bills    {roomId, round, shortfall}  a captain in Settlement
//                                           reporting their own shortfall
//   fleet:courses  {roomId, round, epoch, port}  a captain on the Sea Chart
//                                           reporting their course
//   fleet:role     {roomId, role}           a captain, before the voyage,
//                                           claiming or releasing a role
//   fleet:ensign   {roomId, ensign}         the host, before the voyage,
//                                           setting the fleet's Ensign
//   fleet:order    {roomId, target?}        a role holder, on the Sea Chart,
//                                           giving this leg's Fleet Order
//   fleet:hunt     {roomId}                 the Warship, on the Sea Chart,
//                                           hunting the Red Sails this round
//   fleet:bounty   {roomId}                 any captain, on the Sea Chart,
//                                           paying a bounty against them
//   fleet:escort   {roomId, round, port}    the Warship, in Settlement,
//                                           reporting the escort it hired
//   fleet:deliver  {roomId, commissionId, item, units}  a sailing captain,
//                                           in Trade Transaction, delivering
//                                           goods to a Grand Commission
//   fleet:vote     {roomId, talent}         a sailing captain, on the Sea
//                                           Chart of the leg's opening round,
//                                           voting at the Fleet Council
//   fleet:tiding   {roomId, option}         a sailing captain, on the Sea
//                                           Chart of the leg's opening round,
//                                           voting on the Fleet Tiding
//   fleet:volunteer {roomId}                a sailing captain, on the Sea
//                                           Chart of the leg's opening round,
//                                           claiming the tiding's volunteer
//   fleet:levy     {roomId, item, units}    a sailing captain, in Trade
//                                           Transaction, delivering goods to
//                                           the Imperial Audience's Levy
// Replies: fleet:state {roomId, chartered, state, events, ensign}, with due
// and roles once chartered and ensignsUnlocked only before the voyage
// starts, to the room or the asking socket, fleet:deposited
// {roomId, amount} to the depositor, fleet:delivered {roomId, commissionId,
// item, units} to the deliverer, fleet:levied {roomId, item, units} to the
// Levy's deliverer, and fleet:error {roomId, code} to the asking socket.
//
// [FLEET 04, 04b, 05] fleetAdvance, called from maybeAdvance in realtime.ts,
// settles Rescues, lay ups and, on a leg's last round, the shared Assessment
// as the room leaves Settlement, and the round's Formation as it leaves the
// Sea Chart. It returns the payload that travels with that phase advance.
// [FLEET 06] Roles are claimed before the voyage and kept in the same
// FleetVoyage.state column as a version 0 roster, until the voyage begins and
// the fleet state (version 1) replaces it. Orders are validated against the
// room's checkpoint, so one can only be given while the room is on the Sea
// Chart, and are recorded in the fleet state for every client to apply.
// =====================================================================
import type { Socket } from "socket.io";
import { db } from "../../lib/db";
import { normalizeDifficulty } from "../../lib/game/difficulty";
import { parseStatsByDifficulty } from "../../lib/game/legacy";
import type { GameState } from "../../lib/game/types";
import {
  bountyRedSails,
  charterRefusal,
  chartedStartRefusal,
  claimFleetRole,
  createFleetState,
  deliverCommission,
  deliverLevy,
  depositCap,
  depositToTreasury,
  fleetEnsignsUnlockedFor,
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
import type { Checkpoint, RealtimeShared, SocketState } from "./context";

export function fleetEnabled(): boolean {
  return fleetFlagOn(process.env.FLEET_ENABLED);
}

type RequireRoomSocket = (payload?: {
  roomId?: string;
}) => Promise<{ s: SocketState; roomId: string } | null>;

type FleetPayload = {
  roomId?: string;
  amount?: unknown;
  purse?: unknown;
  round?: unknown;
  shortfall?: unknown;
  epoch?: unknown;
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

// [FLEET 04b] Each captain's own shortfall for this round's bills, as their
// client last reported it while in Settlement. Kept in memory: a server that
// restarts mid round falls back on each captain's stored save.
const billReports = new Map<
  string,
  Map<string, { round: number; shortfall: number }>
>();

function billReportsFor(roomId: string, round: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const [userId, report] of billReports.get(roomId) ?? [])
    if (report.round === round) out.set(userId, report.shortfall);
  return out;
}

// [FLEET 05] Each captain's course for the round, as their client last
// reported it while on the Sea Chart. Kept in memory like the bill reports:
// a server that restarts mid round falls back on each captain's stored save.
// The voyage epoch rides along, so a restarted voyage never inherits the
// previous one's course for the same round.
const courseReports = new Map<
  string,
  Map<string, { epoch: number; round: number; port: string }>
>();

// Every leg's content (Grand Commissions, Fleet Tidings and the final leg's
// Imperial Audience) is drawn together from the room's shared seed.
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

function coursesFor(
  roomId: string,
  epoch: number,
  round: number,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const [userId, report] of courseReports.get(roomId) ?? [])
    if (report.epoch === epoch && report.round === round)
      out.set(userId, report.port);
  return out;
}

// Every fleet captain's stored save, or null where it cannot be read.
async function loadSaves(
  roomId: string,
  state: FleetState,
): Promise<Map<string, GameState | null>> {
  const rows = await db.gameState.findMany({
    where: { roomId, userId: { in: state.captains.map((c) => c.userId) } },
    select: { userId: true, data: true },
  });
  const byUser = new Map(rows.map((r) => [r.userId, r.data]));
  return new Map(
    state.captains.map((c) => {
      const save = parseJson(byUser.get(c.userId) ?? null);
      return [
        c.userId,
        save && typeof save === "object" ? (save as GameState) : null,
      ];
    }),
  );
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

function loadRow(roomId: string, voyageEpoch: number) {
  return db.fleetVoyage.findUnique({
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

async function saveState(rowId: string, state: FleetState) {
  await db.fleetVoyage.update({
    where: { id: rowId },
    data: { state: JSON.stringify(state) },
  });
}

// [FLEET 04] Every captain's share of this leg's Fleet Tribute, read from
// their own saves: the Tribute their own Assessment card shows, through
// their own demand modifiers. A save that cannot be read counts the plain
// per captain share.
async function captainShares(
  roomId: string,
  state: FleetState,
): Promise<number[]> {
  const round = fleetLegRound(state.difficulty, state.leg);
  const fallback = fleetFallbackShare(state);
  if (round === null) return state.captains.map(() => fallback);
  const saves = await db.gameState.findMany({
    where: { roomId, userId: { in: state.captains.map((c) => c.userId) } },
    select: { userId: true, data: true },
  });
  const byUser = new Map(saves.map((s) => [s.userId, s.data]));
  return state.captains.map((c) => {
    const save = parseJson(byUser.get(c.userId) ?? null);
    if (!save || typeof save !== "object") return fallback;
    try {
      return fleetShare(save as GameState, round) ?? fallback;
    } catch {
      return fallback;
    }
  });
}

// What the fleet owes at this leg's Assessment, for the Fleet dock; null once
// the voyage is over.
async function currentDue(
  roomId: string,
  state: FleetState | null,
): Promise<number | null> {
  if (!state || state.outcome) return null;
  return fleetTributeDue(state, await captainShares(roomId, state));
}

// [FLEET 06] The roster as the fleet state carries it, for the client's role
// picker and role badges.
function rolesFromState(state: FleetState): FleetRoleMap {
  const out: FleetRoleMap = {};
  for (const c of state.captains) if (c.role) out[c.userId] = c.role;
  return out;
}

// The roles claimed before the voyage, from the version 0 roster stored in
// the row. Null once the voyage has begun, when the version 1 fleet state
// holds the roster instead.
function loadRoster(raw: string | null): FleetRoster | null {
  return normalizeFleetRoster(parseJson(raw));
}

async function saveRoster(rowId: string, roster: FleetRoster) {
  await db.fleetVoyage.update({
    where: { id: rowId },
    data: { state: JSON.stringify(roster) },
  });
}

// [FLEET 11] The highest Ensign the host has unlocked on this room's tier,
// read from their legacy record. A host who has never won a Fleet Triumph
// still has Ensign I open.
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
  state: FleetState | null,
  events: FleetEvent[],
  roster?: FleetRoster,
) {
  const due = await currentDue(roomId, state);
  // [FLEET 11] The Ensign travels with every state: from the roster before
  // the voyage, from the fleet state once it has begun. Before the voyage
  // the reply also names the highest Ensign the host may set.
  const payload: Record<string, unknown> = {
    roomId,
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

// [FLEET 04, 04b, 05] What the fleet does as the room leaves a phase,
// decided once before the advance goes out:
//   "chart"  the round's Formation, from the courses the captains reported
//            (see planFleetFormation), saved in the fleet state.
//   "3"      Rescues and lay ups for captains whose purse cannot meet this
//            round's bills, and on a leg's last round the shared Assessment.
// realtime.ts sends what this returns with that phase advance, so every
// captain applies the same decision at the same moment (see
// withFleetVerdict and withFleetFormation). Returns nothing, and changes
// nothing, unless Fleet is switched on, this harbor sails as a fleet, and the
// fleet had something to do; a failure is logged and also returns nothing, so
// it can never stop the room from advancing.
export async function fleetAdvance(
  shared: RealtimeShared,
  roomId: string,
  round: number,
  phase: string,
): Promise<FleetAdvanceFields | undefined> {
  if (!fleetEnabled() || (phase !== "3" && phase !== "chart")) return undefined;
  try {
    return await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return undefined;
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state || state.outcome) return undefined;
      if (phase === "chart") {
        const saves = await loadSaves(roomId, state);
        const plan = planFleetFormation(
          state,
          round,
          coursesFor(roomId, room.voyageEpoch, round),
          saves,
          fleetFormationSeed(roomId, room.voyageEpoch, round),
        );
        if (!plan) return undefined;
        // [FLEET 09] On the opening round of a leg the Fleet Council's ballot
        // is counted as the room sets sail, before the Red Sails move, so a
        // Seamanship Talent bought at this Council can quiet the same rise.
        // [FLEET 10] The leg's Fleet Tiding is counted at the same moment,
        // after the Council, so a tiding that calms the Red Sails lands
        // before the round's rise as well.
        const opening =
          round === fleetLegStartRound(state.difficulty, state.leg);
        const council =
          state.councilLeg === state.leg && opening
            ? resolveFleetCouncil(state, room.hostId)
            : [];
        const tiding = opening ? resolveFleetTiding(state, room.hostId) : [];
        state.formation = plan.formation;
        // [FLEET 07] The Red Sails rise as the fleet leaves the chart: one
        // for the round, one when the fleet is spread wide, and one for
        // every ship standing at Pirate Waters. The broadcast carries the
        // blockade that may follow, which closes a port next round.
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
        await saveState(row.id, state);
        await broadcast(shared, roomId, state, events);
        return { fleetFormation: plan.formation };
      }
      const beforeLeg = state.leg;
      const plan = planFleetSettlement(
        state,
        round,
        await loadSaves(roomId, state),
        billReportsFor(roomId, round),
      );
      if (!plan) return undefined;
      // [FLEET 08] A new leg brings its Grand Commissions with it, drawn from
      // the same room seed every captain shares. [FLEET 10] Its Fleet Tiding
      // is drawn at the same time, and on Monsoon Season's final leg so is
      // the Imperial Audience.
      const events = [...plan.events];
      if (state.leg !== beforeLeg && !state.outcome) {
        const seed = `${roomId}:shared`;
        events.push(...startLegContent(state, seed, room.voyageEpoch));
      }
      rememberFleetEvents(state, events);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, events);
      return { fleet: plan.verdict };
    });
  } catch (err) {
    console.error("[realtime:fleet:advance]", err);
    return undefined;
  }
}

// [FLEET 12] Why the host may not start a chartered harbor yet, as the
// room's own error text, or null. Called from room:start after its own
// checks; returns null without touching anything unless Fleet is switched on
// and this harbor has been chartered as a fleet.
export async function fleetStartRefusal(
  roomId: string,
  voyageEpoch: number,
  captains: number,
): Promise<string | null> {
  if (!fleetEnabled()) return null;
  const row = await loadRow(roomId, voyageEpoch);
  return chartedStartRefusal(row !== null, captains);
}

// [FLEET 12] A captain who leaves the harbor during a fleet voyage stays on
// the roster as a laid up ship, on autopilot to the next leg. Called from the
// room's own departure sync, after the membership row is gone and before the
// ready gate is read again, so a fleet never waits on a seat that left.
// Returns without touching anything unless Fleet is switched on and this
// harbor's voyage has a fleet state.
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
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return;
      const events = layUpCaptain(state, userId);
      if (events.length === 0) return;
      rememberFleetEvents(state, events);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, events);
    });
  } catch (err) {
    console.error("[realtime:fleet:departure]", err);
  }
}

export function registerFleetHandlers(
  socket: Socket,
  shared: RealtimeShared,
  requireRoomSocket: RequireRoomSocket,
  getCheckpoint: (roomId: string) => Promise<Checkpoint>,
): void {
  if (!fleetEnabled()) return;

  const refuse = (roomId: string, code: string) => {
    socket.emit("fleet:error", { roomId, code });
  };

  // The same guard realtime.ts gives its own events: a failure inside an
  // async handler is logged, never left as an unhandled rejection that could
  // take the whole server down.
  const on = (
    event: string,
    handler: (payload?: FleetPayload) => Promise<void>,
  ) => {
    socket.on(event, (payload?: FleetPayload) => {
      handler(payload).catch((err) => {
        console.error(`[realtime:${event}]`, err);
      });
    });
  };

  on("fleet:charter", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const refusal = charterRefusal(room, s.userId);
      if (refusal) return refuse(roomId, refusal);
      await db.fleetVoyage.upsert({
        where: {
          roomId_voyageEpoch: { roomId, voyageEpoch: room.voyageEpoch },
        },
        create: { roomId, voyageEpoch: room.voyageEpoch },
        update: {},
      });
      await broadcast(shared, roomId, null, []);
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
        // [FLEET 10] Heal a row whose leg's tiding or Audience was never
        // drawn, such as one written before this wave: drawing here is
        // idempotent, so a row that already has them is left alone.
        let events: FleetEvent[] = [];
        if (stored && !stored.outcome) {
          const seed = `${roomId}:shared`;
          events = startLegContent(stored, seed, room.voyageEpoch);
          if (events.length) {
            rememberFleetEvents(stored, events);
            await saveState(row.id, stored);
          }
        }
        socket.emit("fleet:state", {
          roomId,
          chartered: true,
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
      // The voyage has begun and the fleet has no state yet: start it from
      // the harbor's captains, in the order they joined, as long as the
      // harbor is still one a fleet can sail. [FLEET 06] The roles claimed
      // before the voyage come with it.
      const roomRefusal = fleetRoomRefusal(room);
      if (roomRefusal) return refuse(roomId, roomRefusal);
      const members = await db.roomMember.findMany({
        where: { roomId },
        orderBy: { joinedAt: "asc" },
        select: { userId: true, user: { select: { displayName: true } } },
      });
      const made = createFleetState(
        room.difficulty,
        members.map((m) => ({ userId: m.userId, name: m.user.displayName })),
        roster?.roles,
        // [FLEET 11] The host's Ensign comes with the roster.
        roster?.ensign,
      );
      if (!made.ok) return refuse(roomId, made.reason);
      // [FLEET 08] The first leg's Grand Commissions are offered as the
      // fleet state is created, and announced in the same broadcast.
      // [FLEET 10] So is the first leg's Fleet Tiding, where the tier has
      // Tidings at all. [FLEET 11] And the Ensign the fleet sails under.
      const seed = `${roomId}:shared`;
      const openingEvents: FleetEvent[] = [
        ...(made.value.ensign > 0
          ? [{ kind: "ensign_chosen" as const, ensign: made.value.ensign }]
          : []),
        ...startLegContent(made.value, seed, room.voyageEpoch),
      ];
      rememberFleetEvents(made.value, openingEvents);
      await saveState(row.id, made.value);
      await broadcast(shared, roomId, made.value, openingEvents);
    });
  });

  // [FLEET 06] A captain claims or releases a role before the voyage. Roles
  // are unique; the first claim wins and the roster is broadcast to the
  // room, so every captain's picker shows the same fleet.
  on("fleet:role", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const role = payload?.role;
    if (role !== null && !isFleetRole(role))
      return refuse(roomId, "invalid_role");
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      if (room.started) return refuse(roomId, "already_started");
      const row = await loadRow(roomId, room.voyageEpoch);
      if (!row) return refuse(roomId, "no_fleet");
      const roster = loadRoster(row.state) ?? {
        version: 0,
        roles: {},
        ensign: 0,
      };
      const refusal = claimFleetRole(roster, s.userId, role);
      if (refusal) return refuse(roomId, refusal);
      await saveRoster(row.id, roster);
      await broadcast(shared, roomId, null, [], roster);
    });
  });

  // [FLEET 11] The host sets the fleet's Ensign before the voyage, from the
  // levels their own record has opened. Everyone sees the choice; only the
  // host may change it, and only before the fleet sails.
  on("fleet:ensign", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const ensign = payload?.ensign;
    if (!isFleetEnsignLevel(ensign)) return refuse(roomId, "unknown_ensign");
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      if (room.hostId !== s.userId) return refuse(roomId, "not_host");
      if (room.started) return refuse(roomId, "already_started");
      const row = await loadRow(roomId, room.voyageEpoch);
      if (!row) return refuse(roomId, "no_fleet");
      const unlocked = await ensignsUnlockedFor(room.hostId, room.difficulty);
      if (ensign > unlocked) return refuse(roomId, "ensign_locked");
      const roster = loadRoster(row.state) ?? {
        version: 0,
        roles: {},
        ensign: 0,
      };
      setFleetEnsign(roster, ensign);
      await saveRoster(row.id, roster);
      await broadcast(shared, roomId, null, [], roster);
    });
  });

  // [FLEET 06] A role holder gives this leg's Fleet Order. Only while the
  // room is on the Sea Chart, only once per leg, and an Open the Stores only
  // while the Treasury holds something. The order is recorded in the fleet
  // state, which every captain's client reads and applies.
  on("fleet:order", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const target =
      typeof payload?.target === "string" ? payload.target : undefined;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      const result = placeFleetOrder(
        state,
        s.userId,
        cp.round,
        target,
        state.treasury > 0,
      );
      if (!result.ok) return refuse(roomId, result.reason);
      const event: FleetEvent = {
        kind: "order_used",
        userId: result.value.userId,
        role: result.value.role,
        order: result.value.order,
        ...(result.value.targetUserId
          ? { targetUserId: result.value.targetUserId }
          : {}),
      };
      rememberFleetEvents(state, [event]);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, [event]);
    });
  });

  // [FLEET 09] A captain votes at the Fleet Council, on the Sea Chart of the
  // leg's opening round. The ballot is counted as the room sets sail, so a
  // captain may change their vote until then. Any captain may abstain by
  // never voting; the server never needs a second event for it.
  on("fleet:vote", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const talent = payload?.talent;
    if (!isFleetTalentId(talent)) return refuse(roomId, "unknown_talent");
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      if (
        state.councilLeg !== state.leg ||
        cp.round !== fleetLegStartRound(state.difficulty, state.leg)
      )
        return refuse(roomId, "no_council");
      const result = voteForTalent(state, s.userId, talent);
      if (!result.ok) return refuse(roomId, result.reason);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, []);
    });
  });

  // [FLEET 10] A captain answers this leg's Fleet Tiding, on the Sea Chart
  // of the leg's opening round, or claims the volunteer's place. The ballot
  // is counted as the room sets sail, so a captain may change their answer
  // until then; the first volunteer claim wins.
  on("fleet:tiding", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const option = payload?.option;
    if (!isFleetTidingOptionId(option)) return refuse(roomId, "unknown_tiding");
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      if (
        !state.tiding ||
        state.tiding.leg !== state.leg ||
        cp.round !== fleetLegStartRound(state.difficulty, state.leg)
      )
        return refuse(roomId, "no_tiding");
      const result = voteForTiding(state, s.userId, option);
      if (!result.ok) return refuse(roomId, result.reason);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, []);
    });
  });

  on("fleet:volunteer", async (payload) => {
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
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      if (
        !state.tiding ||
        state.tiding.leg !== state.leg ||
        cp.round !== fleetLegStartRound(state.difficulty, state.leg)
      )
        return refuse(roomId, "no_tiding");
      const result = volunteerForTiding(state, s.userId);
      if (!result.ok) return refuse(roomId, result.reason);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, []);
    });
  });

  // [FLEET 10] A captain delivers goods to the Imperial Audience's Levy,
  // while the room is in Trade Transaction. The units are capped by the
  // captain's stored save, as a commission's are, and the delivering client
  // takes them from its own save when it hears fleet:levied.
  on("fleet:levy", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const item = payload?.item;
    const units = payload?.units;
    if (
      typeof item !== "string" ||
      typeof units !== "number" ||
      !Number.isInteger(units) ||
      units <= 0
    )
      return;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "2") return refuse(roomId, "not_trading");
      const save = await db.gameState.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
        select: { data: true },
      });
      const held = savedItemCount(save?.data, item) ?? 0;
      const result = deliverLevy(state, s.userId, item, units, held);
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, result.value.events);
      await saveState(row.id, state);
      shared.emitToUser(s.userId, "fleet:levied", {
        roomId,
        item,
        units,
      });
      await broadcast(shared, roomId, state, result.value.events);
    });
  });

  // [FLEET 07] The Warship's hunt, once per round for 15 Gold from the
  // Treasury, and a bounty any captain may pay. Both are given while the
  // room is on the Sea Chart, like a Fleet Order, and lower the Red Sails
  // for every client at once.
  on("fleet:hunt", async (payload) => {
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
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      const result = huntRedSails(state, s.userId, cp.round);
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, [result.value]);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, [result.value]);
    });
  });

  on("fleet:bounty", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { roomId } = ctx;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "chart") return refuse(roomId, "not_on_chart");
      const result = bountyRedSails(state);
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, [result.value]);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, [result.value]);
    });
  });

  // [FLEET 07] The Warship reports the escort it hired this round. The
  // cover lasts for that round only, over the port its Formation holds.
  on("fleet:escort", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const round = payload?.round;
    const port = payload?.port;
    if (
      typeof round !== "number" ||
      !Number.isInteger(round) ||
      round < 1 ||
      !isChartPort(port)
    )
      return;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "3" || cp.round !== round)
        return refuse(roomId, "invalid_round");
      const result = reportEscortCover(state, s.userId, round, port);
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, [result.value]);
      await saveState(row.id, state);
      await broadcast(shared, roomId, state, [result.value]);
    });
  });

  // [FLEET 08] A captain delivers goods to this leg's open Grand Commission,
  // while the room is in Trade Transaction. The units are capped by the
  // captain's stored save, so a doctored client cannot deliver goods it does
  // not have; the delivering client takes them from its own save when it
  // hears fleet:delivered.
  on("fleet:deliver", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const commissionId = payload?.commissionId;
    const item = payload?.item;
    const units = payload?.units;
    if (
      typeof commissionId !== "string" ||
      typeof item !== "string" ||
      typeof units !== "number" ||
      !Number.isInteger(units) ||
      units <= 0
    )
      return;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const cp = await getCheckpoint(roomId);
      if (cp.phase !== "2") return refuse(roomId, "not_trading");
      const save = await db.gameState.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
        select: { data: true },
      });
      const held = savedItemCount(save?.data, item) ?? 0;
      const result = deliverCommission(
        state,
        s.userId,
        commissionId,
        item,
        units,
        held,
      );
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, result.value.events);
      await saveState(row.id, state);
      shared.emitToUser(s.userId, "fleet:delivered", {
        roomId,
        commissionId,
        item,
        units,
      });
      await broadcast(shared, roomId, state, result.value.events);
    });
  });

  // [FLEET 04b] A captain's own shortfall for this round's bills, reported by
  // their client while in Settlement and ahead of their ready vote, so the
  // Rescue that settles their round pays exactly what their bills need.
  on("fleet:bills", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const round = payload?.round;
    const shortfall = payload?.shortfall;
    if (
      typeof round !== "number" ||
      !Number.isInteger(round) ||
      typeof shortfall !== "number" ||
      !Number.isInteger(shortfall) ||
      shortfall < 0
    )
      return;
    const byUser = billReports.get(ctx.roomId) ?? new Map();
    for (const [userId, report] of byUser)
      if (report.round !== round) byUser.delete(userId);
    byUser.set(ctx.s.userId, { round, shortfall });
    billReports.set(ctx.roomId, byUser);
  });

  // [FLEET 05] A captain's course for the round, reported from the Sea Chart
  // ahead of their ready vote, so the Formation the server settles when the
  // room sets sail knows where every ship is going.
  on("fleet:courses", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const epoch = payload?.epoch;
    const round = payload?.round;
    const port = payload?.port;
    if (
      typeof epoch !== "number" ||
      !Number.isInteger(epoch) ||
      typeof round !== "number" ||
      !Number.isInteger(round) ||
      round < 1 ||
      !isChartPort(port)
    )
      return;
    const byUser = courseReports.get(ctx.roomId) ?? new Map();
    for (const [userId, report] of byUser)
      if (report.epoch !== epoch || report.round !== round)
        byUser.delete(userId);
    byUser.set(ctx.s.userId, { epoch, round, port });
    courseReports.set(ctx.roomId, byUser);
  });

  on("fleet:deposit", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const amount = typeof payload?.amount === "number" ? payload.amount : NaN;
    await shared.withRoomLock(roomId, async () => {
      const room = await loadRoom(roomId);
      if (!room) return refuse(roomId, "unknown_room");
      const row = await loadRow(roomId, room.voyageEpoch);
      const state = row ? normalizeFleetState(parseJson(row.state)) : null;
      if (!row || !state) return refuse(roomId, "no_fleet");
      const save = await db.gameState.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
        select: { data: true },
      });
      const cap = depositCap(payload?.purse, savedPurse(save?.data));
      const result = depositToTreasury(state, s.userId, amount, cap);
      if (!result.ok) return refuse(roomId, result.reason);
      rememberFleetEvents(state, [result.value]);
      await saveState(row.id, state);
      shared.emitToUser(s.userId, "fleet:deposited", { roomId, amount });
      await broadcast(shared, roomId, state, [result.value]);
    });
  });
}
