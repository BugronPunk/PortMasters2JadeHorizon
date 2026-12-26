import { db } from "../../lib/db";
import { computeBackingResolution } from "../../lib/game/backing";
import { currentAgeId } from "../../lib/game/ages";
import type { GameState } from "../../lib/game/types";
import {
  PAYMENT_UNAVAILABLE,
  paymentParticipants,
  rememberPayments,
  type Payment,
} from "./payments";
import type { OutstandingLoan, GrantedLoan } from "../../lib/realtimeTypes";
import type {
  Checkpoint,
  RealtimeShared,
  RoomSocketTools,
  StatusCache,
} from "./context";

function toLoanSummary(row: {
  id: string;
  borrowerId: string;
  borrowerName: string;
  lenderId: string;
  lenderName: string;
  amount: number;
  round: number;
  backerId: string | null;
  backerName: string | null;
  backedAmount: number | null;
  redirectToUserId: string | null;
  redirectToName: string | null;
}): OutstandingLoan {
  return {
    debtId: row.id,
    borrowerId: row.borrowerId,
    borrowerName: row.borrowerName,
    lenderId: row.lenderId,
    lenderName: row.lenderName,
    amount: row.amount,
    round: row.round,
    ...(row.backerId ? { backerId: row.backerId } : {}),
    ...(row.backerName ? { backerName: row.backerName } : {}),
    ...(row.backedAmount !== null ? { backedAmount: row.backedAmount } : {}),
    ...(row.redirectToUserId ? { redirectToUserId: row.redirectToUserId } : {}),
    ...(row.redirectToName ? { redirectToName: row.redirectToName } : {}),
  };
}

export async function currentEpoch(roomId: string): Promise<number | null> {
  const room = await db.room.findUnique({
    where: { id: roomId },
    select: { voyageEpoch: true },
  });
  return room ? room.voyageEpoch : null;
}

async function listRoomLoans(
  roomId: string,
  voyageEpoch: number,
): Promise<OutstandingLoan[]> {
  const rows = await db.loan.findMany({
    where: { roomId, voyageEpoch },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toLoanSummary);
}

export async function roomLoanState(roomId: string, voyageEpoch: number) {
  return {
    roomId,
    voyageEpoch,
    loans: await listRoomLoans(roomId, voyageEpoch),
  };
}

async function broadcastLoans(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
): Promise<void> {
  shared.io
    .to(`room:${roomId}`)
    .emit("loans:update", await roomLoanState(roomId, voyageEpoch));
}

export async function createLoan(
  shared: RealtimeShared,
  roomId: string,
  grant: GrantedLoan & { voyageEpoch?: number },
  stillOpen: () => boolean,
): Promise<boolean> {
  return shared.withRoomLock(roomId, async () => {
    const epoch = await currentEpoch(roomId);
    if (
      epoch === null ||
      (grant.voyageEpoch !== undefined && grant.voyageEpoch !== epoch) ||
      !stillOpen()
    )
      return false;
    const created = await db.$transaction(async (tx) => {
      const seats = await paymentParticipants(
        tx,
        roomId,
        epoch,
        [grant.borrowerId, grant.helperId],
        { userId: grant.helperId, gold: grant.amount },
      );
      if (seats.size !== 2) return false;
      await tx.loan.create({
        data: {
          id: grant.requestId,
          roomId,
          voyageEpoch: epoch,
          borrowerId: grant.borrowerId,
          borrowerName: grant.borrowerName,
          lenderId: grant.helperId,
          lenderName: grant.helperName,
          amount: grant.amount,
          round: grant.round,
        },
      });
      if (!stillOpen()) {
        await tx.loan.delete({ where: { id: grant.requestId } });
        return false;
      }
      await rememberPayments(
        tx,
        roomId,
        epoch,
        [grant.borrowerId, grant.helperId].map((userId) => ({
          userId,
          receipt: `loan:${grant.requestId}`,
          event: "aid:granted",
          payload: { ...grant, roomId, voyageEpoch: epoch },
        })),
      );
      return true;
    });
    if (created) await broadcastLoans(shared, roomId, epoch);
    return created;
  });
}

export async function clearRoomLoans(
  shared: RealtimeShared,
  roomId: string,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const deleted = await db.loan.deleteMany({ where: { roomId } });
    if (deleted.count > 0) {
      const voyageEpoch = await currentEpoch(roomId);
      if (voyageEpoch === null) return;
      shared.io.to(`room:${roomId}`).emit("loans:update", {
        roomId,
        voyageEpoch,
        loans: [],
      });
    }
  });
}

