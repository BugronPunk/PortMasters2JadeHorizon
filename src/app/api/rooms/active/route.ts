// GET /api/rooms/active: the room the current captain is still seated in,
// so a page load can restore them to it. Reads membership from the durable
// RoomMember table (the authority src/server/realtime/phases.ts already
// trusts) rather than persisting a room id on the client.
//
// Returns the room only, without chat history; GameRoom.tsx fetches detail
// and recent messages itself on mount.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/apiAuth";
import { ROOM_SUMMARY_INCLUDE, roomSummary } from "@/lib/rooms";

export async function GET() {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;

  // Nothing stops a captain holding seats in more than one room (RoomMember
  // is unique per user and room, not per user), so pick the seat they took
  // most recently: that is the voyage they were actually sailing.
  const membership = await db.roomMember.findFirst({
    where: { userId: user.id },
    orderBy: { joinedAt: "desc" },
    select: { roomId: true },
  });
  if (!membership) return NextResponse.json({ room: null });

  const room = await db.room.findUnique({
    where: { id: membership.roomId },
    include: ROOM_SUMMARY_INCLUDE,
  });
  // A membership row whose room is gone should not happen (the relation
  // cascades on delete), but report "no active room" rather than a 404: the
  // caller's only real question is whether to restore or show the Lobby.
  if (!room) return NextResponse.json({ room: null });

  return NextResponse.json({ room: roomSummary(room) });
}
