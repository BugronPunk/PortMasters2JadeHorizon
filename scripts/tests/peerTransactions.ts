// Run only inside integration.records, after the throwaway database is live.
import { deepStrictEqual } from "node:assert";
import { EventEmitter } from "node:events";
import { mock } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInitialGameState } from "../../src/lib/game/types";
import { useHarborTrade } from "../../src/lib/useHarborTrade";
import { replayPayments } from "../../src/server/realtime/payments";
import { assert, assertEqual, suite, test } from "./e2e/harness";
import type { PublicUser } from "../../src/lib/publicUser";
import { db } from "../../src/lib/db";
import { leaveRoomForUser } from "../../src/lib/rooms";
import { createAidBoard } from "../../src/server/realtime/aid";
import { createBarterBoard } from "../../src/server/realtime/barter";
import * as loans from "../../src/server/realtime/loans";
import { registerVentureHandlers } from "../../src/server/realtime/ventures";
import {
  createRealtimeShared,
  type RoomSocketTools,
  type Checkpoint,
  type StatusCache,
} from "../../src/server/realtime/context";

export async function peerTransactions(crew: PublicUser[]) {
  suite("four captains trading in a live voyage");
  const [a, b, c, d] = crew;
  const room = await db.room.create({
    data: {
      code: "PEER",
      name: "Exchange",
      hostId: a.id,
      started: true,
      currentPhase: "barter",
      members: { create: crew.map(({ id }) => ({ userId: id })) },
    },
  });
  const roomId = room.id;
  const cp: Checkpoint = {
    phase: "barter",
    round: 1,
    readyUserIds: new Set(),
    advancing: false,
    voyageEpoch: 0,
    solo: false,
  };
  const checkpoints = new Map([[roomId, cp]]);
  const statuses: StatusCache = new Map([[roomId, new Map()]]);
  function status(user: PublicUser, phase: string) {
    statuses.get(roomId)!.set(user.id, {
      roomId,
      user,
      phase,
      round: 1,
      phaseLabel: phase,
      gameOver: phase === "bankruptcy",
      outcome: null,
      gold: 100,
      reputation: 0,
      shipLevel: 0,
      at: 0,
    });
  }
  const events: { to: string; event: string; data: Record<string, unknown> }[] =
    [];
  const io = {
    to: (to: string) => ({
      emit: (event: string, data: object) =>
        events.push({ to, event, data: data as Record<string, unknown> }),
    }),
  };
  const shared = createRealtimeShared(io as never);
  const board = createBarterBoard(shared, checkpoints, statuses);
  const aid = createAidBoard(shared, checkpoints, statuses);
  const handlers = new Map<string, (payload: object) => Promise<void> | void>();
  for (const user of crew) {
    const s = { user, userId: user.id, roomId, authed: true };
    status(user, "barter");
    shared.sockets.set(user.id, s);
    shared.userSockets.set(user.id, new Set([user.id]));
    const tools = {
      requireRoomSocket: async () => ({ s, roomId }),
      safeOn: (event, handler) => handlers.set(user.id + event, handler),
      socket: { id: user.id, ...io.to(user.id) },
    } as unknown as RoomSocketTools;
    board.registerBarterHandlers(tools);
    aid.registerAidHandlers(tools);
    loans.registerLoanHandlers(shared, tools, statuses, checkpoints);
    registerVentureHandlers(shared, tools, statuses);
  }
  const send = (u: PublicUser, event: string, payload: object) =>
    handlers.get(u.id + event)!({
      roomId,
      round: cp.round,
      voyageEpoch: 0,
      ...payload,
    });
  const heard = (u: PublicUser, event: string) =>
    events.filter((e) => e.to === u.id && e.event === event).map((e) => e.data);
  // Pause a room action after its socket check. REST leave commits the
  // seat deletion independently, then queues loan cleanup on the same lock.
  async function leaveWhileQueued(
    user: PublicUser,
    action: () => Promise<void> | void,
  ) {
    const socket = shared.sockets.get(user.id)!;
    const seat = await db.roomMember.findUniqueOrThrow({
      where: { userId_roomId: { roomId, userId: user.id } },
    });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const blocked = shared.withRoomLock(roomId, () => gate);
    const queued = action();
    await new Promise<void>((resolve) => setImmediate(resolve));
    try {
      await leaveRoomForUser(user.id, roomId);
      socket.roomId = null;
      statuses.get(roomId)!.delete(user.id);
      board.removeUserBarterOffers(roomId, user.id);
      aid.removeUserAidRequest(roomId, user.id);
      const cleanup = loans.resolveBorrowerDeparture(
        shared,
        roomId,
        user.id,
        statuses,
      );
      release();
      await Promise.all([blocked, queued, cleanup]);
    } finally {
      release();
      // Restore the fixture between independent departure cases.
      await db.roomMember.create({ data: seat });
      socket.roomId = roomId;
      status(user, cp.phase);
    }
  }
  const swap = {
    offerItem: "Hemp",
    offerAmount: 1,
    requestItem: "Gold",
    requestAmount: 2,
  };
  await test("barter closes on advance, even before the next heartbeat", async () => {
    await send(a, "barter:post", swap);
    const offer = heard(a, "barter:posted")[0].offer as { id: string };
    cp.closed = true;
    await send(b, "barter:accept", { offerId: offer.id });
    await send(c, "barter:post", swap);
    cp.closed = false;
    assertEqual(heard(b, "barter:fulfilled").length, 0, "no late trade");
    assertEqual(heard(c, "barter:posted").length, 0, "no late escrow");
  });
  await test("direct offers stay private and a departed target frees the poster's escrow", async () => {
    board.clearBarter(roomId);
    events.length = 0;
    await send(a, "barter:post", { ...swap, targetUserId: b.id });
    const offer = heard(a, "barter:posted")[0].offer as { id: string };
    assertEqual(
      (heard(c, "barter:update")[0].offers as unknown[]).length,
      0,
      "private",
    );
    await send(c, "barter:accept", { offerId: offer.id });
    assertEqual(heard(c, "barter:fulfilled").length, 0, "third party refused");
    board.removeUserBarterOffers(roomId, b.id);
    assertEqual(heard(a, "barter:canceled").length, 1, "refunded once");
    for (const event of ["barter:posted", "barter:update", "barter:canceled"]) {
      const packet = heard(a, event)[0];
      assertEqual(packet.voyageEpoch, 0, event + " voyage");
      assertEqual(packet.round, 1, event + " round");
    }
    await send(b, "barter:accept", { offerId: offer.id });
    assertEqual(heard(b, "barter:fulfilled").length, 0, "expired");
  });
  await test("accepted barter survives restart and cannot be refunded by an early phase advance", async () => {
    board.clearBarter(roomId);
    events.length = 0;
    await send(a, "barter:post", swap);
    const offer = heard(a, "barter:posted")[0].offer as { id: string };
    await send(b, "barter:accept", { offerId: offer.id });
    const { createPhaseSync } =
      await import("../../src/server/realtime/phases");
    const { replayPayments, acknowledgePayments } =
      await import("../../src/server/realtime/payments");
    const { createInitialGameState } = await import("../../src/lib/game/types");
    const { acceptBarterOffer, settleBarterTrade } =
      await import("../../src/lib/game/engine/barter");
    const restart = createRealtimeShared(io as never);
    const sync = createPhaseSync(restart, statuses);
    const checkpoint = await sync.getCheckpoint(roomId);
    for (const captain of crew) checkpoint.readyUserIds.add(captain.id);
    events.length = 0;
    await sync.maybeAdvance(roomId, checkpoint);
    assertEqual(
      events.filter((e) => e.event === "phase:advance").length,
      0,
      "wait for the transfers",
    );
    const seller = createInitialGameState();
    const buyer = createInitialGameState();
    seller.phase = buyer.phase = "barter";
    seller.money = buyer.money = 10;
    seller.inventory.Hemp = 1;
    buyer.inventory.Hemp = 0;
    for (const [user, game] of [
      [a, seller],
      [b, buyer],
    ] as const) {
      const seat = await db.roomMember.findUniqueOrThrow({
        where: { userId_roomId: { userId: user.id, roomId } },
      });
      for (let retry = 0; retry < 2; retry++) {
        replayPayments(io.to(user.id), seat.pendingPayments, []);
        const data = heard(user, "barter:fulfilled")[retry];
        assertEqual(
          (data.offer as { id: string }).id,
          offer.id,
          "same offer after restart",
        );
        if (user === a)
          settleBarterTrade(game, "Gold", 2, [], null, offer.id, swap);
        else acceptBarterOffer(game, "Gold", 2, "Hemp", 1, [], null, offer.id);
      }
      await db.$transaction(async (tx) => {
        await tx.gameState.create({
          data: { roomId, userId: user.id, data: JSON.stringify(game) },
        });
        await acknowledgePayments(tx, seat, game.tradeReceipts);
      });
      await sync.maybeAdvance(roomId, checkpoint);
      assertEqual(
        events.filter((e) => e.event === "phase:advance").length,
        user === a ? 0 : 1,
        "advance only after both receipts",
      );
    }
    assertEqual(seller.inventory.Hemp, 0, "recovered unsaved escrow");
    assertEqual(buyer.inventory.Hemp, 1, "one sold item");
    assertEqual(seller.money, 12, "seller paid once");
    assertEqual(buyer.money, 8, "buyer charged once");
    await db.gameState.deleteMany({ where: { roomId } });
    await db.room.update({
      where: { id: roomId },
      data: { lastAdvance: null },
    });
  });
  await test("another harbor cannot swallow or see this harbor's payment", async () => {
    events.length = 0;
    const socket = shared.sockets.get(a.id)!;
    socket.roomId = "another-room";
    shared.emitOrQueueToUser(a.id, roomId, "aid:repaid", {
      roomId,
      amount: 23,
    });
    socket.roomId = roomId;
    assertEqual(heard(a, "aid:repaid").length, 0, "no cross-room payment");
    shared.flushPendingDeliveries(a.id, roomId);
    shared.flushPendingDeliveries(a.id, roomId);
    assertEqual(heard(a, "aid:repaid").length, 1, "replayed once");
  });
  await test("an unavailable owner cannot sell, two live takers cannot win the same offer", async () => {
    board.clearBarter(roomId);
    events.length = 0;
    await send(a, "barter:post", swap);
    const offer = heard(a, "barter:posted")[0].offer as { id: string };
    shared.sockets.get(a.id)!.roomId = null;
    await send(b, "barter:accept", { offerId: offer.id });
    shared.sockets.get(a.id)!.roomId = roomId;
    assertEqual(heard(b, "barter:fulfilled").length, 0, "owner offline");
    await Promise.all(
      [c, d].map((u) => send(u, "barter:accept", { offerId: offer.id })),
    );
    assertEqual(
      heard(c, "barter:fulfilled").length + heard(d, "barter:fulfilled").length,
      1,
      "one winner",
    );
    assertEqual(heard(a, "barter:fulfilled").length, 1, "one seller credit");
  });
  await test("a rejoining seller must load escrow before a buyer can close the offer", async () => {
    board.clearBarter(roomId);
    events.length = 0;
    await send(a, "barter:post", swap);
    const offer = heard(a, "barter:posted")[0].offer as { id: string };
    statuses.get(roomId)!.delete(a.id);
    const seller = shared.sockets.get(a.id)!;
    seller.awaitingStatus = true;
    await send(b, "barter:accept", { offerId: offer.id });
    const early = heard(a, "barter:fulfilled").length;
    seller.awaitingStatus = false;
    status(a, "barter");
    assertEqual(early, 0, "don't settle on a blank hold");
    await send(b, "barter:accept", { offerId: offer.id });
    assertEqual(
      heard(a, "barter:fulfilled").length,
      1,
      "seller paid after load",
    );
    assertEqual(
      heard(b, "barter:fulfilled").length,
      1,
      "buyer charged after load",
    );
  });
  await test("a reserved barter loses a departed seller or direct buyer but keeps a public offer", async () => {
    for (const [leaving, direct] of [
      [c, false],
      [d, true],
      [d, false],
    ] as const) {
      board.clearBarter(roomId);
      events.length = 0;
      await send(c, "barter:post", {
        ...swap,
        targetUserId: direct ? d.id : undefined,
      });
      const offer = heard(c, "barter:posted")[0].offer as { id: string };
      await leaveWhileQueued(leaving, () =>
        send(d, "barter:accept", { offerId: offer.id }),
      );
      await send(c, "barter:state:request", {});
      const open = (heard(c, "barter:update").at(-1)!.offers as unknown[])
        .length;
      assertEqual(
        open,
        leaving === d && !direct ? 1 : 0,
        "only a live public offer returns",
      );
      assertEqual(
        heard(c, "barter:canceled").length,
        direct ? 1 : 0,
        "direct escrow released",
      );
      assertEqual(
        heard(d, "barter:accept:fail").length,
        1,
        "buyer receives refusal",
      );
      assertEqual(
        events.some((e) => e.event === "barter:fulfilled"),
        false,
        "no live transfer",
      );
      assertEqual(
        await db.roomMember.count({
          where: { roomId, pendingPayments: { contains: offer.id } },
        }),
        0,
        "no saved transfer",
      );
    }
  });
  for (const item of ["Gold", "Tea"]) {
    await test(`two accepted offers cannot both spend the last ${item}`, async () => {
      await resetPurses(1);
      board.clearBarter(roomId);
      events.length = 0;
      const ids: string[] = [];
      for (const seller of [a, c]) {
        await send(seller, "barter:post", {
          ...swap,
          requestItem: item,
          requestAmount: 1,
        });
        ids.push(
          (heard(seller, "barter:posted")[0].offer as { id: string }).id,
        );
      }
      for (const u of crew) {
        const game = createInitialGameState();
        game.phase = "barter";
        game.money = game.inventory.Tea = 1;
        // One seller has already saved escrow. The other's offer is still
        // between its acknowledgement and the first autosave.
        game.inventory.Hemp = u === c ? 1 : 0;
        if (u === a)
          game.barterEscrow = [{ id: ids[0], item: "Hemp", amount: 1 }];
        await db.gameState.update({
          where: { userId_roomId: { userId: u.id, roomId } },
          data: { data: JSON.stringify(game) },
        });
      }
      for (const offerId of ids) await send(b, "barter:accept", { offerId });
      assertEqual(
        heard(b, "barter:fulfilled").length,
        1,
        "only one unit to give",
      );
      assertEqual(
        heard(c, "barter:fulfilled").length,
        0,
        "seller not credited early",
      );
      assertEqual(
        heard(b, "barter:accept:fail").length,
        1,
        "the buyer learns why",
      );
      await send(d, "barter:accept", { offerId: ids[1] });
      assertEqual(
        heard(c, "barter:fulfilled").length,
        1,
        "second offer remains open",
      );
      assertEqual(heard(d, "barter:fulfilled").length, 1, "other captain pays");
    });
  }
  await test("aid cannot open outside settlement or from a previous round or voyage", async () => {
    events.length = 0;
    await send(a, "aid:post", { amount: 10 });
    cp.phase = "3";
    for (const u of crew) status(u, "3");
    await send(a, "aid:post", { amount: 10, round: 0 });
    await send(a, "aid:post", { amount: 10, voyageEpoch: 1 });
    assertEqual(
      events.filter((e) => e.event === "aid:update").length,
      0,
      "rejected requests",
    );
  });
  await test("an old cancellation cannot remove a fresh aid request", async () => {
    events.length = 0;
    await send(b, "aid:post", { amount: 25 });
    await send(b, "aid:cancel", { round: 0 });
    await send(b, "aid:cancel", { voyageEpoch: 1 });
    await send(a, "aid:state:request", {});
    const board = heard(a, "aid:update").at(-1)!;
    assertEqual((board.requests as unknown[]).length, 1, "still open");
    assertEqual(board.round, 1, "request round");
    assertEqual(board.voyageEpoch, 0, "request voyage");
    await send(b, "aid:cancel", {});
    await send(a, "aid:state:request", {});
    const cleared = heard(a, "aid:update").at(-1)!;
    assertEqual((cleared.requests as unknown[]).length, 0, "cancelled");
  });
  // Cases share the same sockets and seats. Give each independent scenario
  // fresh balances so a previous case's unacknowledged debits stay isolated.
  async function resetPurses(money = 100) {
    const where = { roomId };
    const state = createInitialGameState();
    state.phase = 3;
    state.money = money;
    const data = JSON.stringify(state);
    await db.$transaction([
      db.roomMember.updateMany({ where, data: { pendingPayments: null } }),
      db.loan.deleteMany({ where }),
      db.gameState.deleteMany({ where }),
      db.gameState.createMany({
        data: crew.map(({ id }) => ({ roomId, userId: id, data })),
      }),
    ]);
  }
  async function lend() {
    await resetPurses();
    aid.clearAid(roomId);
    events.length = 0;
    await send(b, "aid:post", { amount: 40 });
    const request = events.find((e) => e.event === "aid:update")!.data
      .requests as { id: string }[];
    await Promise.all(
      [a, a].map((u) => send(u, "aid:help", { requestId: request[0].id })),
    );
    assertEqual(heard(b, "aid:granted").length, 1, "one borrower credit");
    assertEqual(heard(a, "aid:granted").length, 1, "one lender debit");
    await send(a, "loans:state:request", {});
    assertEqual(heard(a, "loans:update")[0].voyageEpoch, 0, "loan voyage");
    return request[0].id;
  }
  await test("an unpaid pledge reserves Gold without closing another captain's aid request", async () => {
    const debtId = await lend();
    await send(c, "backing:offer", { debtId, amount: 30 });
    assertEqual(heard(c, "backing:accepted").length, 1, "30 reserved");
    await send(d, "aid:post", { amount: 71 });
    const request = async () => {
      await send(c, "aid:state:request", {});
      const { requests } = heard(c, "aid:update").at(-1)!;
      return (requests as { id: string }[])[0]?.id;
    };
    const requestId = await request();
    assert(!!requestId, "request posted");
    await send(c, "aid:help", { requestId });
    assertEqual(heard(c, "aid:help:fail").length, 1, "one Gold short");
    assertEqual(await request(), requestId, "remains available");
    await send(b, "aid:help", { requestId });
    assertEqual(heard(d, "aid:granted").length, 1, "another captain funded it");
    assertEqual(await request(), undefined, "request now closed");
  });
  await test("a loan, bequest and backing survive replay only in their own voyage", async () => {
    const debtId = await lend();
    await send(c, "backing:offer", { debtId, amount: 20 });
    status(a, "bankruptcy");
    await send(a, "loan:redirect", { debtId, targetUserId: d.id });
    await send(b, "aid:repay", { debtId, lenderId: a.id, amount: 25 });
    status(a, "3");
    assertEqual(heard(b, "aid:repay:ack")[0].voyageEpoch, 0, "ack voyage");
    // Replay actual packets to the mounted trade listeners, including the
    // interval after restart while React still has the old subscriptions.
    function replay(
      user: PublicUser,
      subscribed: number,
      current: number,
      queued?: string,
    ) {
      const socket = new EventEmitter();
      const game = createInitialGameState(0, 1, subscribed);
      let active = game;
      function Captain() {
        useHarborTrade({
          socket: socket as never,
          roomId,
          myUserId: user.id,
          game,
          saved: true,
          act: (fn) => fn(active, []),
          pushNews: () => {},
        });
        return null;
      }
      const effects: React.EffectCallback[] = [];
      const hook = mock.method(React, "useEffect", (fn: React.EffectCallback) =>
        effects.push(fn),
      );
      try {
        renderToStaticMarkup(React.createElement(Captain));
        const cleanup = effects.map((effect) => effect());
        if (current !== subscribed)
          active = createInitialGameState(0, 1, current);
        for (let i = 0; i < 2; i++) {
          if (queued) replayPayments(socket, queued, [], current);
          else
            for (const { to, event, data } of events)
              if (to === user.id) socket.emit(event, data);
        }
        for (const off of cleanup) if (off) off();
        return active;
      } finally {
        hook.mock.restore();
      }
    }
    const same = crew.map((user) => replay(user, 0, 0));
    // These are inbound messages only. The borrower's 25 Gold debit
    // happens locally before aid:repay and is not a socket receipt.
    deepStrictEqual(
      same.map((g) => g.money),
      [75, 140, 85, 125],
    );
    deepStrictEqual(
      same.map((g) => g.tradeReceipts?.length),
      [3, 1, 2, 1],
    );
    const fresh = createInitialGameState(0, 1, 1);
    for (const [i, user] of crew.entries()) {
      deepStrictEqual(replay(user, 1, 1), fresh, "old packet after restart");
      deepStrictEqual(
        replay(user, 0, 1),
        fresh,
        "old subscription during restart",
      );
      const seat = await db.roomMember.findUniqueOrThrow({
        where: { userId_roomId: { roomId, userId: user.id } },
      });
      const pending: { payload: Record<string, unknown> }[] = JSON.parse(
        seat.pendingPayments!,
      );
      const matching = pending.filter(
        (p) => p.payload.requestId === debtId || p.payload.debtId === debtId,
      );
      const queued = JSON.stringify(matching);
      deepStrictEqual(replay(user, 0, 0, queued), same[i], "durable replay");
      deepStrictEqual(replay(user, 1, 1, queued), fresh, "source epoch wins");
      for (const p of matching) delete p.payload.voyageEpoch;
      deepStrictEqual(
        replay(user, 0, 0, JSON.stringify(matching)),
        same[i],
        "legacy receipts inherit the seat snapshot's voyage",
      );
    }
  });
  await test("a repayment must match the lender and cannot exceed the debt", async () => {
    const debtId = await lend();
    await send(b, "aid:repay", { lenderId: d.id, debtId, amount: 40 });
    await send(b, "aid:repay", { lenderId: a.id, debtId, amount: 41 });
    assertEqual(heard(a, "aid:repaid").length, 0, "no payment");
    assert(
      !!(await db.loan.findUnique({ where: { id: debtId } })),
      "debt still open",
    );
  });
  await test("a paid loan and pledge survive restart, a dropped replay and a payment before hydration", async () => {
    const debtId = await lend();
    await send(c, "backing:offer", { debtId, amount: 30 });
    await send(b, "aid:repay", { debtId, lenderId: a.id, amount: 40 });
    const member = (userId: string) =>
      db.roomMember.findUniqueOrThrow({
        where: { userId_roomId: { roomId, userId } },
      });
    const lender = await member(a.id),
      backer = await member(c.id);
    assert(
      !!lender.pendingPayments && !!backer.pendingPayments,
      "closed loan persisted both payments",
    );
    const { replayPayments, acknowledgePayments } =
      await import("../../src/server/realtime/payments");
    const { reducer } = await import("../../src/lib/useGameSession");
    const { createInitialGameState } = await import("../../src/lib/game/types");
    const { receiveRepayment } = await import("../../src/lib/game/engine/aid");
    const initial = createInitialGameState();
    initial.money = 60;
    initial.loansGiven = [
      {
        id: debtId,
        counterpartyId: b.id,
        counterpartyName: b.displayName,
        amount: 40,
      },
    ];
    initial.tradeReceipts = [`loan:${debtId}`];
    const apply = {
      type: "APPLY" as const,
      fn: (g, l) => receiveRepayment(g, debtId, 40, b.displayName, l),
    };
    let state = reducer(
      {
        game: createInitialGameState(),
        logs: [],
        newLines: [],
        loaded: false,
        saving: false,
        lastSavedAt: null,
      },
      apply,
    );
    state = reducer(state, { type: "INIT", game: initial, logs: [] });
    assertEqual(
      state.game.money,
      60,
      "the pre-hydration event alone did not survive INIT",
    );
    events.length = 0;
    const afterRestart = createRealtimeShared(io as never);
    const replay = () =>
      replayPayments(
        io.to(a.id),
        lender.pendingPayments,
        state.game.tradeReceipts,
      );
    replay(); // lost
    events.length = 0;
    replay();
    assertEqual(
      heard(a, "aid:repaid").filter((p) => p.debtId === debtId).length,
      1,
      "retry after restart",
    );
    assertEqual(
      heard(a, "aid:granted").filter((p) => p.requestId === debtId).length,
      0,
      "no second debit",
    );
    state = reducer(state, apply);
    state = reducer(state, apply);
    assertEqual(state.game.money, 100, "only one credit");
    assertEqual(state.game.loansGiven.length, 0, "closed on the save");
    events.length = 0;
    replay();
    assertEqual(
      heard(a, "aid:repaid").filter((p) => p.debtId === debtId).length,
      0,
      "uncommitted receipt suppressed",
    );
    replayPayments(afterRestart.io.to(c.id), backer.pendingPayments, [
      `pledge:${debtId}`,
    ]);
    assertEqual(
      heard(c, "backing:resolved").find((p) => p.debtId === debtId)
        ?.refundAmount,
      30,
      "backer's own refund survives",
    );
    await db
      .$transaction(async (tx) => {
        await acknowledgePayments(tx, lender, state.game.tradeReceipts);
        throw new Error("interrupted save");
      })
      .catch((error) =>
        assertEqual(error.message, "interrupted save", "rollback"),
      );
    assertEqual(
      (await member(a.id)).pendingPayments,
      lender.pendingPayments,
      "interruption kept payment",
    );
    await db.$transaction(async (tx) => {
      await tx.gameState.update({
        where: { userId_roomId: { roomId, userId: a.id } },
        data: { data: JSON.stringify(state.game) },
      });
      await acknowledgePayments(tx, lender, state.game.tradeReceipts);
    });
    assert(
      !(await member(a.id)).pendingPayments?.includes(debtId),
      "durable receipt pruned only the lender",
    );
    assert(
      !!(await member(c.id)).pendingPayments?.includes(debtId),
      "backer's receipt remains pending",
    );
  });
  await test("a total default closes the lender's ledger and calls just one backing", async () => {
    const debtId = await lend();
    await Promise.all(
      [c, d].map((u) => send(u, "backing:offer", { debtId, amount: 20 })),
    );
    for (let i = 0; i < 2; i++)
      await send(b, "aid:repay", { lenderId: a.id, debtId, amount: 0 });
    assertEqual(heard(a, "backing:covered").length, 1, "one call");
    assertEqual(heard(a, "backing:covered")[0].amount, 20, "only the pledge");
    assertEqual(heard(a, "aid:repaid").length, 1, "closed once");
    assertEqual(heard(a, "aid:repaid")[0].amount, 0, "no borrower cash");
    assertEqual(
      heard(b, "aid:repay:ack").length,
      2,
      "a lost acknowledgement can be retried",
    );
  });
  await test("a departed borrower defaults even if a lobby socket remains open", async () => {
    const debtId = await lend();
    await send(c, "backing:offer", { debtId, amount: 25 });
    shared.sockets.get(b.id)!.roomId = null;
    await loans.resolveBorrowerDeparture(shared, roomId, b.id);
    shared.sockets.get(b.id)!.roomId = roomId;
    assertEqual(heard(a, "backing:covered")[0].amount, 25, "called pledge");
    assertEqual(heard(c, "backing:resolved")[0].refundAmount, 0, "no refund");
    assert(
      !(await db.loan.findUnique({ where: { id: debtId } })),
      "loan removed",
    );
  });
  await test("only a bankrupt lender may redirect, and only to a live third party", async () => {
    shared.sockets.get(b.id)!.roomId = roomId;
    const debtId = await lend();
    const redirect = (user: PublicUser) =>
      send(a, "loan:redirect", { debtId, targetUserId: user.id });
    const recipient = async () =>
      (await db.loan.findUniqueOrThrow({ where: { id: debtId } }))
        .redirectToUserId;
    await redirect(c);
    assertEqual(await recipient(), null, "lender still sailing");
    status(a, "bankruptcy");
    status(d, "bankruptcy");
    for (const u of [a, b, d]) await redirect(u);
    assertEqual(await recipient(), null, "ineligible recipients");
    await redirect(c);
    assertEqual(await recipient(), c.id, "active captain");
    await send(a, "loan:redirect", { debtId, targetUserId: "" });
    assertEqual(await recipient(), null, "original lender restored");
    await redirect(c);
    await send(b, "aid:repay", { lenderId: a.id, debtId, amount: 40 });
    assertEqual(heard(c, "aid:repaid")[0].amount, 40, "routed once");
    assertEqual(heard(a, "aid:repaid").length, 0, "no lender credit");
    assertEqual(heard(a, "aid:redirected").length, 1, "lender ledger closed");
  });
  await test("a queued repayment returns to its lender if the bequest recipient leaves", async () => {
    for (const user of crew) status(user, "3");
    const debtId = await lend();
    status(a, "bankruptcy");
    await send(a, "loan:redirect", { debtId, targetUserId: c.id });
    assertEqual(
      (await db.loan.findUniqueOrThrow({ where: { id: debtId } }))
        .redirectToUserId,
      c.id,
      "live bequest",
    );
    await leaveWhileQueued(c, () =>
      send(b, "aid:repay", { debtId, lenderId: a.id, amount: 40 }),
    );
    assertEqual(heard(a, "aid:redirected").length, 0, "no phantom recipient");
    assertEqual(
      heard(a, "aid:repaid")[0]?.amount,
      40,
      "lender receives all Gold",
    );
    const seat = await db.roomMember.findUniqueOrThrow({
      where: { userId_roomId: { userId: a.id, roomId } },
    });
    events.length = 0;
    const { replayPayments } =
      await import("../../src/server/realtime/payments");
    replayPayments(io.to(a.id), seat.pendingPayments, []);
    assertEqual(
      heard(a, "aid:repaid").filter((p) => p.debtId === debtId).length,
      1,
      "saved fallback",
    );
  });
  await test("a departing backer cannot create coverage without a debit", async () => {
    for (const user of crew) status(user, "3");
    const debtId = await lend();
    await leaveWhileQueued(c, () =>
      send(c, "backing:offer", { debtId, amount: 20 }),
    );
    await send(b, "aid:repay", { debtId, lenderId: a.id, amount: 0 });
    assertEqual(heard(a, "backing:covered").length, 0, "no unfunded coverage");
    assertEqual(heard(c, "backing:fail").length, 1, "rejected");
  });
  await test("a stale online check cannot open a loan after its lender's seat is deleted", async () => {
    let created = false;
    await leaveWhileQueued(c, async () => {
      created = await loans.createLoan(
        shared,
        roomId,
        {
          requestId: "left-before-loan",
          borrowerId: b.id,
          borrowerName: b.displayName,
          helperId: c.id,
          helperName: c.displayName,
          amount: 20,
          round: 1,
        },
        () => true,
      );
    });
    assertEqual(created, false, "no grant without its lender");
    assertEqual(
      await db.roomMember.count({
        where: { roomId, pendingPayments: { contains: "left-before-loan" } },
      }),
      0,
      "no one-sided payment",
    );
  });
  await test("a venture never rounds or coerces a captain's commitment", async () => {
    events.length = 0;
    for (const post of [
      { targetGold: 150.5, deadlineRound: 3 },
      { targetGold: 150, deadlineRound: 3.5 },
      { targetGold: "150", deadlineRound: 3 },
    ])
      await send(b, "venture:post", post);
    const accepted = await db.convoyVenture.deleteMany({ where: { roomId } });
    assertEqual(accepted.count, 0, "invalid posts were rejected");
    await send(b, "venture:post", { targetGold: 150, deadlineRound: 3 });
    const venture = await db.convoyVenture.findFirstOrThrow({
      where: { roomId },
    });
    for (const amount of [5.5, "5", true, Number.MAX_SAFE_INTEGER + 1])
      await send(b, "venture:contribute", { ventureId: venture.id, amount });
    const saved = await db.convoyVenture.delete({ where: { id: venture.id } });
    assertEqual(saved.contributions, "{}", "no stake");
    assertEqual(heard(b, "venture:contributed").length, 0, "no debit");
    assertEqual(heard(b, "venture:error").length, 7, "each attempt refused");
  });
  await test("a queued venture post is refused once the poster leaves", async () => {
    events.length = 0;
    await leaveWhileQueued(c, () =>
      send(c, "venture:post", { targetGold: 150, deadlineRound: 3 }),
    );
    const posted = await db.convoyVenture.findMany({
      where: { roomId, posterId: c.id },
    });
    await db.convoyVenture.deleteMany({ where: { roomId, posterId: c.id } });
    assertEqual(posted.length, 0, "no orphaned venture");
    assertEqual(heard(c, "venture:error").length, 1, "rejected");
  });
  await test("a departing contributor cannot fill a venture or consume the harbor's chance", async () => {
    events.length = 0;
    await send(a, "venture:post", { targetGold: 150, deadlineRound: 3 });
    const venture = await db.convoyVenture.findFirstOrThrow({
      where: { roomId },
    });
    const stake = { ventureId: venture.id, amount: 75 };
    await send(d, "venture:contribute", stake);
    await leaveWhileQueued(c, () => send(c, "venture:contribute", stake));
    const saved = await db.convoyVenture.findUniqueOrThrow({
      where: { id: venture.id },
    });
    await db.convoyVenture.delete({ where: { id: venture.id } });
    assertEqual(saved.status, "open", "the chance is still available");
    assertEqual(
      Object.keys(JSON.parse(saved.contributions)).join(),
      d.id,
      "original contributor only",
    );
    assertEqual(heard(c, "venture:error").length, 1, "rejected");
    assertEqual(
      events.some((e) => e.event === "venture:settled"),
      false,
      "no payout",
    );
  });
  await test("two simultaneous venture fills pay one winner and refund the competing stake", async () => {
    await resetPurses(152);
    for (const u of crew) status(u, "3");
    for (const u of [a, b])
      await send(u, "venture:post", { targetGold: 151, deadlineRound: 3 });
    const open = await db.convoyVenture.findMany({ where: { roomId } });
    assertEqual(open.length, 2, "two candidate ventures");
    for (const v of open)
      await send(a, "venture:contribute", { ventureId: v.id, amount: 100 });
    await Promise.all(
      open.map((v) =>
        send(b, "venture:contribute", { ventureId: v.id, amount: 100 }),
      ),
    );
    const rows = await db.convoyVenture.findMany({ where: { roomId } });
    assertEqual(rows.filter((r) => r.status === "filled").length, 1, "one win");
    assertEqual(
      rows.filter((r) => r.status === "destroyed").length,
      1,
      "one cancellation",
    );
    const accepted = heard(b, "venture:contributed");
    assertEqual(accepted.length, 1, "second stake never charged");
    assertEqual(accepted[0].accepted, 75, "odd target, 76 already backed");
    const { replayPayments } =
      await import("../../src/server/realtime/payments");
    const seat = await db.roomMember.findUniqueOrThrow({
      where: { userId_roomId: { userId: a.id, roomId } },
    });
    events.length = 0;
    replayPayments(io.to(a.id), seat.pendingPayments, []);
    assertEqual(
      heard(a, "venture:contributed").length,
      2,
      "two debits survived",
    );
    const payouts = heard(a, "venture:settled").map(
      (p) => (p.settlements as { amount: number }[])[0].amount,
    );
    assertEqual(
      payouts.sort((a, b) => a - b).join(","),
      "76,114",
      "cancelled and filled both survived",
    );
  });
  await test("an early close includes the last venture refund in the voyage record and standings exactly once", async () => {
    const { maybeConcludeVoyage } =
      await import("../../src/server/realtime/conclusion");
    const closing = await db.room.create({
      data: {
        code: "CLOSING",
        name: "Early close",
        hostId: a.id,
        started: true,
        currentRound: 4,
        currentPhase: "3",
        members: { create: [{ userId: a.id }, { userId: b.id }] },
      },
    });
    const venture = await db.convoyVenture.create({
      data: {
        roomId: closing.id,
        voyageEpoch: 0,
        posterId: a.id,
        posterName: a.displayName,
        targetGold: 200,
        deadlineRound: 5,
        contributions: JSON.stringify({
          [a.id]: { name: a.displayName, amount: 20 },
        }),
      },
    });
    const end = new Map([
      [
        closing.id,
        new Map(
          [a, b].map((u) => [
            u.id,
            {
              ...statuses.get(roomId)!.get(u.id)!,
              roomId: closing.id,
              round: 4,
              gameOver: true,
              phase: "bankruptcy",
              gold: 0,
            },
          ]),
        ),
      ],
    ]);
    for (let i = 0; i < 2; i++)
      await maybeConcludeVoyage(shared, closing.id, end, new Map(), new Set());
    const record = await db.voyageRecord.findFirstOrThrow({
      where: { roomId: closing.id, userId: a.id },
    });
    const result = await db.room.findUniqueOrThrow({
      where: { id: closing.id },
    });
    const standing = JSON.parse(result.finalStandings!).find(
      (row) => row.userId === a.id,
    );
    assertEqual(
      (await db.convoyVenture.findUniqueOrThrow({ where: { id: venture.id } }))
        .status,
      "failed",
      "resolved",
    );
    assertEqual(record.gold, 10, "half stake in the record");
    assertEqual(standing.gold, 10, "half stake in the standings");
    const seat = await db.roomMember.findUniqueOrThrow({
      where: { userId_roomId: { userId: a.id, roomId: closing.id } },
    });
    assert(
      !!seat.pendingPayments?.includes(`venture:${venture.id}`),
      "unheard announcement survives a restart",
    );
  });
}
