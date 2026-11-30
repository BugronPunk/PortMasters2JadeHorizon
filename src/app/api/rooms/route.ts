// GET /api/rooms: list public rooms (with member counts)
// POST /api/rooms: create a room
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/apiAuth";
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
import { normalizeOrigin } from "@/lib/game/constants";
import { parseStatsByDifficulty, sealsUnlockedFor } from "@/lib/game/legacy";
import { MAX_SEAL, normalizeSeal, sealName } from "@/lib/game/seals";

export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rooms = await db.room.findMany({
    where: { isPublic: true },
    include: ROOM_SUMMARY_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ rooms: rooms.map(roomSummary) });
}

const CreateSchema = z.object({
  name: z.string().min(1).max(40),
  isPublic: z.boolean().optional().default(true),
  // Any unknown value is coerced to the entry tier by normalizeDifficulty.
  difficulty: z.string().optional(),
  // [HORIZON 01] "classic" or "horizon"; anything else reads as classic.
  mode: z.string().optional(),
  // [HORIZON 01] A solo voyage: always a private Horizon Voyage.
  solo: z.boolean().optional().default(false),
  // [HORIZON 07] The solo captain's origin. Anything unknown reads as the
  // Free Trader, the one origin that changes nothing.
  origin: z.string().optional(),
  // [HORIZON 08] The room's Jade Seal, 0 for none. The host's own record on
  // this tier decides the highest one they may pick.
  seal: z.number().int().min(0).max(MAX_SEAL).optional(),
  // [HORIZON 10] A shared Sea Chart for a multiplayer Horizon room.
  sharedChart: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 },
    );
  }
  const { name, solo } = parsed.data;
  // A solo voyage is always a private Horizon Voyage, whatever else the
  // request said: the classic voyage keeps its two captain minimum, and a
  // solo room is never listed.
  const isPublic = solo ? false : parsed.data.isPublic;
  const mode = solo ? "horizon" : normalizeVoyageMode(parsed.data.mode);
  // [HORIZON 07] Only a solo room carries an origin of its own: in a
  // multiplayer room each captain picks theirs on the Welcome screen.
  const origin = solo ? normalizeOrigin(parsed.data.origin) : null;
  const difficulty = normalizeDifficulty(parsed.data.difficulty);
  // [HORIZON 08] Only a Horizon Voyage can carry a seal. The host's highest
  // completed seal on this tier is the ceiling, checked here rather than only
  // in the picker so a hand written request cannot skip the ladder.
  let seal = mode === "horizon" ? normalizeSeal(parsed.data.seal) : 0;
  if (seal > 0) {
    const legacy = await db.captainLegacy.findUnique({
      where: { userId: user.id },
      select: { statsByDifficulty: true },
    });
    const unlocked = sealsUnlockedFor(
      parseStatsByDifficulty(legacy?.statsByDifficulty),
      difficulty,
    );
    if (seal > unlocked) {
      return NextResponse.json(
        {
          error: `${sealName(seal)} is not yet unlocked on this tier. Complete the seal before it first.`,
        },
        { status: 403 },
      );
    }
  }
  // [HORIZON 10] A shared chart is a multiplayer Horizon setting. A solo
  // voyage has one captain and a classic voyage never charts at all.
  const sharedChart =
    mode === "horizon" && !solo && Boolean(parsed.data.sharedChart);

  const room = await db.room.create({
    data: {
      code: generateRoomCode(),
      name: normalizeRoomName(name),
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
