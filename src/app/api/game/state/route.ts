// GET /api/game/state?roomId=...: load my saved game state for a room
// PUT /api/game/state: save my game state for a room
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, parseJsonBody, requireAuth } from "@/lib/apiAuth";
import {
  checkSave,
  describeFindings,
  snapshotFromSave,
} from "@/lib/game/integrity";
import { dailyProgressFromSave } from "@/lib/game/daily";

export async function GET(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const roomId = req.nextUrl.searchParams.get("roomId");
  if (!roomId) return NextResponse.json({ state: null });

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: {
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
      members: { where: { userId: user.id }, select: { id: true } },
    },
  });
  if (!room) return jsonError("Harbor not found", 404);
  if (room.members.length === 0) {
    return jsonError("Not a member of that harbor", 403);
  }

  const state = await db.gameState.findUnique({
    where: { userId_roomId: { userId: user.id, roomId } },
  });

  const checkpoint = !state
    ? {
        currentRound: room.currentRound,
        currentPhase: room.currentPhase,
        voyageEpoch: room.voyageEpoch,
      }
    : null;

  return NextResponse.json({
    state: state?.data ?? null,
    checkpoint,
    difficulty: room.difficulty,
    mode: room.mode,
    solo: room.solo,
    origin: room.origin,
    seal: room.seal,
    sharedChart: room.sharedChart,
    dailyKey: room.dailyKey,
  });
}

const SaveSchema = z.object({
  roomId: z.string().min(1),
  data: z.record(z.string(), z.any()),
});

export async function PUT(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const parsed = await parseJsonBody(req, SaveSchema, "Invalid input");
  if (!parsed.ok) return parsed.response;
  const { roomId, data } = parsed.data;

  const member = await db.roomMember.findUnique({
    where: { userId_roomId: { userId: user.id, roomId } },
  });
  if (!member) return jsonError("Not a member of that harbor", 403);

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: { currentRound: true, dailyKey: true },
  });
  const snapshot = snapshotFromSave(data);
  const verdict = snapshot
    ? checkSave(snapshot, room?.currentRound ?? 1)
    : { plausible: true, severity: "ok" as const, findings: [] };

  const json = JSON.stringify(data);
  const existing = await db.gameState.findUnique({
    where: { userId_roomId: { userId: user.id, roomId } },
    select: { integritySeverity: true },
  });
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

  const record = await db.gameState.upsert({
    where: { userId_roomId: { userId: user.id, roomId } },
    create: { userId: user.id, roomId, data: json, ...flag },
    update: { data: json, ...flag },
  });

  // Update open Daily Board progress unless this save, or any earlier one,
  // was judged impossible (a suspect save still counts, the same line the
  // voyage conclusion draws), and never overwrite a DailyResult row already
  // sealed by the conclusion.
  const impossible =
    verdict.severity === "impossible" ||
    existing?.integritySeverity === "impossible";
  if (room?.dailyKey && !impossible) {
    const progress = dailyProgressFromSave(data);
    await db.dailyResult.updateMany({
      where: { userId: user.id, dayKey: room.dailyKey, completed: false },
      data: progress,
    });
  }

  return NextResponse.json({ ok: true, updatedAt: record.updatedAt });
}
