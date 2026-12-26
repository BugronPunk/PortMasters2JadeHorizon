// Imported after integration.records has selected its disposable database.
import { deepStrictEqual } from "node:assert";
import { mock } from "node:test";
import nextHeaders from "next/headers";
import { NextRequest } from "next/server";
import { PUT } from "../../src/app/api/game/state/route";
import { createSession } from "../../src/lib/auth";
import { db } from "../../src/lib/db";
import {
  clearRedirectedLoan,
  grantLoan,
  receiveLoan,
  receiveRepayment,
  repayLoan,
  settleOutstandingDebts,
} from "../../src/lib/game/engine/aid";
import {
  pledgeBacking,
  receiveBackedCoverage,
  receiveBackingOutcome,
} from "../../src/lib/game/engine/backingState";
import {
  finishSettlement,
  skipUpgrade,
} from "../../src/lib/game/engine/lifecycle";
import {
  createInitialGameState,
  type GameState,
} from "../../src/lib/game/types";
import type { PublicUser } from "../../src/lib/publicUser";
import type {
  BackingResolved,
  CaptainStatus,
  GrantedLoan,
  OutstandingLoan,
  VoyageStanding,
} from "../../src/lib/realtimeTypes";
import { maybeConcludeVoyage } from "../../src/server/realtime/conclusion";
import {
  createRealtimeShared,
  type RoomSocketTools,
} from "../../src/server/realtime/context";
import {
  createLoan,
  registerLoanHandlers,
  resolveBorrowerDeparture,
  sweepDisconnectedLoans,
} from "../../src/server/realtime/loans";
import {
  acknowledgePayments,
  replayPayments,
} from "../../src/server/realtime/payments";
import { suite, test, assert, assertEqual } from "./e2e/harness";

