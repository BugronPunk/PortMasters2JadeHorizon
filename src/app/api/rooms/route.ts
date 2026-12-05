// GET /api/rooms: list public rooms (with member counts)
// POST /api/rooms: create a room
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, parseJsonBody, requireAuth } from "@/lib/apiAuth";
import {
  generateRoomCode,
  ROOM_SUMMARY_INCLUDE,
  roomSummary,
} from "@/lib/rooms";
import { normalizeRoomName } from "@/lib/utils";
import {
  normalizeDifficulty,
  normalizeVoyageMode,
} from "@/lib/game/difficulty";
import {
  normalizeOrigin,
  originById,
  originUnlocked,
} from "@/lib/game/constants";
import { parseStatsByDifficulty, sealsUnlockedFor } from "@/lib/game/legacy";
import { MAX_SEAL, normalizeSeal, sealName } from "@/lib/game/seals";

export async function GET() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const rooms = await db.room.findMany({
    where: { isPublic: true },
    include: ROOM_SUMMARY_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ rooms: rooms.map(roomSummary) });
}

const CreateSchema = z.object({
  name: z
    .string()
    .min(1, "Harbor name must not be blank.")
    .max(40, "Harbor names can be at most 40 characters."),
  isPublic: z.boolean().optional().default(true),
  difficulty: z.string().optional(),
  mode: z.string().optional(),
  solo: z.boolean().optional().default(false),
  origin: z.string().optional(),
  seal: z.number().int().min(0).max(MAX_SEAL).optional(),
  sharedChart: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const parsed = await parseJsonBody(req, CreateSchema);
  if (!parsed.ok) return parsed.response;

  const { name, solo } = parsed.data;
  const normalizedName = normalizeRoomName(name);
  if (!normalizedName) {
    return jsonError("Harbor name must not be blank.", 400);
  }
  const isPublic = solo ? false : parsed.data.isPublic;
  const mode = solo ? "horizon" : normalizeVoyageMode(parsed.data.mode);
  const origin = solo ? normalizeOrigin(parsed.data.origin) : null;
  const difficulty = normalizeDifficulty(parsed.data.difficulty);
  const seal = mode === "horizon" ? normalizeSeal(parsed.data.seal) : 0;

  if (seal > 0 || (origin && origin !== "free_trader")) {
    const legacy = await db.captainLegacy.findUnique({
      where: { userId: user.id },
      select: { renownLevel: true, statsByDifficulty: true },
    });
    if (origin && !originUnlocked(origin, legacy?.renownLevel ?? 1)) {
      const def = originById(origin);
      return jsonError(
        `${def.name} unlocks at Renown Level ${def.unlockLevel}.`,
        403,
      );
    }
    if (seal > 0) {
      const unlocked = sealsUnlockedFor(
        parseStatsByDifficulty(legacy?.statsByDifficulty),
        difficulty,
      );
      if (seal > unlocked) {
        return jsonError(
          `${sealName(seal)} is not yet unlocked on this tier. Complete the seal before it first.`,
          403,
        );
      }
    }
  }
  const sharedChart =
    mode === "horizon" && !solo && Boolean(parsed.data.sharedChart);

  const room = await db.room.create({
    data: {
      code: generateRoomCode(),
      name: normalizedName,
      hostId: user.id,
      isPublic,
      mode,
      solo,
      origin,
      seal,
      sharedChart,
      difficulty,
      members: { create: [{ userId: user.id }] },
    },
    include: ROOM_SUMMARY_INCLUDE,
  });

  return NextResponse.json({ room: roomSummary(room) });
}
