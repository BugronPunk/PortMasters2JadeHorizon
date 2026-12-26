// Imported after integration.records has pointed Prisma at its disposable DB.
import { db } from "../../src/lib/db";
import { maybeConcludeVoyage } from "../../src/server/realtime/conclusion";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import { finishSettlement, hireEscort } from "../../src/lib/game/engine";
import {
  applyFleetRoleEffects,
  createFleetState,
  fleetRedSailsEffects,
  fleetRoleEffects,
  normalizeFleetState,
  rememberFleetAdvance,
  startFleetAudience,
  startFleetCommissions,
  withFleetAdvance,
} from "../../src/lib/game/fleet";
import {
  createRealtimeShared,
  type RoomSocketTools,
} from "../../src/server/realtime/context";
import {
  fleetAdvance,
  fleetDeparture,
  fleetLaunch,
  registerFleetHandlers,
} from "../../src/server/realtime/fleet";
import { createPhaseSync } from "../../src/server/realtime/phases";
import { suite, test, assert, assertEqual } from "./e2e/harness";

export async function checkFleetTransfers() {
  suite("Fleet transfers against stored purses and holds");
  const enabled = process.env.FLEET_ENABLED;
  process.env.FLEET_ENABLED = "1";
  try {
    const crew = ["admiral", "consort"].map((name) => ({ userId: name, name }));
    for (const { name } of crew)
      await db.user.create({
        data: {
          id: name,
          username: name,
          displayName: name,
          passwordHash: "x",
        },
      });
    const made = createFleetState("monsoon", crew, { admiral: "warship" });
    assert(made.ok, "fleet created");
    const state = made.value;
    state.leg = 3;
    startFleetAudience(state, "treasury0", 1);
    startFleetCommissions(state, "treasury0", 1);
    const item = "Porcelain Clay";
    assert(
      state.audience?.levy.some((g) => g.item === item) === true,
      "Audience asks for Clay",
    );
    assert(
      state.commissions[1].items.some((g) => g.item === item),
      "Commission also asks for Clay",
    );

    const save = createInitialGameState(0, 1, 1, "monsoon", {
      mode: "horizon",
    });
    save.currentRound = 13;
    save.phase = 2;
    save.money = 120;
    save.inventory[item] = 1;
    save.inventory["Pearl String"] = 1;
    const room = await db.room.create({
      data: {
        code: "TREA",
        name: "Treasury",
        hostId: "admiral",
        started: true,
        mode: "horizon",
        sharedChart: true,
        difficulty: "monsoon",
        voyageEpoch: 1,
        currentRound: 13,
        currentPhase: "2",
        members: { create: crew.map(({ userId }) => ({ userId })) },
        gameStates: {
          create: { userId: "admiral", data: JSON.stringify(save) },
        },
      },
    });
    const roomId = room.id;
    const row = await db.fleetVoyage.create({
      data: { roomId, voyageEpoch: 1, state: JSON.stringify(state) },
    });
    const readFleet = async () => {
      const current = await db.fleetVoyage.findUniqueOrThrow({
        where: { id: row.id },
      });
      const stored = normalizeFleetState(JSON.parse(current.state!));
      assert(stored !== null, "fleet stored after transfer");
      return stored;
    };
    const readGame = async () =>
      JSON.parse(
        (
          await db.gameState.findUniqueOrThrow({
            where: { userId_roomId: { userId: "admiral", roomId } },
          })
        ).data,
      ) as GameState;
    // No connected sockets receive the confirmations. Only the persisted
    // records and the reply to a subsequent reconnect are evidence here.
    const broadcasts: {
      roles: Record<string, string>;
      ensign: number;
      voyageEpoch: number;
    }[] = [];
    const shared = createRealtimeShared({
      to: () => ({
        emit(event: string, body: (typeof broadcasts)[number]) {
          if (event === "fleet:state") broadcasts.push(body);
        },
      }),
    } as never);
    const replies: { event: string; body: Record<string, unknown> }[] = [];
    const connect = (
      userId: string,
      round = 13,
      phase = "2",
      harbor = roomId,
    ) => {
      const handlers = new Map<
        string,
        (body: unknown) => void | Promise<void>
      >();
      const socket = {
        emit: (event: string, body: Record<string, unknown>) =>
          replies.push({ event, body }),
      };
      const socketTools = {
        socket,
        safeOn: (
          event: string,
          handler: (body: unknown) => void | Promise<void>,
        ) => handlers.set(event, handler),
        requireRoomSocket: async () => ({ roomId: harbor, s: { userId } }),
      } as unknown as RoomSocketTools;
      registerFleetHandlers(shared, socketTools, async () => ({
        round,
        phase,
        voyageEpoch: 1,
        solo: false,
        readyUserIds: new Set(),
        advancing: false,
      }));
      return async (event: string, payload: Record<string, unknown> = {}) =>
        handlers.get(event)!({ roomId: harbor, round, epoch: 1, ...payload });
    };
    const play = connect("admiral");
    await test("missing saves and old rounds or epochs cannot fund the Treasury", async () => {
      const deposit = { amount: 40, purse: 120, sequence: 0 };
      await connect("consort")("fleet:deposit", deposit);
      await play("fleet:deposit", { ...deposit, epoch: 0 });
      await play("fleet:deposit", { ...deposit, round: 12 });
      assertEqual((await readFleet()).treasury, 0, "nothing credited");
    });
    for (const [event, phase, fields] of [
      ["fleet:deposit", 2, { amount: 40, purse: 120 }],
      ["fleet:deliver", 2, { commissionId: "L3C2", item, units: 1 }],
      ["fleet:levy", 2, { item, units: 1 }],
      ["fleet:order", "chart", {}],
      ["fleet:hunt", "chart", {}],
      ["fleet:bounty", "chart", {}],
      ["fleet:role", 0, { role: "scout" }],
    ] as const) {
      await test(`${event} is refused if the captain leaves while queued`, async () => {
        const privateSave = JSON.stringify({ ...save, phase });
        const ledger = JSON.stringify(
          phase === 0
            ? { version: 0, roles: {}, ensign: 0 }
            : { ...state, redSails: 5, treasury: 50 },
        );
        const { id } = await db.room.create({
          data: {
            code: "F" + event.slice(6).toUpperCase(),
            name: event,
            hostId: "consort",
            started: phase !== 0,
            mode: "horizon",
            sharedChart: true,
            difficulty: "monsoon",
            voyageEpoch: 1,
            currentRound: 13,
            currentPhase: String(phase),
            members: { create: crew.map(({ userId }) => ({ userId })) },
            gameStates: { create: { userId: "admiral", data: privateSave } },
            fleetVoyages: { create: { voyageEpoch: 1, state: ledger } },
          },
        });
        const send = connect("admiral", 13, String(phase), id);
        let queued: Promise<void>;
        await shared.withRoomLock(id, async () => {
          queued = send(event, { ...fields, sequence: 0 });
          await db.roomMember.delete({
            where: { userId_roomId: { userId: "admiral", roomId: id } },
          });
        });
        await queued!;
        const after = await db.room.findUniqueOrThrow({
          where: { id },
          include: { gameStates: true, fleetVoyages: true },
        });
        assertEqual(
          after.gameStates[0].data,
          privateSave,
          "private save unchanged",
        );
        assertEqual(
          after.fleetVoyages[0].state,
          ledger,
          "shared ledger unchanged",
        );
        assertEqual(
          replies.at(-1)?.body.roomId,
          id,
          "the captain gets a refusal",
        );
        assertEqual(replies.at(-1)?.event, "fleet:error", "action rejected");
      });
    }
    await test("a pending Convoy stake and a deposit share the same purse", async () => {
      const where = { userId_roomId: { roomId, userId: "admiral" } };
      const pendingPayments = JSON.stringify([
        {
          event: "venture:contributed",
          userId: "admiral",
          receipt: "stake:convoy:81",
          payload: { accepted: 81 },
        },
      ]);
      await db.roomMember.update({ where, data: { pendingPayments } });
      try {
        await play("fleet:deposit", { amount: 40, purse: 120, sequence: 0 });
        assertEqual(
          (await readGame()).money,
          120,
          "39 available cannot cover 40",
        );
        assertEqual((await readFleet()).treasury, 0, "no extra Gold");
      } finally {
        await db.roomMember.update({ where, data: { pendingPayments: null } });
      }
    });
    await test("simultaneous copies of an affordable deposit debit the save once", async () => {
      const request = () =>
        play("fleet:deposit", { amount: 40, purse: 120, sequence: 0 });
      await Promise.all([request(), request()]);
      assertEqual((await readGame()).money, 80, "purse debited once");
      assertEqual((await readFleet()).treasury, 40, "Treasury credited once");
    });
    await test("a Commission and a Levy cannot both spend the same unit", async () => {
      const delivery = { commissionId: "L3C2", item, units: 1, sequence: 1 };
      await Promise.all([
        play("fleet:deliver", delivery),
        play("fleet:levy", delivery),
      ]);
      await play("fleet:levy", { ...delivery, sequence: 2 });
      const fleet = await readFleet();
      assertEqual(
        fleet.commissions[1].deliveries.admiral[item],
        1,
        "first delivery",
      );
      assertEqual(
        fleet.audience?.deliveries.admiral?.[item] ?? 0,
        0,
        "cannot deliver it twice",
      );
      assertEqual((await readGame()).inventory[item], 0, "one Clay debited");
      await play("fleet:levy", { item: "Pearl String", units: 1, sequence: 2 });
      assertEqual(
        (await readGame()).inventory["Pearl String"],
        0,
        "one Pearl String debited",
      );
      assertEqual(
        (await readFleet()).audience?.deliveries.admiral["Pearl String"],
        1,
        "Levy paid",
      );
    });
    await test("reconnecting after missing all three confirmations recovers one private receipt", async () => {
      await connect("admiral")("fleet:state");
      const receipt = {
        epoch: 1,
        sequence: 3,
        gold: 40,
        goods: { [item]: 1, "Pearl String": 1 },
      };
      assertEqual(
        JSON.stringify(replies.at(-1)?.body.debits),
        JSON.stringify(receipt),
        "all three transfers",
      );
      await connect("consort")("fleet:state");
      assertEqual(
        replies.at(-1)?.body.debits,
        undefined,
        "other captain sees no receipt",
      );
      assertEqual(
        replies.at(-1)?.body.voyageEpoch,
        1,
        "voyage of the private Fleet reply",
      );
      assertEqual(
        broadcasts.at(-1)?.voyageEpoch,
        1,
        "voyage of the shared Treasury update",
      );
    });
    await test("an interrupted Formation commit rolls back both the Fleet and the advance", async () => {
      // The checkpoint has not yet moved from round 13. A failed receipt
      // write must roll the Formation and Red Sails back together.
      await connect(
        "admiral",
        14,
        "chart",
      )("fleet:courses", { port: "Quanzhou Port" });
      const before = JSON.stringify(await readFleet());
      let rejected = false;
      try {
        await fleetAdvance(shared, roomId, 14, "chart", 1);
      } catch (error) {
        rejected = (error as { code?: string }).code === "P2025";
      }
      assert(rejected, "checkpoint changed before commitment");
      assertEqual(
        JSON.stringify(await readFleet()),
        before,
        "failed advance rolled back",
      );
    });
    await test("late course reports cannot erase current courses or change a settled Formation", async () => {
      await db.room.update({
        where: { id: roomId },
        data: { currentRound: 14, currentPhase: "chart" },
      });
      const admiral = connect("admiral", 14, "chart");
      const consort = connect("consort", 14, "chart");
      const port = "Quanzhou Port";
      await admiral("fleet:courses", { port });
      await consort("fleet:courses", { port });
      await consort("fleet:courses", { round: 13, port: "Ningbo Port" });
      await admiral("fleet:courses", { epoch: 0, port: "Yangzhou Port" });
      const advance = await fleetAdvance(shared, roomId, 14, "chart", 1);
      assertEqual(
        advance?.fleetFormation?.ports.admiral,
        port,
        "admiral kept course",
      );
      assertEqual(
        advance?.fleetFormation?.ports.consort,
        port,
        "consort kept course",
      );
      const prior = JSON.stringify(await readFleet());
      await admiral("fleet:courses", { port: "Ningbo Port" });
      const replay = await fleetAdvance(shared, roomId, 14, "chart", 1);
      assertEqual(
        JSON.stringify(replay),
        JSON.stringify(advance),
        "same convoy on replay",
      );
      assertEqual(
        JSON.stringify(await readFleet()),
        prior,
        "no second log or rise",
      );
    });
    await test("a server restart replays a Formation even before any captain reports the next phase", async () => {
      const restarted = createPhaseSync(shared, new Map());
      const cp = await restarted.getCheckpoint(roomId);
      const ready = await restarted.readyStatePayload(roomId, cp);
      assert(cp.closed === true, "the chart gate stayed closed");
      assertEqual(ready.lastAdvance?.phase, "chart", "phase restored");
      assertEqual(ready.lastAdvance?.round, 14, "round restored");
      assertEqual(
        ready.lastAdvance?.fleetFormation?.ports.consort,
        "Quanzhou Port",
        "Formation restored",
      );
    });
    await test("Warship cover requires a hired escort and survives a duplicate report and reconnect", async () => {
      await db.room.update({
        where: { id: roomId },
        data: { currentPhase: "3" },
      });
      const fleet = await readFleet();
      const port = "Quanzhou Port";
      assertEqual(
        fleet.formation?.ports.admiral,
        port,
        "Warship is at the convoy port",
      );
      assertEqual(
        fleet.captains[0].role,
        "warship",
        "claim still held after Formation",
      );
      const captain = await readGame();
      captain.currentRound = 14;
      captain.phase = 3;
      captain.portOfCall = port;
      applyFleetRoleEffects(captain, fleetRoleEffects(fleet, "admiral", 14)!);
      const persist = () =>
        db.gameState.update({
          where: { userId_roomId: { userId: "admiral", roomId } },
          data: { data: JSON.stringify(captain) },
        });
      await persist();
      const report = () =>
        connect("admiral", 14, "3")("fleet:escort", { port });
      await report();
      assertEqual((await readFleet()).covered, null, "no coverage before hire");
      hireEscort(captain, []);
      assert(captain.escortHired, "the Warship hired its escort");
      await persist();
      await Promise.all([report(), report()]);
      await connect("consort", 14, "3")("fleet:state");
      const restored = normalizeFleetState(replies.at(-1)?.body.state);
      assert(restored !== null, "fleet recovered");
      assertEqual(
        restored.log.filter((e) => e.kind === "escort_cover").length,
        1,
        "one event",
      );
      assertEqual(
        fleetRedSailsEffects(restored, "consort", 14)?.escortCover,
        true,
        "convoy covered",
      );
      assertEqual(
        fleetRedSailsEffects(restored, "consort", 15)?.escortCover,
        false,
        "cover expires",
      );
    });
    await test("delayed Fleet Orders and Hunts cannot spend a later chart's actions", async () => {
      await db.room.update({
        where: { id: roomId },
        data: { currentRound: 15, currentPhase: "chart" },
      });
      const fleet = await readFleet();
      fleet.redSails = 4;
      await db.fleetVoyage.update({
        where: { id: row.id },
        data: { state: JSON.stringify(fleet) },
      });
      const chart = connect("admiral", 15, "chart");
      for (const event of ["fleet:order", "fleet:hunt"]) {
        await chart(event, { round: 14 });
        await chart(event, { epoch: 0 });
        await connect("admiral", 15, "3")(event);
      }
      assertEqual(
        JSON.stringify(await readFleet()),
        JSON.stringify(fleet),
        "no stale orders",
      );
      await Promise.all([chart("fleet:hunt"), chart("fleet:hunt")]);
      await Promise.all([chart("fleet:order"), chart("fleet:order")]);
      const saved = await readFleet();
      assertEqual(saved.treasury, fleet.treasury - 15, "one Hunt");
      assertEqual(saved.orders.length, 1, "one Broadside");
      assertEqual(saved.orders[0].redSailsCut, 2, "only two levels remained");
      assertEqual(saved.redSails, 0, "both effects applied");
    });
    await test("a terminal commission refund reaches an earlier layup and the final record", async () => {
      await db.room.update({
        where: { id: roomId },
        data: { currentRound: 16, currentPhase: "3" },
      });
      const fleet = await readFleet();
      fleet.captains[0].status = "laid_up";
      const captain = await readGame();
      Object.assign(captain, {
        phase: "bankruptcy",
        outcome: "bankrupt",
        gameOver: true,
        money: 0,
      });
      await db.fleetVoyage.update({
        where: { id: row.id },
        data: { state: JSON.stringify(fleet) },
      });
      await db.gameState.update({
        where: { userId_roomId: { userId: "admiral", roomId } },
        data: { data: JSON.stringify(captain) },
      });
      const advance = await fleetAdvance(shared, roomId, 16, "3", 1);
      assertEqual(
        advance?.fleet?.commissionRefunds?.admiral,
        10,
        "one Clay refunded",
      );
      await fleetAdvance(shared, roomId, 16, "3", 1);
      assertEqual((await readFleet()).treasury, 15, "one payment");
      const statuses = new Map([
        [
          roomId,
          new Map(
            crew.map(({ userId }, i) => [
              userId,
              {
                userId,
                user: { id: userId, displayName: userId, avatarHue: 0 },
                phase: i ? "endgame" : "bankruptcy",
                outcome: i ? "impounded" : "bankrupt",
                reputation: 0,
                gold: 0,
              },
            ]),
          ),
        ],
      ]);
      await maybeConcludeVoyage(
        shared,
        roomId,
        statuses as never,
        new Map(),
        new Set(),
      );
      const record = await db.voyageRecord.findFirstOrThrow({
        where: { roomId, userId: "admiral" },
      });
      assertEqual(
        record.gold,
        10,
        "stale bankruptcy status cannot erase the final payment",
      );
      assertEqual(
        (await readGame()).money,
        10,
        "reloading recovers the same balance",
      );
    });
    await test("the Shipyard waits for a rejoining captain before their first heartbeat", async () => {
      const verdict = {
        round: 4,
        phase: "3",
        fleet: {
          round: 4,
          assessment: { leg: 1, final: false, result: "passed" },
          rescues: {},
          laidUp: [],
          outcome: null,
        },
      };
      const { id } = await db.room.create({
        data: {
          code: "BACK",
          name: "Return",
          hostId: "admiral",
          started: true,
          mode: "horizon",
          sharedChart: true,
          difficulty: "open_waters",
          currentRound: 4,
          currentPhase: "4",
          lastAdvance: JSON.stringify(verdict),
          members: { create: crew.map(({ userId }) => ({ userId })) },
        },
      });
      const statuses = new Map([
        [
          id,
          new Map([
            ["admiral", { phase: 4 }],
            ["consort", { phase: "bankruptcy" }],
          ]),
        ],
      ]);
      const sync = createPhaseSync(shared, statuses as never);
      const cp = await sync.getCheckpoint(id);
      cp.readyUserIds.add("admiral");
      await sync.maybeAdvance(id, cp);
      assert(
        !cp.closed,
        "the admiral cannot leave without the returning captain",
      );
      const ready = await sync.readyStatePayload(id, cp);
      assert(
        ready.requiredUserIds.includes("consort"),
        "returning ship is required",
      );
      assertEqual(
        ready.lastAdvance?.fleet?.assessment?.result,
        "passed",
        "verdict recovered",
      );
    });
    suite("Fleet lobby and voyage restarts");
    const lobby = await db.room.create({
      data: {
        code: "FLAG",
        name: "Fleet lobby",
        hostId: "admiral",
        mode: "horizon",
        sharedChart: true,
        voyageEpoch: 2,
        difficulty: "open_waters",
        members: { create: crew.map(({ userId }) => ({ userId })) },
      },
    });
    const host = connect("admiral", 1, "0", lobby.id);
    const mate = connect("consort", 1, "0", lobby.id);
    const roster = () =>
      db.fleetVoyage.findUnique({
        where: { roomId_voyageEpoch: { roomId: lobby.id, voyageEpoch: 2 } },
      });
    await test("a delayed Fleet charter cannot change the next voyage", async () => {
      await host("fleet:charter", { epoch: 1 });
      assertEqual(await roster(), null, "the new voyage still has no charter");
      await host("fleet:state", { epoch: 2 });
      assertEqual(
        replies.at(-1)?.body.voyageEpoch,
        2,
        "unchartered lobby identifies the new voyage",
      );
    });
    await test("a restart cannot reuse a Formation or Rescue before the next Fleet reply", () => {
      const run = (epoch: number) => {
        const game = createInitialGameState(0, 1, epoch, "fair_winds", {
          mode: "horizon",
        });
        game.phase = "chart";
        withFleetAdvance(
          (g) => {
            g.phase = 5;
          },
          lobby.id,
          "chart",
          1,
          "admiral",
          epoch,
        )(game, []);
        game.money = 0;
        game.phase = 3;
        game.pirateAttackResolved = true;
        withFleetAdvance(
          finishSettlement,
          lobby.id,
          "3",
          1,
          "admiral",
          epoch,
        )(game, []);
        return game;
      };
      rememberFleetAdvance(
        lobby.id,
        {
          fleetFormation: {
            round: 1,
            ports: { admiral: "Quanzhou Port", consort: "Quanzhou Port" },
            seed: "previous",
            rendezvous: false,
            wide: false,
          },
          fleet: {
            round: 1,
            assessment: null,
            rescues: { admiral: 15 },
            laidUp: [],
            outcome: null,
          },
        },
        1,
      );
      const prior = run(1);
      assertEqual(prior.formation?.ships, 2, "the crew sailed together");
      assertEqual(prior.phase, 4, "the Treasury covered all 15 Gold");
      const fresh = run(2);
      assertEqual(fresh.formation, undefined, "the next voyage sails alone");
      assertEqual(fresh.phase, "bankruptcy", "ordinary bills have no Rescue");
    });
    await host("fleet:charter", { epoch: 2 });
    await host("fleet:role", { epoch: 2, role: "flagship" });
    await mate("fleet:role", { epoch: 2, role: "scout" });
    await host("fleet:ensign", { epoch: 2, ensign: 1 });
    await test("a repeated charter shows the same claims and Ensign to every captain", async () => {
      broadcasts.length = 0;
      await host("fleet:charter", { epoch: 2 });
      const state = broadcasts.at(-1);
      assertEqual(state?.voyageEpoch, 2, "lobby replies carry their voyage");
      assertEqual(
        state?.roles.admiral,
        "flagship",
        "host still holds Flagship",
      );
      assertEqual(state?.roles.consort, "scout", "mate still holds Scout");
      assertEqual(state?.ensign, 1, "the Ensign is still flying");
    });
    await test("role releases and Ensign changes belong to the voyage that sent them", async () => {
      const before = (await roster())?.state;
      assert(!!before, "the current voyage's roster was saved");
      await mate("fleet:role", { epoch: 1, role: null });
      await host("fleet:ensign", { epoch: 1, ensign: 0 });
      assertEqual(
        (await roster())?.state,
        before,
        "stale requests leave the roster intact",
      );
    });
    await test("an interrupted launch leaves the original charter and no opening effects", async () => {
      const before = (await roster())?.state;
      const interrupted = new Error("interrupted before the room started");
      const failure = await db
        .$transaction(async (tx) => {
          const launch = await fleetLaunch(lobby.id, 2, 2, tx);
          assert(
            launch.chartered && !launch.refusal,
            "the charter was accepted",
          );
          const opened = await tx.fleetVoyage.findUniqueOrThrow({
            where: { roomId_voyageEpoch: { roomId: lobby.id, voyageEpoch: 2 } },
          });
          assert(
            !!normalizeFleetState(JSON.parse(opened.state!)),
            "the crew formed in the transaction",
          );
          throw interrupted;
        })
        .catch((error) => error);
      assertEqual(failure, interrupted, "the interruption reached the caller");
      assertEqual((await roster())?.state, before, "no partial launch");
    });
    await test("a departure before the first Fleet request preserves both opening shares", async () => {
      await db.$transaction(async (tx) => {
        const launch = await fleetLaunch(lobby.id, 2, 2, tx);
        assert(launch.chartered && !launch.refusal, "the two ships can sail");
        await tx.room.update({
          where: { id: lobby.id },
          data: { started: true, currentPhase: "chart" },
        });
      });
      await db.roomMember.deleteMany({
        where: { roomId: lobby.id, userId: "consort" },
      });
      await fleetDeparture(shared, lobby.id, "consort");
      await host("fleet:state", { epoch: 2 });
      const reply = replies.at(-1)!;
      assertEqual(reply.event, "fleet:state", "a valid Fleet still exists");
      const fleet = normalizeFleetState(reply.body.state);
      assert(!!fleet, "the first reply recovers the launch roster");
      assertEqual(fleet.captainsAtLegStart, 2, "both shares still count");
      assertEqual(
        reply.body.due,
        140,
        "Open Waters owes 70 Gold per starting ship",
      );
      assertEqual(fleet.ensign, 1, "the host's Ensign survived");
      const guest = fleet.captains.find((c) => c.userId === "consort");
      assertEqual(
        guest?.role,
        "scout",
        "the departed Scout stays on the manifest",
      );
      assertEqual(guest?.departedLeg, 1, "gone for good in leg one");
      assertEqual(guest?.status, "laid_up", "the Scout cannot act");
      assertEqual(
        fleet.commissions[0].items.reduce((sum, g) => sum + g.units, 0),
        6,
        "first Commission still wants three units per starting ship",
      );
    });
  } finally {
    if (enabled === undefined) delete process.env.FLEET_ENABLED;
    else process.env.FLEET_ENABLED = enabled;
  }
}