export async function checkPaymentConclusion(crew: PublicUser[]) {
  suite("final payments across a server restart");
  const [lender, borrower, backer] = crew;
  await test("a higher revision cannot restore a debt after repayment or default", async () => {
    const { token } = await createSession(borrower.id);
    const cookies = mock.method(nextHeaders, "cookies", async () => ({
      get: () => ({ value: token }),
    }));
    try {
      for (const paid of [25, 7, 0]) {
        const debtId = `debit-${paid}`;
        const { id: roomId } = await db.room.create({
          data: {
            name: debtId,
            code: `PAY${paid}`,
            hostId: lender.id,
            started: true,
            currentPhase: "3",
            members: {
              create: [lender, borrower].map(({ id }) => ({ userId: id })),
            },
          },
        });
        const save = async (data: GameState) =>
          (
            await PUT(
              new NextRequest("http://localhost/api/game/state", {
                method: "PUT",
                body: JSON.stringify({ roomId, data }),
              }),
            )
          ).status;
        const game = createInitialGameState();
        game.phase = 3;
        game.money = 25;
        receiveLoan(
          game,
          {
            id: debtId,
            fromUserId: lender.id,
            fromName: lender.displayName,
            amount: 25,
          },
          [],
        );
        if (paid < 25) game.money = paid;
        game.saveRevision = 1;
        assertEqual(await save(game), 200, "received loan");
        const stale = structuredClone(game);
        if (paid === 25) repayLoan(game, debtId, []);
        else settleOutstandingDebts(game, []);
        game.saveRevision++;
        assertEqual(await save(game), 200, "debit before sending repayment");
        assertEqual(
          game._pendingDebtSettlements?.[0].amount,
          paid,
          "repayment queued",
        );
        // The acknowledgement removes the retry, but the settled balance must
        // still win against a second tab with the original grant receipt.
        game._pendingDebtSettlements = [];
        game.saveRevision++;
        assertEqual(await save(game), 200, "acknowledgement saved");
        assertEqual(await save(game), 200, "identical retry");
        stale.saveRevision = game.saveRevision + 1;
        assertEqual(await save(stale), 409, `stale debt after paying ${paid}`);
        stale.money = paid === 25 ? 7 : 25;
        settleOutstandingDebts(stale, []);
        assertEqual(
          await save(stale),
          409,
          "conflicting settlement of the same debt",
        );
        const saved = await db.gameState.findUniqueOrThrow({
          where: { userId_roomId: { userId: borrower.id, roomId } },
        });
        const restored: GameState = JSON.parse(saved.data);
        assertEqual(
          restored.money,
          paid === 25 ? 25 : 0,
          "settled balance intact",
        );
        assertEqual(restored.debts.length, 0, "debt remains closed");
        assertEqual(
          !!restored.defaultedDebt,
          paid < 25,
          "default matches amount paid",
        );
      }
    } finally {
      cookies.mock.restore();
    }
  });

  await test("a delayed grant debits once without reopening a repaid or redirected loan", () => {
    for (const redirected of [false, true]) {
      const game = createInitialGameState();
      game.money = 25;
      const loan = {
        id: "late",
        borrowerId: borrower.id,
        borrowerName: borrower.displayName,
        amount: 25,
      };
      if (redirected)
        clearRedirectedLoan(game, loan.id, backer.displayName, []);
      else receiveRepayment(game, loan.id, loan.amount, loan.borrowerName, []);
      const restored: GameState = JSON.parse(JSON.stringify(game));
      for (let retry = 0; retry < 2; retry++) grantLoan(restored, loan, []);
      assertEqual(
        restored.money,
        redirected ? 0 : 25,
        "the lender funded the loan once",
      );
      assertEqual(restored.helperReputationEarned, 5, "one lending award");
      assertEqual(restored.loansGiven.length, 0, "the ledger stays closed");
    }
  });

  await test("a backer also named in a bequest gets two distinct credits across interrupted saves", async () => {
    const users = [lender, borrower, backer];
    const debtId = "bequest";
    const account = (user: PublicUser) =>
      db.captainLegacy.findUnique({ where: { userId: user.id } });
    const before = await Promise.all(users.map(account));
    const { id: roomId } = await db.room.create({
      data: {
        name: debtId,
        code: "BEQ",
        hostId: lender.id,
        started: true,
        mode: "classic",
        difficulty: "open_waters",
        currentRound: 12,
        currentPhase: "3",
        members: { create: users.map(({ id }) => ({ userId: id })) },
      },
    });
    const games = users.map((_, i) => {
      const game = createInitialGameState(0, 1, 0, "open_waters");
      game.currentRound = 12;
      game.phase = 3;
      game.money = [25, 0, 50][i];
      game.score = [20, 50, 10][i];
      return game;
    });
    const [, debtor, guarantor] = games;
    const where = (user: PublicUser) => ({
      userId_roomId: { roomId, userId: user.id },
    });
    const seat = (user: PublicUser) =>
      db.roomMember.findUniqueOrThrow({ where: where(user) });
    const load = async (user: PublicUser): Promise<GameState> =>
      JSON.parse(
        (await db.gameState.findUniqueOrThrow({ where: where(user) })).data,
      );
    const save = async (user: PublicUser, game: GameState) => {
      game.saveRevision = (game.saveRevision ?? 0) + 1;
      const data = JSON.stringify(game);
      await db.$transaction(async (tx) => {
        const member = await tx.roomMember.findUniqueOrThrow({
          where: where(user),
        });
        await tx.gameState.upsert({
          where: where(user),
          create: { roomId, userId: user.id, data },
          update: { data },
        });
        await acknowledgePayments(tx, member, game.tradeReceipts);
      });
    };
    const statuses = new Map<string, CaptainStatus>();
    const rooms = new Map([[roomId, statuses]]);
    const report = (user: PublicUser, game: GameState) =>
      statuses.set(user.id, {
        roomId,
        user,
        round: game.currentRound,
        phase: game.phase,
        phaseLabel: String(game.phase),
        gameOver: game.gameOver,
        outcome: game.outcome ?? null,
        gold: game.money,
        reputation: game.score,
        shipLevel: 0,
        saveRevision: game.saveRevision,
        at: 0,
      });
    const io = { to: () => ({ emit() {} }) };
    const shared = createRealtimeShared(io as never);
    const handlers = new Map<string, (body: object) => Promise<void>>();
    const acknowledgements: string[] = [];
    const checkpoints = new Map([
      [
        roomId,
        {
          round: 12,
          phase: "3",
          voyageEpoch: 0,
          solo: false,
          readyUserIds: new Set<string>(),
          advancing: false,
        },
      ],
    ]);
    for (const [i, user] of users.entries()) {
      report(user, games[i]);
      const s = {
        user,
        userId: user.id,
        authed: true,
        roomId,
        supportsPayments: true,
      };
      shared.sockets.set(user.id, s);
      shared.userSockets.set(user.id, new Set([user.id]));
      registerLoanHandlers(
        shared,
        {
          socket: {
            emit(event: string, data: { debtId: string }) {
              if (event === "aid:repay:ack" && user === borrower)
                acknowledgements.push(data.debtId);
            },
          },
          safeOn: (event: string, fn: (body: object) => Promise<void>) =>
            handlers.set(user.id + event, fn),
          requireRoomSocket: async () => ({ s, roomId }),
        } as unknown as RoomSocketTools,
        rooms,
        checkpoints,
      );
    }
    await createLoan(
      shared,
      roomId,
      {
        requestId: debtId,
        borrowerId: borrower.id,
        borrowerName: borrower.displayName,
        helperId: lender.id,
        helperName: lender.displayName,
        amount: 25,
        round: 12,
      },
      () => true,
    );
    await handlers.get(backer.id + "backing:offer")!({
      roomId,
      debtId,
      amount: 20,
    });
    for (const [i, user] of users.entries()) {
      const due = replayPayments(
        {
          emit(event, payload) {
            if (event === "backing:accepted") {
              const pledge = payload as OutstandingLoan;
              pledgeBacking(games[i], pledge.backedAmount!, [], pledge.debtId);
            } else {
              assertEqual(event, "aid:granted", "loan receipt");
              const {
                requestId: id,
                borrowerId,
                borrowerName,
                helperId,
                helperName,
                amount,
              } = payload as GrantedLoan;
              if (user.id === helperId)
                grantLoan(
                  games[i],
                  { id, borrowerId, borrowerName, amount },
                  [],
                );
              if (user.id === borrowerId)
                receiveLoan(
                  games[i],
                  { id, fromUserId: helperId, fromName: helperName, amount },
                  [],
                );
            }
          },
        },
        (await seat(user)).pendingPayments,
        [],
      );
      assertEqual(due, 1, "one initial commitment per captain");
    }
    deepStrictEqual(
      games.map((g) => g.money),
      [0, 25, 30],
      "55 held and 20 escrowed",
    );
    for (const [i, user] of users.entries()) {
      finishSettlement(games[i], []);
      await save(user, games[i]);
      report(user, games[i]);
      assertEqual(
        (await seat(user)).pendingPayments,
        null,
        "loan or pledge acknowledged",
      );
    }
    deepStrictEqual(
      games.map((g) => g.money),
      [0, 7, 12],
      "two ships paid 18 Gold each",
    );
    await handlers.get(lender.id + "loan:redirect")!({
      roomId,
      debtId,
      targetUserId: backer.id,
    });
    skipUpgrade(debtor, []);
    await save(borrower, debtor);
    report(borrower, debtor);
    const repayment = (await load(borrower))._pendingDebtSettlements![0];
    assertEqual(repayment.amount, 7, "only seven left after upkeep");
    const repay = () =>
      handlers.get(borrower.id + "aid:repay")!({ roomId, ...repayment });
    await Promise.all([repay(), repay()]);
    deepStrictEqual(
      acknowledgements,
      [debtId, debtId],
      "lost reply can be retried",
    );
    assertEqual(
      await db.loan.count({ where: { roomId } }),
      0,
      "the loan is closed",
    );
    skipUpgrade(guarantor, []);
    await save(backer, guarantor);
    report(backer, guarantor);

    // Lose every live event. Take the coverage and refund first, then
    // restore each save before receiving the delayed bequest notices.
    const restarted = createRealtimeShared(io as never);
    const conclude = () =>
      maybeConcludeVoyage(restarted, roomId, rooms, new Map(), new Set());
    const records = () => db.voyageRecord.findMany({ where: { roomId } });
    for (const user of [backer, lender]) {
      const pending = (await seat(user)).pendingPayments;
      const game = await load(user);
      const first = {
        emit(event: string, payload: object) {
          const p = payload as BackingResolved & { amount: number };
          if (event === "backing:covered")
            receiveBackedCoverage(
              game,
              p.amount,
              backer.displayName,
              borrower.displayName,
              [],
              p.debtId,
            );
          if (event === "backing:resolved")
            receiveBackingOutcome(
              game,
              p.refundAmount,
              p.calledAmount,
              [],
              p.age,
              p.debtId,
            );
        },
      };
      for (let i = 0; i < 2; i++)
        assertEqual(
          replayPayments(first, pending, []),
          2,
          "duplicate delivery",
        );
      await save(user, game);
      report(user, game);
      const restored = await load(user);
      assertEqual(
        restored.money,
        user === lender ? 18 : 14,
        "only the backing settled",
      );
      const remaining = (await seat(user)).pendingPayments;
      const last = {
        emit(event: string, payload: object) {
          const p = payload as {
            debtId: string;
            amount: number;
            redirectedToName: string;
          };
          if (event === "aid:repaid")
            receiveRepayment(
              restored,
              p.debtId,
              p.amount,
              borrower.displayName,
              [],
            );
          if (event === "aid:redirected")
            clearRedirectedLoan(restored, p.debtId, p.redirectedToName, []);
        },
      };
      for (let i = 0; i < 2; i++)
        assertEqual(replayPayments(last, remaining, []), 1, "bequest remains");
      await save(user, restored);
      report(user, restored);
      assertEqual(
        (await seat(user)).pendingPayments,
        null,
        "both credits acknowledged",
      );
    }
    await conclude();
    assertEqual(
      (await records()).length,
      0,
      "borrower's acknowledgement is still in flight",
    );
    for (const id of acknowledgements)
      debtor._pendingDebtSettlements = debtor._pendingDebtSettlements?.filter(
        (p) => p.debtId !== id,
      );
    await save(borrower, debtor);
    await conclude();
    assertEqual(
      (await records()).length,
      0,
      "wait for the borrower's last heartbeat",
    );
    report(borrower, debtor);
    await conclude();
    await conclude();
    const rows = await records();
    const room = await db.room.findUniqueOrThrow({ where: { id: roomId } });
    const standings: VoyageStanding[] = JSON.parse(room.finalStandings!);
    assertEqual(rows.length, 3, "one record per captain");
    assertEqual(standings.length, 3, "one standing per captain");
    assertEqual(
      rows.reduce((sum, r) => sum + r.gold, 0),
      75 - 36,
      "only upkeep spent",
    );
    assertEqual(
      (await load(lender)).loansGiven.length,
      0,
      "bequest closed the lender's ledger",
    );
    for (const [i, user] of users.entries()) {
      const gold = [18, 0, 21][i];
      const record = rows.find((r) => r.userId === user.id)!;
      const standing = standings.find((s) => s.userId === user.id)!;
      const after = (await account(user))!;
      const xp = [31, 63, 13][i];
      assertEqual((await load(user)).money, gold, "saved balance");
      assertEqual(record.gold, gold, "recorded balance");
      assertEqual(
        record.outcome,
        ["bankrupt", "defaulted", "completed"][i],
        "recorded outcome",
      );
      assertEqual(standing.gold, gold, "standing balance");
      assertEqual(standing.crowned, user === backer, "only solvent captain");
      assertEqual(
        standing.xpGained,
        xp,
        "only the lender earned helper Reputation",
      );
      assertEqual(
        after.renownXP - (before[i]?.renownXP ?? 0),
        xp,
        "XP paid once",
      );
      assertEqual(
        after.voyagesCompleted - (before[i]?.voyagesCompleted ?? 0),
        1,
        "one voyage logged",
      );
    }
  });
  for (const sweep of [false, true]) {
    await test(`${sweep ? "final sweep" : "departure"} honors saved repayments before calling a pledge`, async () => {
      const prefix = sweep ? "SWEEP" : "LEAVE";
      const users = [lender, borrower, backer];
      const game = createInitialGameState(0, 1, 1);
      const ids = ["full", "partial", "unpaid"].map((id) => prefix + id);
      game.debts = ids.map((id) => ({
        id,
        amount: 25,
        counterpartyId: lender.id,
        counterpartyName: lender.displayName,
      }));
      game.money = 32;
      repayLoan(game, ids[0], []);
      settleOutstandingDebts(game, []);
      assertEqual(game.money, 0, "the borrower has already paid 25 and 7");
      const { id: roomId } = await db.room.create({
        data: {
          name: prefix,
          code: prefix,
          hostId: lender.id,
          started: true,
          voyageEpoch: 1,
          members: { create: users.map(({ id }) => ({ userId: id })) },
          gameStates: {
            create: { userId: borrower.id, data: JSON.stringify(game) },
          },
        },
      });
      for (const id of ids)
        await db.loan.create({
          data: {
            id,
            roomId,
            voyageEpoch: 1,
            round: 1,
            amount: 25,
            lenderId: lender.id,
            lenderName: lender.displayName,
            borrowerId: borrower.id,
            borrowerName: borrower.displayName,
            backerId: backer.id,
            backerName: backer.displayName,
            backedAmount: 20,
            redirectToUserId: backer.id,
            redirectToName: backer.displayName,
          },
        });
      // The save committed before the socket sent aid:repay. A live bequest
      // receives the borrower's cash, while a retired recipient cannot.
      if (!sweep)
        await db.roomMember.delete({
          where: { userId_roomId: { roomId, userId: borrower.id } },
        });
      const shared = createRealtimeShared({
        to: () => ({ emit() {} }),
      } as never);
      const status: CaptainStatus = {
        roomId,
        user: backer,
        round: 1,
        phase: sweep ? "endgame" : "3",
        phaseLabel: "",
        gameOver: sweep,
        outcome: sweep ? "completed" : null,
        gold: 10,
        reputation: 0,
        shipLevel: 0,
        at: Date.now(),
      };
      const rooms = new Map([[roomId, new Map([[backer.id, status]])]]);
      for (let retry = 0; retry < 2; retry++) {
        if (sweep) await sweepDisconnectedLoans(shared, roomId, 1, rooms);
        else await resolveBorrowerDeparture(shared, roomId, borrower.id, rooms);
      }
      const seats = await db.roomMember.findMany({ where: { roomId } });
      const amounts = (userId: string, event: string) => {
        const payments = seats.find(
          (m) => m.userId === userId,
        )!.pendingPayments;
        const received = ids.map(() => [] as number[]);
        replayPayments(
          {
            emit(name, payload) {
              if (name !== event) return;
              const p = payload as {
                debtId: string;
                amount: number;
                refundAmount?: number;
              };
              received[ids.indexOf(p.debtId)].push(p.refundAmount ?? p.amount);
            },
          },
          payments,
          [],
        );
        return received;
      };
      deepStrictEqual(
        amounts(lender.id, "aid:repaid"),
        sweep ? [[25], [7], [0]] : [[], [], [0]],
        "lender",
      );
      deepStrictEqual(
        amounts(backer.id, "aid:repaid"),
        sweep ? [[], [], []] : [[25], [7], []],
        "bequest",
      );
      deepStrictEqual(
        amounts(lender.id, "backing:covered"),
        [[], [18], [20]],
        "one call per shortfall",
      );
      deepStrictEqual(
        amounts(backer.id, "backing:resolved"),
        [[20], [2], [0]],
        "unused pledges",
      );
    });
  }
  for (const leaves of [false, true]) {
    await test(
      leaves
        ? "a departing borrower's pledge reaches the lender before the remaining crew is paid"
        : "a missed repayment and a stale terminal heartbeat cannot seal the wrong balance",
      async () => {
        const users = leaves ? crew : [lender, borrower];
        const debtId = leaves ? "covered" : "repaid";
        const games = new Map(
          users.map((u) => {
            const game = createInitialGameState(0, 1, 0, "open_waters");
            Object.assign(game, {
              currentRound: 13,
              phase: "endgame",
              outcome: "completed",
              gameOver: true,
              saveRevision: 1,
              money: u === lender ? 55 : 20,
              score: 20,
            });
            if (u === lender)
              game.loansGiven.push({
                id: debtId,
                amount: 25,
                counterpartyId: borrower.id,
                counterpartyName: borrower.displayName,
              });
            game.tradeReceipts = [
              `${u === backer ? "pledge" : "loan"}:${debtId}`,
            ];
            return [u.id, game] as const;
          }),
        );
        const { id: roomId } = await db.room.create({
          data: {
            name: debtId,
            code: leaves ? "COVR" : "RPAY",
            hostId: lender.id,
            started: true,
            mode: "classic",
            difficulty: "open_waters",
            currentRound: 12,
            currentPhase: "4",
            members: { create: users.map(({ id }) => ({ userId: id })) },
            gameStates: {
              create: users.map(({ id }) => ({
                userId: id,
                data: JSON.stringify(games.get(id)),
              })),
            },
          },
        });
        await db.loan.create({
          data: {
            id: debtId,
            roomId,
            voyageEpoch: 0,
            round: 9,
            amount: 25,
            lenderId: lender.id,
            lenderName: lender.displayName,
            borrowerId: borrower.id,
            borrowerName: borrower.displayName,
            ...(leaves
              ? {
                  backerId: backer.id,
                  backerName: backer.displayName,
                  backedAmount: 25,
                }
              : {}),
          },
        });
        const statuses = new Map<string, CaptainStatus>();
        for (const user of users)
          statuses.set(user.id, {
            roomId,
            user,
            round: 13,
            phase: "endgame",
            phaseLabel: "endgame",
            gameOver: true,
            outcome: "completed",
            gold: games.get(user.id)!.money,
            reputation: 20,
            shipLevel: 0,
            saveRevision: 1,
            at: Date.now(),
          });
        const rooms = new Map([[roomId, statuses]]);
        // Lose every original payment event and the in-memory settlement timer.
        const io = { to: () => ({ emit() {} }) };
        const original = createRealtimeShared(io as never);
        if (leaves) {
          statuses.delete(borrower.id);
          await db.roomMember.delete({
            where: { userId_roomId: { roomId, userId: borrower.id } },
          });
          await resolveBorrowerDeparture(original, roomId, borrower.id);
        } else {
          const handlers = new Map<string, (body: object) => Promise<void>>();
          const s = {
            user: borrower,
            userId: borrower.id,
            authed: true,
            roomId,
          };
          registerLoanHandlers(
            original,
            {
              socket: io.to(),
              safeOn: (event: string, fn: (body: object) => Promise<void>) =>
                handlers.set(event, fn),
              requireRoomSocket: async () => ({ s, roomId }),
            } as unknown as RoomSocketTools,
            rooms,
            new Map(),
          );
          for (let retry = 0; retry < 2; retry++)
            await handlers.get("aid:repay")!({
              roomId,
              lenderId: lender.id,
              amount: 25,
              debtId,
            });
        }
        assertEqual(
          await db.loan.count({ where: { roomId } }),
          0,
          "debt closed",
        );
        const shared = createRealtimeShared(io as never);
        for (const [id, { user }] of statuses) {
          const socket = {
            user,
            userId: id,
            roomId,
            authed: true,
            supportsPayments: true,
          };
          shared.sockets.set(id, socket);
          shared.userSockets.set(id, new Set([id]));
        }
        const concluded = new Set<string>();
        const conclude = () =>
          maybeConcludeVoyage(shared, roomId, rooms, new Map(), concluded);
        const readRoom = () =>
          db.room.findUniqueOrThrow({ where: { id: roomId } });
        await conclude();
        assertEqual(
          (await readRoom()).finalStandings,
          null,
          "wait for the missing payment",
        );
        for (const user of leaves ? [lender, backer] : [lender]) {
          const game = games.get(user.id)!;
          const where = { userId_roomId: { roomId, userId: user.id } };
          const seat = await db.roomMember.findUniqueOrThrow({ where });
          const pending = seat.pendingPayments;
          assert(!!pending, "the seat kept the payment through restart");
          replayPayments(io.to(), pending, game.tradeReceipts); // first replay lost too
          const events = replayPayments(
            {
              emit(event, payload) {
                const p = payload as {
                  amount: number;
                  refundAmount: number;
                  calledAmount: number;
                  debtId: string;
                };
                if (event === "aid:repaid")
                  receiveRepayment(
                    game,
                    p.debtId,
                    p.amount,
                    borrower.displayName,
                    [],
                  );
                else if (event === "backing:covered")
                  receiveBackedCoverage(
                    game,
                    p.amount,
                    backer.displayName,
                    borrower.displayName,
                    [],
                    p.debtId,
                  );
                else if (event === "backing:resolved")
                  receiveBackingOutcome(
                    game,
                    p.refundAmount,
                    p.calledAmount,
                    [],
                    null,
                    p.debtId,
                  );
              },
            },
            pending,
            game.tradeReceipts,
          );
          assertEqual(
            events,
            leaves && user === lender ? 2 : 1,
            "one delivery per transfer",
          );
          assertEqual(
            replayPayments(io.to(), pending, game.tradeReceipts),
            0,
            "receipt prevents duplicates",
          );
          assertEqual(
            game.money,
            user === lender ? 80 : 20,
            "the lender receives exactly 25",
          );
          game.saveRevision = 2;
          await db.$transaction(async (tx) => {
            await tx.gameState.update({
              where,
              data: { data: JSON.stringify(game) },
            });
            await acknowledgePayments(tx, seat, game.tradeReceipts);
          });
        }
        await conclude();
        assertEqual(
          (await readRoom()).finalStandings,
          null,
          "wait for the saved balance to be reported",
        );
        for (const [id, status] of statuses) {
          status.gold = games.get(id)!.money;
          status.saveRevision = games.get(id)!.saveRevision;
        }
        await conclude();
        concluded.clear();
        await conclude();
        const standings: VoyageStanding[] = JSON.parse(
          (await readRoom()).finalStandings!,
        );
        assertEqual(standings.length, 2, "only the remaining crew");
        assertEqual(
          standings.find((s) => s.userId === lender.id)?.gold,
          80,
          "paid standings",
        );
        const records = await db.voyageRecord.findMany({ where: { roomId } });
        assertEqual(records.length, 2, "one record per captain");
        assertEqual(
          records.find((r) => r.userId === lender.id)?.gold,
          80,
          "paid record",
        );
        assertEqual(
          records.some((r) => r.userId === borrower.id),
          !leaves,
          "departure respected",
        );
      },
    );
  }
}
