// GET /api/game/state?roomId=...: load my saved game state for a room
// PUT /api/game/state: save my game state for a room
import { NextRequest, NextResponse } from "next/server";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  acknowledgePayments,
  coversPayments,
} from "@/server/realtime/payments";
import { jsonError, parseJsonBody, requireAuth } from "@/lib/apiAuth";
import {
  checkSave,
  describeFindings,
  snapshotFromSave,
} from "@/lib/game/integrity";
import { fleetFlagOn, fleetRoomRefusal } from "@/lib/game/fleet/charter";
import { fleetLaunch } from "@/server/realtime/fleet";
import { dailyProgressFromSave } from "@/lib/game/daily";

export async function GET(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const roomId = req.nextUrl.searchParams.get("roomId");
  if (!roomId) return NextResponse.json({ state: null });

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: {
      hostId: true,
      started: true,
      currentRound: true,
      currentPhase: true,
      voyageEpoch: true,
      difficulty: true,
      mode: true,
      solo: true,
      origin: true,
      seal: true,
      sharedChart: true,
      dailyKey: true,
      members: {
        where: { userId: user.id },
        select: {
          user: { select: { legacy: { select: { renownLevel: true } } } },
        },
      },
      gameStates: { where: { userId: user.id }, select: { data: true } },
    },
  });
  if (!room) return jsonError("Harbor not found", 404);
  if (room.members.length === 0) {
    return jsonError("Not a member of that harbor", 403);
  }

  const state = room.gameStates[0];
  const fleet =
    room.started &&
    fleetFlagOn(process.env.FLEET_ENABLED) &&
    !fleetRoomRefusal(room)
      ? await fleetLaunch(roomId, room.voyageEpoch)
      : null;

  const checkpoint = !state
    ? {
        currentRound: room.currentRound,
        currentPhase: room.currentPhase,
        voyageEpoch: room.voyageEpoch,
        ...(fleet?.chartered
          ? { fleetStartPenalty: fleet.fleetStartPenalty }
          : {}),
      }
    : null;

  return NextResponse.json({
    state: state?.data ?? null,
    renownLevel: room.members[0].user.legacy?.renownLevel ?? 1,
    checkpoint,
    difficulty: room.difficulty,
    mode: room.mode,
    solo: room.solo,
    origin: room.origin,
    seal: room.seal,
    sharedChart: room.sharedChart,
    fleetActive: fleet?.chartered ?? false,
    dailyKey: room.dailyKey,
  });
}

const SaveSchema = z.object({
  roomId: z.string().min(1),
  data: z
    .object({ saveRevision: z.number().int().nonnegative().optional() })
    .catchall(z.any()),
});

export async function PUT(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const parsed = await parseJsonBody(req, SaveSchema, "Invalid input");
  if (!parsed.ok) return parsed.response;
  const { roomId, data } = parsed.data;

  // A delayed autosave must never restore the previous voyage after a
  // restart. Check the epoch in the same transaction as the write.
  return db.$transaction(async (tx) => {
    const member = await tx.roomMember.findUnique({
      where: { userId_roomId: { userId: user.id, roomId } },
    });
    if (!member) return jsonError("Not a member of that harbor", 403);

    const room = await tx.room.findUnique({
      where: { id: roomId },
      select: {
        currentRound: true,
        currentPhase: true,
        dailyKey: true,
        voyageEpoch: true,
      },
    });
    if (!room || (data.voyageEpoch ?? 0) !== room.voyageEpoch) {
      return jsonError("This voyage was restarted. Reload to rejoin it.", 409);
    }
    const snapshot = snapshotFromSave(data);
    const verdict = snapshot
      ? checkSave(snapshot, room.currentRound)
      : { plausible: true, severity: "ok" as const, findings: [] };

    const json = JSON.stringify(data);
    const existing = await tx.gameState.findUnique({
      where: { userId_roomId: { userId: user.id, roomId } },
      select: { integritySeverity: true, data: true },
    });
    const prior = existing ? JSON.parse(existing.data) : {};
    // A slower autosave must never erase a newer action. Repeating the same
    // snapshot (e.g. a manual save while autosave is in flight) is fine.
    const revision = data.saveRevision ?? 0;
    const last = prior.saveRevision ?? 0;
    // Revision numbers are local to each tab. A busier stale tab can still
    // be missing a paid milestone or be playing a voyage that already ended.
    const reopensEnding =
      room.currentPhase === "concluded" &&
      (prior.phase === "endgame" || prior.phase === "bankruptcy") &&
      (data.phase !== prior.phase || (prior.gameOver && !data.gameOver));
    if (
      reopensEnding ||
      (prior.docksRewardClaimed && !data.docksRewardClaimed) ||
      revision < last ||
      (revision === last && last > 0 && !isDeepStrictEqual(prior, data))
    ) {
      return jsonError("A newer save is available. Reload to rejoin.", 409);
    }
    // Another tab can have a higher revision without a settled trade.
    // Once its payment is pruned, the receipt is the only durable record.
    if (Array.isArray(prior.tradeReceipts)) {
      const paid = new Set(
        Array.isArray(data.tradeReceipts) ? data.tradeReceipts : [],
      );
      if (prior.tradeReceipts.some((id: string) => !paid.has(id))) {
        return jsonError("A newer save is available. Reload to rejoin.", 409);
      }
    }
    // Until a receipt is applied, another tab cannot spend the funds that
    // the transfer will debit on replay. Reload the last payable snapshot.
    if (!coversPayments(data, member.pendingPayments)) {
      return jsonError("A newer save is available. Reload to rejoin.", 409);
    }
    // Only the Treasury can add a debit receipt. State based on an older
    // receipt would put the same Gold or goods back in the hold.
    if (!isDeepStrictEqual(prior.fleetDebits, data.fleetDebits)) {
      return jsonError("Fleet transfers changed. Reload to rejoin.", 409);
    }
    const keepExistingImpossible =
      existing?.integritySeverity === "impossible" &&
      verdict.severity !== "impossible";
    const flag =
      verdict.plausible || keepExistingImpossible
        ? {}
        : {
            integritySeverity: verdict.severity,
            integrityNote: describeFindings(verdict.findings),
          };

    if (!verdict.plausible) {
      console.warn(
        `[integrity] ${verdict.severity} save user=${user.id} room=${roomId} ${describeFindings(verdict.findings)}`,
      );
    }

    const record = await tx.gameState.upsert({
      where: { userId_roomId: { userId: user.id, roomId } },
      create: { userId: user.id, roomId, data: json, ...flag },
      update: { data: json, ...flag },
    });
    await acknowledgePayments(tx, member, data.tradeReceipts);

    // Update open Daily Board progress unless this save, or any earlier one,
    // was judged impossible (a suspect save still counts, the same line the
    // voyage conclusion draws), and never overwrite a DailyResult row already
    // sealed by the conclusion.
    const impossible =
      verdict.severity === "impossible" ||
      existing?.integritySeverity === "impossible";
    if (room.dailyKey && !impossible) {
      const progress = dailyProgressFromSave(data);
      await tx.dailyResult.updateMany({
        where: { userId: user.id, dayKey: room.dailyKey, completed: false },
        data: progress,
      });
    }

    return NextResponse.json({ ok: true, updatedAt: record.updatedAt });
  });
}