// Repayments are debited and saved before aid:repay is sent. A borrower
// who leaves between those two steps has already paid some or all of the
// debt. Recover only that borrower's saved debits for this voyage.
async function recoverRepayments(
  roomId: string,
  epoch: number,
  loans: OutstandingLoan[],
) {
  const saves = await db.gameState.findMany({
    where: { roomId, userId: { in: loans.map((loan) => loan.borrowerId) } },
    select: { userId: true, data: true },
  });
  const byBorrower = new Map<string, GameState["_pendingDebtSettlements"]>();
  for (const save of saves) {
    try {
      const game: Partial<GameState> = JSON.parse(save.data);
      if (
        (game.voyageEpoch ?? 0) === epoch &&
        Array.isArray(game._pendingDebtSettlements)
      )
        byBorrower.set(save.userId, game._pendingDebtSettlements);
    } catch {
      // Without a readable debit the ordinary departure default applies.
    }
  }
  return loans.map((loan) => {
    const debit = byBorrower
      .get(loan.borrowerId)
      ?.find(
        (d) =>
          d?.debtId === loan.debtId &&
          d.lenderId === loan.lenderId &&
          Number.isSafeInteger(d.amount) &&
          d.amount >= 0 &&
          d.amount <= loan.amount,
      );
    return { ...loan, paid: debit?.amount ?? 0 };
  });
}

// A zero repayment or a departed bequest recipient closes the original
// lender's ledger directly. Coverage always belongs to the lender.
function loanPayments(
  roomId: string,
  voyageEpoch: number,
  loans: (OutstandingLoan & { paid: number })[],
  seats: Set<string>,
  statuses?: StatusCache,
) {
  const payments: Payment[] = [];
  for (const loan of loans) {
    const {
      debtId,
      lenderId,
      borrowerId,
      borrowerName,
      backerId,
      backedAmount,
      paid,
    } = loan;
    const redirect =
      paid > 0 &&
      loan.redirectToUserId &&
      seats.has(loan.redirectToUserId) &&
      !statuses?.get(roomId)?.get(loan.redirectToUserId)?.gameOver
        ? loan.redirectToUserId
        : null;
    payments.push({
      userId: redirect ?? lenderId,
      receipt: `repayment:${debtId}`,
      event: "aid:repaid",
      payload: {
        roomId,
        voyageEpoch,
        debtId,
        amount: paid,
        fromUserId: borrowerId,
        fromName: borrowerName,
      },
    });
    if (redirect)
      payments.push({
        userId: lenderId,
        receipt: `repayment:${debtId}`,
        event: "aid:redirected",
        payload: {
          roomId,
          voyageEpoch,
          debtId,
          redirectedToName: loan.redirectToName,
        },
      });
    if (backerId && backedAmount) {
      const { calledAmount, refundAmount } = computeBackingResolution(
        loan.amount,
        paid,
        backedAmount,
      );
      payments.push({
        userId: backerId,
        receipt: `backing:${debtId}`,
        event: "backing:resolved",
        payload: {
          roomId,
          voyageEpoch,
          debtId,
          age: currentAgeId(Date.now()),
          refundAmount,
          calledAmount,
        },
      });
      if (calledAmount > 0)
        payments.push({
          userId: lenderId,
          receipt: `coverage:${debtId}`,
          event: "backing:covered",
          payload: {
            roomId,
            voyageEpoch,
            debtId,
            amount: calledAmount,
            backerName: loan.backerName,
            borrowerName,
          },
        });
    }
  }
  return payments.filter((p) => seats.has(p.userId));
}

// Only the recipients still need seats. A departed borrower's saved
// payment must still reach them even if the live report went missing.
async function settleLoans(
  shared: RealtimeShared,
  roomId: string,
  epoch: number,
  loans: (OutstandingLoan & { paid: number })[],
  statuses?: StatusCache,
) {
  const payments = await db.$transaction(async (tx) => {
    const recipients = loans.flatMap((loan) => [
      loan.lenderId,
      ...(loan.backerId ? [loan.backerId] : []),
      ...(loan.redirectToUserId ? [loan.redirectToUserId] : []),
    ]);
    const seats = await paymentParticipants(tx, roomId, epoch, recipients);
    const due = loanPayments(roomId, epoch, loans, seats, statuses);
    await tx.loan.deleteMany({
      where: { id: { in: loans.map((l) => l.debtId) } },
    });
    await rememberPayments(tx, roomId, epoch, due);
    return due;
  });
  shared.noteSettlement(roomId);
  for (const p of payments)
    shared.emitOrQueueToUser(p.userId, roomId, p.event, p.payload);
}

