// POST /api/rooms/[id]/leave: leave a room
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/apiAuth";
import { realtimeModeration } from "@/lib/admin/bridge";
import { leaveRoomForUser } from "@/lib/rooms";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { id } = await params;

  const result = await leaveRoomForUser(user.id, id);
  realtimeModeration()?.leaveRoomsForUser(user.id, user.displayName, [
    { roomId: id, result },
  ]);

  return NextResponse.json({ ok: true });
}
