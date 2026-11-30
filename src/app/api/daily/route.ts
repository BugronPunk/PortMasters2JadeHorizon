// [HORIZON 10] GET /api/daily: today's Daily Voyage, this captain's attempt,
// and the day's board among captains they have sailed with.
// POST /api/daily: start the day's attempt, once.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/apiAuth";
import { PUBLIC_USER_SELECT } from "@/lib/publicUser";
import {
  generateRoomCode,
  ROOM_SUMMARY_INCLUDE,
  roomSummary,
} from "@/lib/rooms";
import { utcDayKey } from "@/lib/game/checkin";
import {
  dailyVoyageFor,
  dailyDateLabel,
  rankDailyResults,
} from "@/lib/game/daily";
import {
  describeDemand,
  rollAssessmentSchedule,
} from "@/lib/game/engine/horizon";
import { edictById, originById } from "@/lib/game/constants";
import { normalizeDifficulty } from "@/lib/game/difficulty";

// The attempt row is the source of truth for "one a day". It is inserted in
// the same transaction as the room, so a captain either has both or neither.
export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dayKey = utcDayKey();
  const voyage = dailyVoyageFor(dayKey);
  const difficulty = normalizeDifficulty(voyage.difficulty);
  const origin = originById(voyage.origin);

  const [result, room] = await Promise.all([
    db.dailyResult.findUnique({
      where: { userId_dayKey: { userId: user.id, dayKey } },
    }),
    db.room.findFirst({
      where: { dailyKey: dayKey, members: { some: { userId: user.id } } },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  // The first Assessment, drawn from the same seed and stream the voyage
  // itself will use, so the card names the demand the assessor will hold the
  // captain to.
  const first = rollAssessmentSchedule(voyage.seedBase, difficulty, 0)[0];
  const firstEdict = first ? edictById(first.edict) : undefined;
  const firstAssessment = first
    ? {
        round: first.round,
        leg: first.leg,
        demand: first.demand,
        description: describeDemand(first.demand),
        descriptionZh: describeDemand(first.demand, "zh"),
        edict: {
          id: first.edict,
          name: firstEdict?.name ?? "Imperial Edict",
          nameZh: firstEdict?.nameZh ?? "朝廷敕令",
          icon: firstEdict?.icon ?? "📜",
          desc: firstEdict?.desc ?? "",
          descZh: firstEdict?.descZh ?? "",
        },
      }
    : null;

  // At launch the board only names captains this account has actually sailed
  // with, read from the Almanac's voyage records. A public board waits for
  // server replay, which is the trust boundary the plan records.
  const sharedRooms = await db.voyageRecord.findMany({
    where: { userId: user.id },
    select: { roomId: true },
    distinct: ["roomId"],
  });
  const roomIds = sharedRooms.map((r) => r.roomId);
  const mates = roomIds.length
    ? await db.voyageRecord.findMany({
        where: { roomId: { in: roomIds }, userId: { not: user.id } },
        select: { userId: true },
        distinct: ["userId"],
        take: 200,
      })
    : [];
  const boardIds = [user.id, ...mates.map((m) => m.userId)];
  const rows = await db.dailyResult.findMany({
    where: { dayKey, userId: { in: boardIds } },
    include: { user: { select: PUBLIC_USER_SELECT } },
    take: 200,
  });
  const ranked = rankDailyResults(
    rows.map((row) => ({
      userId: row.userId,
      legsCleared: row.legsCleared,
      reputation: row.reputation,
      gold: row.gold,
      displayName: row.user.displayName,
      username: row.user.username,
      avatarHue: row.user.avatarHue,
      outcome: row.outcome,
      completed: row.completed,
    })),
  );
  const board = ranked.map((row, index) => ({
    ...row,
    rank: index + 1,
    isMe: row.userId === user.id,
  }));

  return NextResponse.json({
    dayKey,
    label: dailyDateLabel(dayKey),
    difficulty,
    origin: {
      id: origin.id,
      name: origin.name,
      nameZh: origin.nameZh,
      icon: origin.icon,
      loadout: origin.loadout,
      loadoutZh: origin.loadoutZh,
      rule: origin.rule,
      ruleZh: origin.ruleZh,
    },
    seedBase: voyage.seedBase,
    firstAssessment,
    attemptUsed: Boolean(result),
    completed: Boolean(result?.completed),
    canStart: !result,
    canResume: Boolean(room),
    roomId: room?.id ?? null,
    progress: result
      ? {
          legsCleared: result.legsCleared,
          reputation: result.reputation,
          gold: result.gold,
          outcome: result.outcome,
          completed: result.completed,
        }
      : null,
    board,
  });
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dayKey = utcDayKey();
  const voyage = dailyVoyageFor(dayKey);

  const prior = await db.dailyResult.findUnique({
    where: { userId_dayKey: { userId: user.id, dayKey } },
  });
  if (prior) {
    const room = await db.room.findFirst({
      where: { dailyKey: dayKey, members: { some: { userId: user.id } } },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(
      {
        error: room
          ? "Today's Daily Voyage is already under way. Resume it from the Lobby."
          : "Today's Daily Voyage has already been sailed. A new one comes at the next UTC day.",
        roomId: room?.id ?? null,
        resumable: Boolean(room),
      },
      { status: 409 },
    );
  }

  try {
    const room = await db.$transaction(async (tx) => {
      // The unique (userId, dayKey) row is written with the room, so two
      // simultaneous requests cannot both win. The second hits the unique
      // constraint and rolls its room back with it.
      await tx.dailyResult.create({
        data: {
          userId: user.id,
          dayKey,
          difficulty: voyage.difficulty,
          origin: voyage.origin,
        },
      });
      const created = await tx.room.create({
        data: {
          code: generateRoomCode(),
          name: voyage.name,
          hostId: user.id,
          // A daily is one captain's own attempt, never listed and never
          // joined. It is still a Horizon Voyage in every other respect.
          isPublic: false,
          mode: "horizon",
          solo: true,
          origin: voyage.origin,
          seal: 0,
          sharedChart: false,
          dailyKey: dayKey,
          difficulty: voyage.difficulty,
          members: { create: [{ userId: user.id }] },
        },
        include: ROOM_SUMMARY_INCLUDE,
      });
      return created;
    });
    return NextResponse.json({ room: roomSummary(room) });
  } catch (e) {
    // A concurrent start lost the race. Recover the winner's room so the
    // client can resume instead of reporting a faceless failure.
    const known =
      e && typeof e === "object" && "code" in e && e.code === "P2002";
    if (known) {
      const room = await db.room.findFirst({
        where: {
          dailyKey: dayKey,
          members: { some: { userId: user.id } },
        },
        select: { id: true },
      });
      return NextResponse.json(
        {
          error: "Today's Daily Voyage is already under way.",
          roomId: room?.id ?? null,
          resumable: Boolean(room),
        },
        { status: 409 },
      );
    }
    console.error("[daily] could not start the day's voyage", e);
    return NextResponse.json(
      { error: "The daily voyage could not set sail. Try again." },
      { status: 500 },
    );
  }
}