// Only after a real departure (including the grace period). A transient
// disconnect must never call a pledge or cancel a bequest.
export async function resolveBorrowerDeparture(
  shared: RealtimeShared,
  roomId: string,
  userId: string,
  statuses?: StatusCache,
) {
  await shared.withRoomLock(roomId, async () => {
    const epoch = await currentEpoch(roomId);
    if (epoch === null) return;
    const where = { roomId, voyageEpoch: epoch };
    const debts = await db.loan.findMany({
      where: { ...where, borrowerId: userId },
    });
    const cleared = await db.loan.updateMany({
      where: { ...where, redirectToUserId: userId },
      data: { redirectToUserId: null, redirectToName: null },
    });
    if (debts.length) {
      const repayments = await recoverRepayments(
        roomId,
        epoch,
        debts.map(toLoanSummary),
      );
      await settleLoans(shared, roomId, epoch, repayments, statuses);
    }
    if (debts.length || cleared.count)
      await broadcastLoans(shared, roomId, epoch);
  });
}

export async function sweepDisconnectedLoans(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
  statuses?: StatusCache,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const loans = await listRoomLoans(roomId, voyageEpoch);
    const toSweep = loans.filter(
      (loan) => !shared.latestSocketIdForUser(loan.borrowerId, roomId),
    );
    if (toSweep.length === 0) return;
    const repayments = await recoverRepayments(roomId, voyageEpoch, toSweep);
    await settleLoans(shared, roomId, voyageEpoch, repayments, statuses);
    await broadcastLoans(shared, roomId, voyageEpoch);
  });
}

// Deletes stale Loan rows left over from an earlier voyageEpoch on boot.
export async function pruneStaleLoansOnBoot(): Promise<void> {
  const rows = await db.loan.findMany({
    select: {
      id: true,
      voyageEpoch: true,
      room: { select: { voyageEpoch: true } },
    },
  });
  const staleIds = rows
    .filter((row) => row.voyageEpoch !== row.room.voyageEpoch)
    .map((row) => row.id);
  if (staleIds.length > 0) {
    await db.loan.deleteMany({ where: { id: { in: staleIds } } });
    console.log(
      `[loans] pruned from prior voyages, stale loans: ${staleIds.length}`,
    );
  }
}

