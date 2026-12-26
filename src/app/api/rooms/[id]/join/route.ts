// POST /api/rooms/[id]/join: join a room by its id (joining by code is
// POST /api/rooms/join). Both share joinRoom in src/lib/rooms.ts.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/apiAuth";
import { joinRoom } from "@/lib/rooms";
import { confirmQuickStartSeat } from "@/server/quickStartQueue";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { id } = await params;

  const room = await db.room.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!room) return jsonError("Harbor not found", 404);

  const joined = await joinRoom(user.id, room);
  if (!joined.ok) return jsonError(joined.error, 403);
  // The Lobby cancels outstanding searches when the captain enters
  // manually. Keep the seat if that search found this very harbor.
  await confirmQuickStartSeat(user.id, room.id);
  return NextResponse.json({ room: joined.room });
}
