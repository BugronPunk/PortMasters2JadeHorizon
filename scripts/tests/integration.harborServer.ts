// Real SQLite and the same socket handlers as a voyage. Keep all server
// imports below the disposable database setup so no player saves are touched.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { suite, test, assert, assertEqual, summary } from "./e2e/harness";
import type { RoomSocketTools } from "../../src/server/realtime/context";
import { houseRallyFromStatuses } from "../../src/lib/game/houseRally";
import { createInitialGameState } from "../../src/lib/game/types";
import {
  completePhase1,
  purchaseCard,
  skipUpgrade,
} from "../../src/lib/game/engine";

export async function verifyHarborServer(): Promise<boolean> {
  const folder = mkdtempSync(join(tmpdir(), "pm-harbor-"));
  const file = join(folder, "harbor.db");
  const migrations = join(import.meta.dirname, "../../prisma/migrations");
  const raw = new Database(file);
  for (const name of readdirSync(migrations).sort())
    if (!name.endsWith(".toml"))
      raw.exec(readFileSync(join(migrations, name, "migration.sql"), "utf8"));
  raw.close();
  process.env.DATABASE_URL = `file:${file}`;
  process.env.FLEET_ENABLED = "1";
  const { db } = await import("../../src/lib/db");
  const { createRealtimeShared } =
    await import("../../src/server/realtime/context");
  const { createPhaseSync } = await import("../../src/server/realtime/phases");
  const {
    broadcastHarborRoster,
    registerHarborHandlers,
    syncHarborMilestones,
  } = await import("../../src/server/realtime/harbor");
  const { registerChatHandlers } =
    await import("../../src/server/realtime/chat");
  const { createBarterBoard } =
    await import("../../src/server/realtime/barter");
  const { registerLoanHandlers, clearRoomLoans, pruneStaleLoansOnBoot } =
    await import("../../src/server/realtime/loans");
  const { resolveExpiredVentures } =
    await import("../../src/server/realtime/ventures");
  const { fleetLaunch } = await import("../../src/server/realtime/fleet");
  const queue = await import("../../src/server/quickStartQueue");
  const { joinRoom, leaveRoomForUser, ROOM_SUMMARY_INCLUDE } =
    await import("../../src/lib/rooms");

  try {
    const crew = await Promise.all(
      ["A", "B", "C", "D", "E"].map((id) =>
        db.user.create({
          data: { id, username: id, passwordHash: "x", displayName: id },
        }),
      ),
    );
    const createRoom = (code: string, size: number, createdAt = new Date()) =>
      db.room.create({
        data: {
          code,
          name: code,
          hostId: "A",
          createdAt,
          members: {
            create: crew.slice(0, size).map(({ id }) => ({ userId: id })),
          },
        },
        include: ROOM_SUMMARY_INCLUDE,
      });
    const room = await createRoom("harbor", 2);
    const roomId = room.id;
    await db.room.update({
      where: { id: roomId },
      data: { started: true, currentPhase: "1", voyageEpoch: 7 },
    });
    type Packet = {
      target: string;
      event: string;
      payload: Record<string, unknown>;
    };
    const packets: Packet[] = [];
    const io = {
      to: (target: string) => ({
        emit: (event: string, payload: Record<string, unknown>) =>
          packets.push({ target, event, payload }),
      }),
    };
    const shared = createRealtimeShared(io as never);
    function aboard(userId: string, aboardRoom = roomId, runtime = shared) {
      const s = {
        userId,
        user: crew.find((c) => c.id === userId)!,
        authed: true,
        roomId: aboardRoom,
      };
      const handlers = new Map<string, (p: unknown) => void | Promise<void>>();
      const id = `socket-${userId}`;
      runtime.sockets.set(id, s);
      runtime.userSockets.set(userId, new Set([id]));
      const tools: RoomSocketTools = {
        socket: { id, emit: io.to(id).emit } as never,
        safeOn: (event, handler) => {
          handlers.set(event, handler as (p: unknown) => Promise<void>);
        },
        ensureAuthed: async () => s,
        requireRoomSocket: async () => ({ s, roomId: aboardRoom }),
        requireHost: async () => (userId === "A" ? room : null),
      };
      return {
        tools,
        send: (event: string, body: object) =>
          handlers.get(event)!({ roomId: aboardRoom, ...body }),
      };
    }
    const a = aboard("A");
    const b = aboard("B");
    const c = aboard("C", "different");
    const muted = new Map<string, Set<string>>();
    for (const peer of [a, b, c]) {
      registerHarborHandlers(shared, peer.tools);
      registerChatHandlers(shared, peer.tools, muted, async () => {});
    }
    const saved = () => db.room.findUniqueOrThrow({ where: { id: roomId } });
    const events = (event: string) => packets.filter((p) => p.event === event);

    suite("Harbor socket handlers");
    await test("a failed handoff keeps the host seated until a successful leave", async () => {
      const harbor = await createRoom("change", 2);
      await db.$executeRawUnsafe(`CREATE TRIGGER stop_handoff BEFORE UPDATE OF hostId ON Room
        WHEN OLD.code = 'change' BEGIN SELECT RAISE(ABORT, 'handoff interrupted'); END`);
      try {
        const failed = await leaveRoomForUser("A", harbor.id).then(
          () => false,
          () => true,
        );
        assert(failed, "handoff interrupted");
        const stillAboard = await db.room.findUniqueOrThrow({
          where: { id: harbor.id },
          include: ROOM_SUMMARY_INCLUDE,
        });
        assertEqual(stillAboard.hostId, "A", "same host");
        assertEqual(stillAboard.members.length, 2, "neither seat lost");
      } finally {
        await db.$executeRawUnsafe("DROP TRIGGER stop_handoff");
      }
      await Promise.all([
        leaveRoomForUser("A", harbor.id),
        leaveRoomForUser("A", harbor.id),
      ]);
      const next = await db.room.findUniqueOrThrow({
        where: { id: harbor.id },
        include: ROOM_SUMMARY_INCLUDE,
      });
      assertEqual(next.hostId, "B", "host transferred once");
      assertEqual(next.members.length, 1, "one captain remains");
      await leaveRoomForUser("B", harbor.id);
    });
    await test("a disconnected seat still counts for House Rally until departure, and a successor can speak", async () => {
      const harbor = await createRoom("rally", 4);
      // D's connection dropped, while the remaining three are still present.
      const peers = ["A", "B", "C"].map((id) =>
        shared.sockets.get(`socket-${id}`)!,
      );
      const original = peers.map((p) => p.roomId);
      const readRally = async () => {
        await broadcastHarborRoster(shared, harbor.id, muted);
        const payload = events("room:members").at(-1)!.payload;
        const memberIds =
          (payload.seatedUserIds as string[] | undefined) ??
          (payload.members as { id: string }[]).map((m) => m.id);
        return houseRallyFromStatuses({
          memberIds,
          myUserId: "A",
          myOrigin: "pilgrim",
          statuses: { B: { origin: "pilgrim" }, C: { origin: "smuggler" } },
        });
      };
      try {
        peers.forEach((p) => {
          p.roomId = harbor.id;
        });
        assertEqual(await readRally(), null, "two of four is no majority");
        await db.roomMember.delete({
          where: { userId_roomId: { roomId: harbor.id, userId: "D" } },
        });
        assertEqual(
          (await readRally())?.supporters,
          2,
          "two of three after actual departure",
        );
        muted.set(harbor.id, new Set(["B"]));
        await db.room.update({
          where: { id: harbor.id },
          data: { hostId: "B" },
        });
        await readRally();
        assert(!muted.get(harbor.id)?.has("B"), "new host is no longer muted");
      } finally {
        peers.forEach((p, i) => {
          p.roomId = original[i];
        });
        await db.room.delete({ where: { id: harbor.id } });
      }
    });
    await test("one purchase report per captain, round and voyage, even on a delayed advance", async () => {
      const phases = createPhaseSync(shared, new Map());
      for (const peer of [a, b]) phases.registerPhaseHandlers(peer.tools);
      const cp = await phases.getCheckpoint(roomId);
      const report = "harbor:pulse:report";
      const first = { round: 1, voyageEpoch: 7, tally: { Hemp: 1 } };
      await a.send(report, { ...first, round: 2, tally: { Tea: 10 } });
      await a.send(report, { ...first, voyageEpoch: 6, tally: { Tea: 20 } });
      await a.send(report, first);
      await a.send(report, first);
      cp.phase = "barter"; // the faster captain's status moved on
      await b.send(report, {
        round: 1,
        voyageEpoch: 7,
        tally: { Silk: 1, Tea: 0.5 },
      });
      const advance = async (round: number) => {
        Object.assign(cp, {
          round,
          phase: "5",
          advancing: false,
          closed: false,
          readyUserIds: new Set(["A", "B"]),
        });
        await db.room.update({
          where: { id: roomId },
          data: { currentRound: round, currentPhase: "5" },
        });
        await phases.maybeAdvance(roomId, cp);
        const sent = events("phase:advance").filter(
          (p) => p.payload.round === round,
        );
        assertEqual(sent.length, 1, "one committed advance");
        const rebooted = createPhaseSync(shared, new Map());
        const restored = await rebooted.getCheckpoint(roomId);
        const pulse = (await rebooted.readyStatePayload(roomId, restored))
          .harborPulse!;
        assertEqual(
          JSON.stringify(pulse),
          JSON.stringify(sent[0].payload.harborPulse),
          "same pulse after process restart",
        );
        return pulse;
      };
      const pulse = await advance(2);
      // Each bought half versus a one-third baseline. 0.6 × (1/2 − 1/3) = 0.1.
      assert(Math.abs(pulse.Hemp - 0.1) < 1e-10, `Hemp share ${pulse.Hemp}`);
      assert(Math.abs(pulse.Silk - 0.1) < 1e-10, `Silk share ${pulse.Silk}`);
      assertEqual(pulse.Tea, -0.12, "untouched Tea softens");
      assertEqual(Object.keys(await advance(3)).length, 0, "no future tally");
    });

    await test("a cold start between buying and drafting recovers each purchase exactly once", async () => {
      const harbor = await createRoom("pulse", 4);
      const id = harbor.id;
      try {
        await db.room.update({
          where: { id },
          data: {
            started: true,
            voyageEpoch: 8,
            currentRound: 2,
            currentPhase: "5",
          },
        });
        for (const [userId, type, epoch, round] of [
          ["A", "Silk", 8, 1],
          ["B", "Hemp", 8, 1],
          ["C", "Tea", 7, 1],
          ["D", "Tea", 8, 2],
        ] as const) {
          const game = createInitialGameState(0, 1, epoch);
          game.phase = 1;
          game.currentRound = round;
          game.resourceCards = [
            {
              id: 0,
              port: "Quanzhou Port",
              isProductCard: false,
              totalCost: 12,
              resources: [{ type, quantity: 2, price: 6 }],
            },
          ];
          const before = game.inventory[type];
          purchaseCard(game, 0, []);
          assertEqual(
            game.inventory[type],
            before + 2,
            "two raw goods purchased",
          );
          completePhase1(game, []);
          game.phase = 4;
          skipUpgrade(game, []);
          assertEqual(game.purchasedCards.length, 0, "previous board cleared");
          await db.gameState.create({
            data: { roomId: id, userId, data: JSON.stringify(game) },
          });
        }
        // B's purchase still counts after departure. C and D did not
        // purchase in this voyage and round. No socket reports survive.
        await db.roomMember.delete({
          where: { userId_roomId: { userId: "B", roomId: id } },
        });
        const cold = createPhaseSync(shared, new Map());
        const gate = await cold.getCheckpoint(id);
        gate.readyUserIds = new Set(["A", "C", "D"]);
        await Promise.all([
          cold.maybeAdvance(id, gate),
          cold.maybeAdvance(id, gate),
        ]);
        const sent = events("phase:advance").filter(
          (p) => p.payload.roomId === id,
        );
        assertEqual(sent.length, 1, "one advance despite concurrent votes");
        const again = createPhaseSync(shared, new Map());
        const ready = await again.readyStatePayload(
          id,
          await again.getCheckpoint(id),
        );
        for (const item of ["Hemp", "Silk"]) {
          const nudge = ready.harborPulse?.[item];
          assert(
            nudge !== undefined && Math.abs(nudge - 0.1) < 1e-12,
            `${item} should rise 10%, got ${nudge}`,
          );
        }
        assertEqual(
          ready.harborPulse?.Tea,
          -0.12,
          "old or future purchases cannot change this round",
        );
      } finally {
        await db.room.delete({ where: { id } });
      }
    });

    await test("a captain who leaves after paying but before the market advances still counts once", async () => {
      const { id } = await createRoom("paid", 3);
      try {
        await db.room.update({
          where: { id },
          data: { started: true, currentPhase: "1" },
        });
        const runtime = createRealtimeShared(io as never);
        const phases = createPhaseSync(runtime, new Map());
        const peer = aboard("C", id, runtime);
        phases.registerPhaseHandlers(peer.tools);
        for (const [userId, type] of [
          ["B", "Hemp"],
          ["C", "Silk"],
        ] as const) {
          const game = createInitialGameState();
          game.phase = 1;
          game.resourceCards = [1, 2].map((quantity, index) => ({
            id: index,
            port: "Xiamen Port",
            isProductCard: false,
            totalCost: 5 * quantity,
            resources: [{ type, quantity, price: 5 }],
          }));
          purchaseCard(game, 0, []);
          purchaseCard(game, 0, []); // retry after withdrawing a vote
          purchaseCard(game, 1, []);
          assertEqual(game.money, 85, "paid for three units once");
          if (userId === "B") game.pendingReady = { round: 1, phase: "1" };
          else completePhase1(game, []);
          await db.gameState.create({
            data: { roomId: id, userId, data: JSON.stringify(game) },
          });
        }
        await leaveRoomForUser("B", id);
        // C reported live as well as saving. Counting either buyer twice
        // changes both prices, as does missing B's first or second lot.
        await peer.send("harbor:pulse:report", {
          round: 1,
          voyageEpoch: 0,
          tally: { Silk: 3 },
        });
        const gate = await phases.getCheckpoint(id);
        Object.assign(gate, {
          round: 2,
          phase: "5",
          readyUserIds: new Set(["A", "C"]),
        });
        await db.room.update({
          where: { id },
          data: { currentRound: 2, currentPhase: "5" },
        });
        await phases.maybeAdvance(id, gate);
        const { harborPulse } = await phases.readyStatePayload(id, gate);
        for (const good of ["Hemp", "Silk"]) {
          const amount = harborPulse?.[good];
          assert(
            amount !== undefined && Math.abs(amount - 0.1) < 1e-12,
            `${good} expected +10%, got ${amount}`,
          );
        }
      } finally {
        await db.room.delete({ where: { id } });
      }
    });

    await test("Docks rejects old and under-threshold claims, awards one winner and recovers missed credit", async () => {
      packets.length = 0;
      await a.send("docks:claim", { total: 5, voyageEpoch: 6 });
      await a.send("docks:claim", { total: 4, voyageEpoch: 7 });
      assertEqual(events("docks:won").length, 0, "no premature award");
      await Promise.all(
        [a, b].map((p) => p.send("docks:claim", { total: 5, voyageEpoch: 7 })),
      );
      assertEqual(events("docks:won").length, 1, "one simultaneous winner");
      const winner = (await saved()).docksWinnerId;
      assert(
        winner !== null && events("docks:won")[0].payload.winnerId === winner,
        "winner persisted",
      );
      const peer = winner === "A" ? a : b;
      const captain = (await peer.tools.ensureAuthed())!;
      await syncHarborMilestones(
        shared,
        peer.tools.socket,
        captain,
        await saved(),
        { docksRewardClaimed: false },
        0,
      );
      await syncHarborMilestones(
        shared,
        peer.tools.socket,
        captain,
        await saved(),
        { docksRewardClaimed: true },
        0,
      );
      assertEqual(events("docks:won").length, 2, "one replay before receipt");
      assertEqual(
        events("docks:won")[1].target,
        peer.tools.socket.id,
        "only the winner hears replay",
      );
      assertEqual(events("room:system").length, 1, "one public award");
    });
    await test("Tidewatch crosses 499/500 once and restores a missed lot after the crew's score drops", async () => {
      packets.length = 0;
      const captain = (await a.tools.ensureAuthed())!;
      const original = await saved();
      const report = (state: typeof original, n: number, surge = false) =>
        syncHarborMilestones(
          shared,
          a.tools.socket,
          captain,
          state,
          { tidewatchSurge: surge, docksRewardClaimed: true },
          n,
        );
      await report({ ...original, started: false }, 500);
      await report({ ...original, solo: true }, 500);
      await report(original, 499);
      assertEqual(events("tidewatch:surge").length, 0, "no premature surge");
      await Promise.all([report(original, 500), report(original, 501)]);
      assertEqual(events("room:system").length, 1, "one public alert");
      const restored = await saved();
      assert(restored.tidewatchSurge, "durable voyage milestone");
      await report(restored, 250);
      await report(restored, 250, true);
      assertEqual(
        events("tidewatch:surge").length,
        2,
        "one broadcast, one replay",
      );
      assertEqual(
        events("tidewatch:surge")[1].target,
        a.tools.socket.id,
        "replay only to the missing captain",
      );
    });
    await test("Partial Sight restricts both ends of the relay and shows exact counts only for self and finished captains", async () => {
      packets.length = 0;
      const data = {
        phase: 2,
        round: 2,
        money: 75,
        score: 25,
        shipLevel: 3,
        inventory: { Silk: 14, Tea: 75 },
        workers: { weaver: [{}] },
        equippedModules: [{}],
        entries: [{}],
        logs: ["private"],
      };
      await a.send("player:detail:request", { targetUserId: "C" });
      assertEqual(
        events("player:detail:request").length,
        0,
        "no cross-room request",
      );
      const respond = (requesterId: string, phase: string | number) =>
        b.send("player:detail:response", {
          targetUserId: "B",
          requesterId,
          data: { ...data, phase },
        });
      await respond("C", 2);
      assert(
        !packets.some((p) => p.target === c.tools.socket.id),
        "no cross-room response",
      );
      await respond("A", 2);
      const detail = () =>
        events("player:detail:response").at(-1)!.payload.data as typeof data;
      assertEqual(
        detail().inventory.Silk,
        10,
        "only the lower edge of the 10 to 14 band travels",
      );
      assertEqual(detail().inventory.Tea, 60, "60+ remains open");
      assertEqual(detail().money, 75, "Gold stays visible");
      assertEqual(
        detail().logs.length +
          detail().equippedModules.length +
          Object.keys(detail().workers).length,
        0,
        "private detail removed",
      );
      assert(!detail().entries?.length, "no structured ledger tail");
      for (const phase of ["bankruptcy", "endgame", 2]) {
        await respond(phase === 2 ? "B" : "A", phase);
        assertEqual(detail().inventory.Silk, 14, "exact when allowed");
        assertEqual(detail().logs[0], "private", "ledger visible");
      }
    });
    await test("Harbor Watch permits only a host muting another seated captain in that harbor", async () => {
      packets.length = 0;
      await b.send("chat:mute", { targetUserId: "A" });
      await a.send("chat:mute", { targetUserId: "A" });
      await a.send("chat:mute", { targetUserId: "C" });
      assert(
        !muted.get(roomId)?.size,
        "self, other room and non-host rejected",
      );
      await a.send("chat:mute", { targetUserId: "B" });
      await b.send("chat:room", { content: "quiet" });
      assertEqual(events("chat:muted").length, 1, "private refusal");
      assertEqual(await db.message.count(), 0, "muted post never stored");
      await a.send("chat:unmute", { targetUserId: "B" });
      await b.send("chat:room", { content: "hello" });
      assertEqual(await db.message.count(), 1, "room chat works after unmute");
    });
    await test("both sides of a confirmed trade use the Age at settlement", async () => {
      packets.length = 0;
      const clock = Date.now;
      try {
        Date.now = () => Date.UTC(2026, 1, 1, 23, 59, 59, 990);
        const cp = await createPhaseSync(shared, new Map()).getCheckpoint(
          roomId,
        );
        cp.phase = "barter";
        cp.closed = false;
        const board = createBarterBoard(
          shared,
          new Map([[roomId, cp]]),
          new Map(),
        );
        for (const peer of [a, b]) board.registerBarterHandlers(peer.tools);
        await a.send("barter:post", {
          round: cp.round,
          voyageEpoch: 7,
          offerItem: "Hemp",
          offerAmount: 1,
          requestItem: "Silk",
          requestAmount: 1,
        });
        const offer = events("barter:posted")[0].payload.offer as {
          id: string;
        };
        await b.send("barter:accept", { offerId: offer.id });
        Date.now = () => Date.UTC(2026, 1, 2);
        const paid = events("barter:fulfilled");
        assertEqual(paid.length, 2, "both parties");
        for (const { payload } of paid)
          assertEqual(payload.age, "trader", "pre-midnight credit");
      } finally {
        Date.now = clock;
      }
    });
    await test("a queued backing keeps the Age when the borrower repaid it", async () => {
      packets.length = 0;
      // C is disconnected from this harbor, but still holds the seat that
      // owns the pledge. An actual departure would forfeit its receipts.
      const backer = await db.roomMember.create({
        data: { roomId, userId: "C" },
      });
      const cp = await createPhaseSync(shared, new Map()).getCheckpoint(roomId);
      registerLoanHandlers(shared, b.tools, new Map(), new Map([[roomId, cp]]));
      const debt = await db.loan.create({
        data: {
          id: "debt",
          roomId,
          voyageEpoch: 7,
          round: 1,
          amount: 40,
          borrowerId: "B",
          borrowerName: "B",
          lenderId: "A",
          lenderName: "A",
          backerId: "C",
          backerName: "C",
          backedAmount: 30,
        },
      });
      const clock = Date.now;
      try {
        Date.now = () => Date.UTC(2026, 0, 18, 23, 59, 59);
        await b.send("aid:repay", {
          lenderId: "A",
          debtId: debt.id,
          amount: 40,
        });
        assertEqual(events("backing:resolved").length, 0, "waiting for backer");
        Date.now = () => Date.UTC(2026, 0, 19);
        const pending = await db.roomMember.findUniqueOrThrow({
          where: { id: backer.id },
        });
        const { replayPayments } =
          await import("../../src/server/realtime/payments");
        const replayed = replayPayments(
          {
            emit: (event, payload) =>
              io.to("restarted").emit(event, { ...payload }),
          },
          pending.pendingPayments,
          [],
        );
        assertEqual(replayed, 1, "the seat kept the payment across restart");
        shared.sockets.get(c.tools.socket.id)!.roomId = roomId;
        shared.flushPendingDeliveries("C", roomId);
        const resolutions = events("backing:resolved");
        assertEqual(
          resolutions.length,
          2,
          "one durable replay and one live queue delivery",
        );
        for (const { payload } of resolutions) {
          assertEqual(
            payload.age,
            "lender",
            "repaid before the Lender Age ended",
          );
          assertEqual(payload.refundAmount, 30, "pledge returned in full");
        }
      } finally {
        Date.now = clock;
        shared.sockets.get(c.tools.socket.id)!.roomId = "different";
        await db.roomMember.delete({ where: { id: backer.id } });
      }
    });
    suite("Restart and closure across harbors");
    await test("boot keeps each harbor's current loans, and restarting one clears only its own", async () => {
      const east = await createRoom("east", 2);
      const west = await createRoom("west", 2);
      try {
        for (const [id, epoch] of [
          [east.id, 2],
          [west.id, 3],
        ] as const) {
          await db.room.update({ where: { id }, data: { voyageEpoch: epoch } });
          for (const voyageEpoch of [0, epoch - 1, epoch]) {
            await db.loan.create({
              data: {
                id: id + voyageEpoch,
                roomId: id,
                voyageEpoch,
                round: 1,
                amount: 25,
                borrowerId: "B",
                borrowerName: "B",
                lenderId: "A",
                lenderName: "A",
              },
            });
          }
        }
        const debts = async (id: string) =>
          (await db.loan.findMany({ where: { roomId: id } }))
            .map((d) => d.id)
            .join(",");
        await pruneStaleLoansOnBoot();
        await pruneStaleLoansOnBoot();
        assertEqual(await debts(east.id), east.id + 2, "east loan retained");
        assertEqual(await debts(west.id), west.id + 3, "west loan retained");
        packets.length = 0;
        await Promise.all([
          clearRoomLoans(shared, east.id),
          clearRoomLoans(shared, east.id),
        ]);
        assertEqual(await debts(east.id), "", "east starts fresh");
        assertEqual(await debts(west.id), west.id + 3, "west still owes 25");
        const changes = events("loans:update");
        assertEqual(changes.length, 1, "one change announced");
        assertEqual(
          changes[0].target,
          "room:" + east.id,
          "only east receives the update",
        );
      } finally {
        await db.room.deleteMany({ where: { id: { in: [east.id, west.id] } } });
      }
    });
    await test("simultaneous expiry then a forced close leaves one private half-refund per stake", async () => {
      const { id } = await createRoom("refund", 3);
      try {
        for (const deadlineRound of [3, 4]) {
          await db.convoyVenture.create({
            data: {
              id: "v" + deadlineRound,
              roomId: id,
              voyageEpoch: 0,
              deadlineRound,
              posterId: deadlineRound === 3 ? "A" : "B",
              posterName: "Poster",
              targetGold: 150,
              contributions: JSON.stringify({
                A: { name: "A", amount: 75 },
                B: { name: "B", amount: 24 },
              }),
            },
          });
        }
        packets.length = 0;
        const expire = (round?: number) =>
          resolveExpiredVentures(shared, id, 0, round);
        await expire(3);
        assertEqual(events("venture:settled").length, 0, "deadline inclusive");
        await Promise.all([expire(4), expire(4)]);
        assertEqual(events("venture:settled").length, 1, "one expired venture");
        assertEqual(
          events("venture:settled")[0].payload.ventureId,
          "v3",
          "later deadline still open",
        );
        await expire();
        await expire();
        assertEqual(
          events("venture:settled").length,
          2,
          "only the remaining venture closed",
        );
        assertEqual(
          await db.convoyVenture.count({
            where: { roomId: id, status: "failed" },
          }),
          2,
          "both final",
        );
        for (const seat of await db.roomMember.findMany({
          where: { roomId: id },
        })) {
          const due = JSON.parse(seat.pendingPayments ?? "[]");
          if (seat.userId === "C") {
            assertEqual(due.length, 0, "spectator has no claim");
            continue;
          }
          assertEqual(due.length, 2, "one receipt per stake");
          for (const [i, payment] of due.entries()) {
            assertEqual(
              payment.receipt,
              "venture:v" + (i + 3),
              "refund identity",
            );
            const { settlements } = payment.payload;
            assertEqual(
              settlements.length,
              1,
              "only the recipient's own credit",
            );
            assertEqual(settlements[0].userId, seat.userId, "correct owner");
            assertEqual(
              settlements[0].amount,
              seat.userId === "A" ? 38 : 12,
              "round half up",
            );
          }
        }
      } finally {
        await db.room.delete({ where: { id } });
      }
    });
    await test("only the active voyage's charter can apply the Fleet limit at launch", async () => {
      const { id } = await createRoom("launch", 2);
      try {
        await db.fleetVoyage.create({ data: { roomId: id, voyageEpoch: 1 } });
        await db.room.update({
          where: { id },
          data: {
            started: true,
            mode: "horizon",
            sharedChart: true,
            voyageEpoch: 1,
            currentPhase: "chart",
          },
        });
        for (const flag of ["0", "1"]) {
          process.env.FLEET_ENABLED = flag;
          const cold = createPhaseSync(shared, new Map());
          const opening = await cold.readyStatePayload(
            id,
            await cold.getCheckpoint(id),
          );
          assertEqual(
            !!opening.fleetChartered,
            flag === "1",
            "restored launch after server restart",
          );
          for (const [harbor, epoch] of [
            [roomId, 7],
            [id, 1],
            [id, 2],
          ] as const) {
            for (const count of [2, 3, 4, 5]) {
              const { chartered, refusal: message } = await fleetLaunch(
                harbor,
                epoch,
                count,
              );
              assertEqual(
                chartered,
                flag === "1" && epoch === 1,
                "the opening names the right payer",
              );
              assertEqual(
                !!message,
                flag === "1" && epoch === 1 && count === 5,
                `feature ${flag}, voyage ${epoch}, ${count} seats`,
              );
            }
          }
        }
      } finally {
        process.env.FLEET_ENABLED = "1";
        await db.room.delete({ where: { id } });
      }
    });
    suite("Quick Start with live seats");
    await test("cancel releases only the new guest seat even if a poll returned a match", async () => {
      await queue.enqueueQuickStart("C");
      const harbor = await createRoom("open", 2);
      const roomId = harbor.id;
      try {
        const arrival = await queue.pollQuickStart("C");
        assert(
          arrival.status === "matched" && arrival.room.id === roomId,
          "found the new harbor",
        );
        await queue.cancelQuickStart("C");
        await queue.enqueueQuickStart("D");
        await queue.cancelQuickStart("D");
        // A direct join predating Quick Start is never a reservation.
        await queue.enqueueQuickStart("B");
        await queue.cancelQuickStart("B");
        const seats = await db.roomMember.findMany({
          where: { roomId },
          orderBy: { userId: "asc" },
        });
        assertEqual(
          seats.map((s) => s.userId).join(),
          "A,B",
          "manual seats retained, unseen guests released",
        );
      } finally {
        await db.room.delete({ where: { id: roomId } });
      }
    });
    await test("lost responses cannot leave the ready gate waiting for absent guests after launch", async () => {
      const clock = Date.now;
      const now = clock();
      Date.now = () => now;
      await queue.enqueueQuickStart("A");
      const match = await queue.enqueueQuickStart("B");
      assert(match.status === "matched", "two captains paired");
      const roomId = match.room.id;
      try {
        await queue.confirmQuickStartSeat("A", roomId);
        await queue.enqueueQuickStart("C");
        await queue.confirmQuickStartSeat("C", roomId);
        await queue.enqueueQuickStart("D");
        await db.room.update({
          where: { id: roomId },
          data: { started: true, currentPhase: "5" },
        });
        const phases = createPhaseSync(shared, new Map());
        const ready = async () =>
          (
            await phases.readyStatePayload(
              roomId,
              await phases.getCheckpoint(roomId),
            )
          ).requiredUserIds
            .sort()
            .join();
        assertEqual(
          await ready(),
          "A,B,C,D",
          "unanswered reservations held for late guests",
        );
        Date.now = () => now + 120_001;
        await queue.pollQuickStart("B");
        assertEqual(await ready(), "A,C", "accepted host and guest only");
      } finally {
        Date.now = clock;
        await db.room.delete({ where: { id: roomId } });
      }
    });
    await test("a matched host who enters from another tab keeps the helm despite delayed cancellation", async () => {
      await queue.enqueueQuickStart("A");
      const match = await queue.enqueueQuickStart("B");
      assert(match.status === "matched", "two captains paired");
      try {
        await queue.confirmQuickStartSeat("A", match.room.id);
        await queue.cancelQuickStart("A");
        const seated = await queue.pollQuickStart("B");
        assert(seated.status === "matched", "harbor survives");
        assertEqual(seated.room.memberCount, 2, "both accepted seats intact");
        assertEqual(seated.room.host.id, "A", "first waiter still hosts");
      } finally {
        await queue.cancelQuickStart("B");
        await db.room.delete({ where: { id: match.room.id } });
      }
    });
    await test("an unclaimed host reservation expires after two minutes without dropping a replacement seat", async () => {
      const clock = Date.now;
      try {
        for (const replace of [false, true]) {
          const now = clock();
          Date.now = () => now;
          await queue.enqueueQuickStart("A");
          const match = await queue.enqueueQuickStart("B");
          assert(match.status === "matched", "two captains paired");
          const roomId = match.room.id;
          await queue.confirmQuickStartSeat("B", roomId);
          if (replace) {
            await db.roomMember.delete({
              where: { userId_roomId: { roomId, userId: "A" } },
            });
            await joinRoom("A", { id: roomId });
          }
          Date.now = () => now + 119_999;
          await queue.pollQuickStart("B");
          assertEqual(
            await db.roomMember.count({ where: { roomId } }),
            2,
            "reservation retained",
          );
          Date.now = () => now + 120_001;
          await queue.pollQuickStart("B");
          const retained = await db.room.findUniqueOrThrow({
            where: { id: roomId },
            include: ROOM_SUMMARY_INCLUDE,
          });
          assertEqual(
            retained.members.length,
            replace ? 2 : 1,
            "only the original reservation can expire",
          );
          assertEqual(
            retained.hostId,
            replace ? "A" : "B",
            "host still holds a seat",
          );
          await db.room.delete({ where: { id: roomId } });
        }
      } finally {
        Date.now = clock;
      }
    });
    await test("cancelling before the first match poll passes the host seat to the other captain", async () => {
      await queue.enqueueQuickStart("A");
      const match = await queue.enqueueQuickStart("B");
      assert(match.status === "matched", "two captains paired");
      try {
        await queue.cancelQuickStart("A");
        const other = await queue.pollQuickStart("B");
        assert(
          other.status === "matched",
          "the second captain keeps the harbor",
        );
        assertEqual(other.room.memberCount, 1, "cancelled seat released");
        assertEqual(
          other.room.host.id,
          "B",
          "the remaining captain can start after a new arrival",
        );
        await queue.confirmQuickStartSeat("B", match.room.id);
        const newcomer = await queue.enqueueQuickStart("C");
        assert(
          newcomer.status === "matched" && newcomer.room.id === match.room.id,
          "new arrival",
        );
        assertEqual(newcomer.room.memberCount, 2, "only active seats count");
      } finally {
        for (const id of ["A", "B", "C"]) await queue.cancelQuickStart(id);
        await db.room.delete({ where: { id: match.room.id } });
      }
    });
    await test("a ban as the second seat arrives leaves the first captain waiting for a valid partner", async () => {
      await queue.enqueueQuickStart("A");
      await db.user.update({
        where: { id: "B" },
        data: { bannedAt: new Date() },
      });
      const barred = await queue.enqueueQuickStart("B");
      await db.user.update({ where: { id: "B" }, data: { bannedAt: null } });
      const match = await queue.enqueueQuickStart("C");
      assert(match.status === "matched", "first captain still waiting");
      await queue.confirmQuickStartSeat("C", match.room.id);
      for (const id of ["A", "B", "C"]) await queue.cancelQuickStart(id);
      await db.room.delete({ where: { id: match.room.id } });
      assertEqual(barred.status, "idle", "revoked entrant leaves the queue");
      assertEqual(match.room.host.id, "A", "earlier waiter is host");
      assertEqual(match.room.memberCount, 2, "two active accounts");
    });
    await test("a banned waiting captain cannot host the next match", async () => {
      await queue.enqueueQuickStart("A");
      await db.user.update({
        where: { id: "A" },
        data: { bannedAt: new Date() },
      });
      const result = await queue.enqueueQuickStart("B");
      await db.user.update({ where: { id: "A" }, data: { bannedAt: null } });
      await queue.cancelQuickStart("A");
      await queue.cancelQuickStart("B");
      if (result.status === "matched")
        await db.room.delete({ where: { id: result.room.id } });
      assertEqual(result.status, "waiting", "a revoked seat cannot host");
    });
    await test("a chartered Fleet is skipped, a past charter leaves the new voyage eligible", async () => {
      const harbor = await createRoom("fleet", 2);
      await db.fleetVoyage.create({
        data: { roomId: harbor.id, voyageEpoch: 0 },
      });
      const waiting = await queue.enqueueQuickStart("E");
      await db.room.update({
        where: { id: harbor.id },
        data: { voyageEpoch: 1 },
      });
      const joined = await queue.pollQuickStart("E");
      await queue.cancelQuickStart("E");
      await db.room.delete({ where: { id: harbor.id } });
      assertEqual(
        waiting.status,
        "waiting",
        "fleet receives no Quick Start captain",
      );
      assert(
        joined.status === "matched" && joined.room.id === harbor.id,
        "new voyage can match",
      );
    });
    await test("the oldest of the fullest is considered even with 50 newer public rooms", async () => {
      const oldest = await createRoom("oldest", 3, new Date(0));
      for (let i = 0; i < 50; i++) await createRoom(`other${i}`, 1);
      const result = await queue.enqueueQuickStart("E");
      assert(result.status === "matched", "matched the open room");
      assertEqual(
        result.room.id,
        oldest.id,
        "best eligible room across the whole lobby",
      );
    });
    await test("a direct join taking seat four invalidates a pending queue seat", async () => {
      const last = await createRoom("last", 3);
      await joinRoom("D", last);
      const raced = await joinRoom("E", last, { quickStart: true });
      assert(!raced.ok, "no fifth seat through Quick Start");
      assertEqual(
        await db.roomMember.count({ where: { roomId: last.id } }),
        4,
        "unchanged roster",
      );
    });
    return summary();
  } finally {
    await db.$disconnect();
    rmSync(folder, { recursive: true, force: true });
  }
}