// Repaying, redirecting and backing a loan. Every change runs inside the
// room lock.
export function registerLoanHandlers(
  shared: RealtimeShared,
  { socket, safeOn, requireRoomSocket }: RoomSocketTools,
  statuses: StatusCache,
  checkpoints: ReadonlyMap<string, Checkpoint>,
) {
  const { emitOrQueueToUser, roomMembers, withRoomLock } = shared;

  safeOn<{
    roomId?: string;
    lenderId?: string;
    amount?: number;
    debtId?: string;
  }>("aid:repay", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const { s, roomId } = ctx;
    const lenderId = payload?.lenderId;
    const amount = payload?.amount;
    const debtId = payload?.debtId;
    if (
      !lenderId ||
      !debtId ||
      !Number.isSafeInteger(amount) ||
      (amount as number) < 0
    ) {
      return;
    }

    await withRoomLock(roomId, async () => {
      const epoch = await currentEpoch(roomId);
      if (epoch === null) return;
      const row = await db.loan.findUnique({ where: { id: debtId } });
      if (!row) {
        // A disconnected borrower may have missed our first reply.
        socket.emit("aid:repay:ack", { roomId, voyageEpoch: epoch, debtId });
        return;
      }
      if (
        row.roomId !== roomId ||
        row.voyageEpoch !== epoch ||
        row.borrowerId !== s.userId ||
        row.lenderId !== lenderId ||
        (amount as number) > row.amount
      ) {
        return;
      }
      await settleLoans(
        shared,
        roomId,
        epoch,
        [{ ...toLoanSummary(row), paid: amount as number }],
        statuses,
      );
      socket.emit("aid:repay:ack", { roomId, voyageEpoch: epoch, debtId });
      await broadcastLoans(shared, roomId, epoch);
    });
  });

  safeOn<{ roomId?: string; debtId?: string; targetUserId?: string }>(
    "loan:redirect",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx || !payload?.debtId) return;
      const { s, roomId } = ctx;
      const debtId = payload.debtId;
      const targetUserId = payload.targetUserId ?? "";

      await withRoomLock(roomId, async () => {
        const epoch = await currentEpoch(roomId);
        if (epoch === null) return;
        const row = await db.loan.findUnique({ where: { id: debtId } });
        if (
          !row ||
          row.roomId !== roomId ||
          row.voyageEpoch !== epoch ||
          row.lenderId !== s.userId ||
          statuses.get(roomId)?.get(s.userId)?.phase !== "bankruptcy"
        ) {
          return;
        }
        if (!targetUserId) {
          await db.loan.update({
            where: { id: debtId },
            data: { redirectToUserId: null, redirectToName: null },
          });
          await broadcastLoans(shared, roomId, epoch);
          return;
        }
        if (targetUserId === row.lenderId || targetUserId === row.borrowerId) {
          return;
        }
        const target = roomMembers(roomId).find((m) => m.id === targetUserId);
        if (!target || statuses.get(roomId)?.get(targetUserId)?.gameOver)
          return;
        await db.loan.update({
          where: { id: debtId },
          data: {
            redirectToUserId: target.id,
            redirectToName: target.displayName,
          },
        });
        await broadcastLoans(shared, roomId, epoch);
      });
    },
  );

  safeOn<{ roomId?: string }>("loans:state:request", async (payload) => {
    const ctx = await requireRoomSocket(payload);
    if (!ctx) return;
    const epoch = await currentEpoch(ctx.roomId);
    if (epoch === null) return;
    socket.emit("loans:update", await roomLoanState(ctx.roomId, epoch));
  });

  safeOn<{ roomId?: string; debtId?: string; amount?: number }>(
    "backing:offer",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const debtId = payload?.debtId;
      const amount = payload?.amount;
      if (!debtId || !Number.isSafeInteger(amount) || (amount as number) < 1) {
        return;
      }

      await withRoomLock(roomId, async () => {
        const epoch = await currentEpoch(roomId);
        const row =
          epoch !== null
            ? await db.loan.findUnique({ where: { id: debtId } })
            : null;
        const cp = checkpoints.get(roomId);
        if (
          !row ||
          row.roomId !== roomId ||
          row.voyageEpoch !== epoch ||
          !cp ||
          cp.solo ||
          cp.closed ||
          cp.phase !== "3" ||
          statuses.get(roomId)?.get(s.userId)?.gameOver
        ) {
          socket.emit("backing:fail", {
            roomId,
            debtId,
            reason: "That loan is no longer outstanding.",
          });
          return;
        }
        if (row.borrowerId === s.userId || row.lenderId === s.userId) {
          socket.emit("backing:fail", {
            roomId,
            debtId,
            reason: "You can't back a loan you're already part of.",
          });
          return;
        }
        if (row.backerId) {
          socket.emit("backing:fail", {
            roomId,
            debtId,
            reason: "That loan already has a backer.",
          });
          return;
        }
        const accepted = Math.min(amount as number, row.amount);
        const pledge = await db.$transaction(async (tx) => {
          const seats = await paymentParticipants(
            tx,
            roomId,
            row.voyageEpoch,
            [s.userId, row.borrowerId],
            { userId: s.userId, gold: accepted },
          );
          if (seats.size !== 2) return null;
          const updated = await tx.loan.update({
            where: { id: debtId },
            data: {
              backerId: s.userId,
              backerName: s.user.displayName,
              backedAmount: accepted,
            },
          });
          const payload = {
            ...toLoanSummary(updated),
            roomId,
            voyageEpoch: row.voyageEpoch,
          };
          await rememberPayments(tx, roomId, row.voyageEpoch, [
            {
              userId: s.userId,
              receipt: `pledge:${debtId}`,
              event: "backing:accepted",
              payload,
            },
          ]);
          return payload;
        });
        if (!pledge) {
          socket.emit("backing:fail", {
            roomId,
            debtId,
            reason: PAYMENT_UNAVAILABLE,
          });
          return;
        }
        await broadcastLoans(shared, roomId, epoch);
        emitOrQueueToUser(s.userId, roomId, "backing:accepted", pledge);
      });
    },
  );
}
