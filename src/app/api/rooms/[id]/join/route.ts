// POST /api/rooms/[id]/join: join a room by its id (joining by code is
// POST /api/rooms/join). Both share joinRoom in src/lib/rooms.ts.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/apiAuth";
import { joinRoom, ROOM_SUMMARY_INCLUDE } from "@/lib/rooms";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { id } = await params;

  const room = await db.room.findUnique({
    where: { id },
    include: ROOM_SUMMARY_INCLUDE,
  });
  if (!room) return jsonError("Harbor not found", 404);

  const joined = await joinRoom(user.id, room);
  if (!joined.ok) return jsonError(joined.error, 403);
  return NextResponse.json({ room: joined.room });
}
