// POST /api/rooms/join: join a room by its six character code
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, parseJsonBody, requireAuth } from "@/lib/apiAuth";
import { joinRoom, ROOM_CODE_LENGTH } from "@/lib/rooms";
import { confirmQuickStartSeat } from "@/server/quickStartQueue";

const Schema = z.object({ code: z.string().length(ROOM_CODE_LENGTH) });

export async function POST(req: NextRequest) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  const parsed = await parseJsonBody(
    req,
    Schema,
    `A ${ROOM_CODE_LENGTH} character harbor code is required`,
  );
  if (!parsed.ok) return parsed.response;

  const code = parsed.data.code.toUpperCase();
  const room = await db.room.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!room) return jsonError("No harbor exists with that code", 404);

  const joined = await joinRoom(user.id, room, { code });
  if (!joined.ok) return jsonError(joined.error, 403);
  await confirmQuickStartSeat(user.id, room.id);
  return NextResponse.json({ room: joined.room });
}
