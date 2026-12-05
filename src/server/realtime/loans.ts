// =====================================================================
// PortMasters 2: Jade Horizon: persistent Loan, Backing, and Redirect state
// Reads and writes directly against the Loan table inside the room lock
// (scoped by roomId + voyageEpoch) so server restarts and concurrent
// repayments or backing pledges cannot drift out of sync.
// =====================================================================
import { db } from "../../lib/db";
import { computeBackingResolution } from "../../lib/game/backing";
import type { OutstandingLoan } from "../../lib/realtimeTypes";
import type { RealtimeShared } from "./context";

export function toLoanSummary(row: {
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

export async function broadcastLoans(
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

export function resolveBackingFor(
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
      `[loans] pruned ${staleIds.length} stale loan(s) from prior voyages`,
    );
  }
}
