// =====================================================================
// PortMasters 2: Jade Horizon: persistent Loan, Backing, and Redirect state
// Reads and writes directly against the Loan table inside the room lock
// (scoped by roomId + voyageEpoch) so server restarts and concurrent
// repayments or backing pledges cannot drift out of sync.
// =====================================================================
import { db } from "../../lib/db";
import { computeBackingResolution } from "../../lib/game/backing";
import type { OutstandingLoan } from "../../lib/realtimeTypes";
import type { RealtimeShared, RoomSocketTools } from "./context";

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

export async function listRoomLoans(
  roomId: string,
  voyageEpoch?: number,
): Promise<OutstandingLoan[]> {
  const epoch = voyageEpoch ?? (await currentEpoch(roomId));
  if (epoch === null) return [];
  const rows = await db.loan.findMany({
    where: { roomId, voyageEpoch: epoch },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toLoanSummary);
}

async function broadcastLoans(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch?: number,
): Promise<void> {
  const loans = await listRoomLoans(roomId, voyageEpoch);
  shared.io.to(`room:${roomId}`).emit("loans:update", { roomId, loans });
}

export async function createLoan(
  shared: RealtimeShared,
  roomId: string,
  loan: Omit<OutstandingLoan, "backerId" | "backerName" | "backedAmount">,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const epoch = await currentEpoch(roomId);
    if (epoch === null) return;
    await db.loan.create({
      data: {
        id: loan.debtId,
        roomId,
        voyageEpoch: epoch,
        borrowerId: loan.borrowerId,
        borrowerName: loan.borrowerName,
        lenderId: loan.lenderId,
        lenderName: loan.lenderName,
        amount: loan.amount,
        round: loan.round,
      },
    });
    await broadcastLoans(shared, roomId, epoch);
  });
}

export async function clearRoomLoans(
  shared: RealtimeShared,
  roomId: string,
  emit = true,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const deleted = await db.loan.deleteMany({ where: { roomId } });
    if (emit && deleted.count > 0) {
      shared.io.to(`room:${roomId}`).emit("loans:update", {
        roomId,
        loans: [],
      });
    }
  });
}

function resolveBackingFor(
  shared: RealtimeShared,
  roomId: string,
  loan: OutstandingLoan,
  repaidAmount: number,
): void {
  if (!loan.backerId || !loan.backedAmount) return;
  const { calledAmount, refundAmount } = computeBackingResolution(
    loan.amount,
    repaidAmount,
    loan.backedAmount,
  );
  shared.emitOrQueueToUser(loan.backerId, roomId, "backing:resolved", {
    roomId,
    debtId: loan.debtId,
    refundAmount,
    calledAmount,
  });
  if (calledAmount > 0) {
    shared.emitOrQueueToUser(loan.lenderId, roomId, "backing:covered", {
      roomId,
      debtId: loan.debtId,
      amount: calledAmount,
      backerName: loan.backerName,
      borrowerName: loan.borrowerName,
    });
  }
}

export async function sweepDisconnectedLoans(
  shared: RealtimeShared,
  roomId: string,
  voyageEpoch: number,
): Promise<void> {
  await shared.withRoomLock(roomId, async () => {
    const loans = await listRoomLoans(roomId, voyageEpoch);
    const toSweep = loans.filter(
      (loan) => (shared.userSockets.get(loan.borrowerId)?.size ?? 0) === 0,
    );
    if (toSweep.length === 0) return;
    await db.loan.deleteMany({
      where: { id: { in: toSweep.map((l) => l.debtId) } },
    });
    for (const loan of toSweep) {
      resolveBackingFor(shared, roomId, loan, 0);
    }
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
) {
  const { emitToUser, emitOrQueueToUser, roomMembers, withRoomLock } = shared;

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
      !Number.isInteger(amount) ||
      (amount as number) < 0
    ) {
      return;
    }

    await withRoomLock(roomId, async () => {
      const epoch = await currentEpoch(roomId);
      if (epoch === null) return;
      const row = await db.loan.findUnique({ where: { id: debtId } });
      if (
        !row ||
        row.roomId !== roomId ||
        row.voyageEpoch !== epoch ||
        row.borrowerId !== s.userId
      ) {
        return;
      }
      await db.loan.delete({ where: { id: debtId } });
      const loan = toLoanSummary(row);
      shared.noteSettlement(roomId);

      if ((amount as number) > 0) {
        emitOrQueueToUser(
          loan.redirectToUserId ?? loan.lenderId,
          roomId,
          "aid:repaid",
          {
            roomId,
            debtId,
            amount,
            fromUserId: s.userId,
            fromName: s.user.displayName,
          },
        );
      }
      if (loan.redirectToName) {
        emitOrQueueToUser(loan.lenderId, roomId, "aid:redirected", {
          roomId,
          debtId,
          redirectedToName: loan.redirectToName,
        });
      }
      resolveBackingFor(shared, roomId, loan, amount as number);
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
          row.lenderId !== s.userId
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
        if (!target) return;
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
    socket.emit("loans:update", {
      roomId: ctx.roomId,
      loans: await listRoomLoans(ctx.roomId),
    });
  });

  safeOn<{ roomId?: string; debtId?: string; amount?: number }>(
    "backing:offer",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const debtId = payload?.debtId;
      const amount = payload?.amount;
      if (!debtId || !Number.isInteger(amount) || (amount as number) < 1) {
        return;
      }

      await withRoomLock(roomId, async () => {
        const epoch = await currentEpoch(roomId);
        const row =
          epoch !== null
            ? await db.loan.findUnique({ where: { id: debtId } })
            : null;
        if (!row || row.roomId !== roomId || row.voyageEpoch !== epoch) {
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
        const updated = await db.loan.update({
          where: { id: debtId },
          data: {
            backerId: s.userId,
            backerName: s.user.displayName,
            backedAmount: accepted,
          },
        });
        await broadcastLoans(shared, roomId, epoch);
        emitToUser(s.userId, "backing:accepted", {
          ...toLoanSummary(updated),
          roomId,
        });
      });
    },
  );
}
