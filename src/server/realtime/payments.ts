// A peer transfer has two commits: the shared action and the captain's save.
// Keep the exact socket result on the seat between them, including its Age
// and amounts. An offline client may miss both the action and its first replay.
import type { Prisma } from "../../../generated/prisma";
import type { BarterOffer } from "../../lib/realtimeTypes";
import type { GameState } from "../../lib/game/types";

export type Payment = {
  userId: string;
  receipt: string;
  event:
    | "barter:fulfilled"
    | "aid:granted"
    | "aid:repaid"
    | "aid:redirected"
    | "backing:accepted"
    | "backing:resolved"
    | "backing:covered"
    | "venture:contributed"
    | "venture:settled";
  payload: object;
};

function outstanding(raw: string | null, receipts: unknown): Payment[] {
  if (!raw) return [];
  const paid = new Set(Array.isArray(receipts) ? receipts : []);
  return (JSON.parse(raw) as Payment[]).filter((p) => !paid.has(p.receipt));
}

// The sender can miss a receipt for longer than the local button lock.
// Reserve outgoing commitments until each debit reaches the save. Seller
// escrow already removed from the hold must never be charged a second time.
export function coversPayments(
  game: Partial<GameState>,
  raw: string | null,
  additional: number | Payment = 0,
) {
  const due = outstanding(raw, game.tradeReceipts);
  const costs = new Map<string, number>();
  const reserve = (item: string, amount: number) =>
    costs.set(item, (costs.get(item) ?? 0) + amount);
  if (typeof additional === "object") due.push(additional);
  else if (additional) reserve("Gold", additional);
  for (const payment of due) {
    const payload = payment.payload as Record<string, unknown>;
    if (payment.event === "aid:granted" && payload.helperId === payment.userId)
      reserve("Gold", Number(payload.amount));
    if (payment.event === "backing:accepted")
      reserve("Gold", Number(payload.backedAmount));
    if (payment.event === "venture:contributed")
      reserve("Gold", Number(payload.accepted));
    if (payment.event === "barter:fulfilled") {
      const offer = payload.offer as BarterOffer;
      if (payment.userId === payload.accepterId)
        reserve(offer.requestItem, offer.requestAmount);
      else if (!game.barterEscrow?.some((lot) => lot.id === offer.id))
        reserve(offer.offerItem, offer.offerAmount);
    }
  }
  for (const [item, amount] of costs) {
    const owned = item === "Gold" ? game.money : game.inventory?.[item];
    if (typeof owned !== "number" || !Number.isFinite(owned) || owned < amount)
      return false;
  }
  return true;
}

export const PAYMENT_UNAVAILABLE =
  "Check the available Gold and wait for the next save before trying again.";

// A REST departure can commit while a socket action waits for the room
// lock. Check the seats in the same transaction that spends their Gold.
export async function paymentParticipants(
  tx: Prisma.TransactionClient,
  roomId: string,
  voyageEpoch: number,
  userIds: string[],
  spend?: { userId: string; gold: number },
) {
  const members = await tx.roomMember.findMany({
    where: { roomId, room: { voyageEpoch }, userId: { in: userIds } },
    select: { userId: true, pendingPayments: !!spend },
  });
  const seats = new Set(members.map((m) => m.userId));
  if (spend && seats.has(spend.userId)) {
    const sender = members.find((m) => m.userId === spend.userId)!;
    const save = await tx.gameState.findUnique({
      where: { userId_roomId: { roomId, userId: spend.userId } },
      select: { data: true },
    });
    // Before the first autosave only the client knows the starting purse.
    // Wait for that save before accepting another outstanding commitment.
    if (
      !coversPayments(
        save ? JSON.parse(save.data) : {},
        sender.pendingPayments,
        save ? spend.gold : 0,
      )
    )
      seats.delete(spend.userId);
  }
  return seats;
}

// A buyer can accept another offer before hearing back about the first.
// Verify both saves under the same room lock as the two new receipts.
export async function canExchange(
  tx: Prisma.TransactionClient,
  roomId: string,
  payments: Payment[],
) {
  const where = { roomId, userId: { in: payments.map((p) => p.userId) } };
  const saves = await tx.gameState.findMany({
    where,
    select: { userId: true, data: true },
  });
  const seats = await tx.roomMember.findMany({
    where,
    select: { userId: true, pendingPayments: true },
  });
  return saves.every(({ userId, data }) => {
    const seat = seats.find((s) => s.userId === userId);
    const payment = payments.find((p) => p.userId === userId);
    return (
      seat &&
      payment &&
      coversPayments(JSON.parse(data), seat.pendingPayments, payment)
    );
  });
}

// Called inside the transaction that creates or closes a transfer.
// Membership deletion drops that seat's claims and restart clears the column.
export async function rememberPayments(
  tx: Prisma.TransactionClient,
  roomId: string,
  voyageEpoch: number,
  payments: Payment[],
) {
  if (!payments.length) return 0;
  const members = await tx.roomMember.findMany({
    where: {
      roomId,
      room: { voyageEpoch },
      userId: { in: payments.map((p) => p.userId) },
    },
    select: { id: true, userId: true, pendingPayments: true },
  });
  for (const seat of members) {
    const added = payments.filter((p) => p.userId === seat.userId);
    const pending = seat.pendingPayments
      ? JSON.parse(seat.pendingPayments)
      : [];
    await tx.roomMember.update({
      where: { id: seat.id },
      data: { pendingPayments: JSON.stringify([...pending, ...added]) },
    });
  }
  return members.length;
}

export function hasPendingBarter(raw: string | null) {
  return outstanding(raw, []).some((p) => p.event === "barter:fulfilled");
}

// The heartbeat only suppresses duplicate packets, never removes a payment.
// It is sent after hydration, even when a captain remains on the same screen.
export function replayPayments(
  socket: { emit: (event: string, payload: object) => unknown },
  raw: string | null,
  receipts: unknown,
  voyageEpoch?: number,
) {
  const due = outstanding(raw, receipts);
  // Restart clears this column. Older receipts without an epoch inherit
  // the one read with the seat, while a recorded epoch always wins.
  for (const p of due)
    socket.emit(
      p.event,
      voyageEpoch === undefined ? p.payload : { voyageEpoch, ...p.payload },
    );
  return due.length;
}

// Only a committed save acknowledges the receipts permanently.
export async function acknowledgePayments(
  tx: Prisma.TransactionClient,
  member: { id: string; pendingPayments: string | null },
  receipts: unknown,
) {
  if (!member.pendingPayments) return;
  const due = outstanding(member.pendingPayments, receipts);
  const remaining = due.length ? JSON.stringify(due) : null;
  if (member.pendingPayments !== remaining)
    await tx.roomMember.update({
      where: { id: member.id },
      data: { pendingPayments: remaining },
    });
}
