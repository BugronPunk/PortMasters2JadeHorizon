// [MANIFEST 11: Captain's Rival] GET /api/rivals/[userId]?roomId=...
//
// Returns the signed in captain's own side of the head to head record with
// another captain, only while both are seated in the named harbor. This is
// deliberately narrower than the public Captain's Legacy lookup: a rivalry
// line is meant to surface between two captains currently in the same room,
// never as an account wide lookup on a stranger.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/apiAuth";
import { rivalStandingFor, rivalryPairFor } from "@/lib/game/rivalry";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { userId } = await params;
  const roomId = req.nextUrl.searchParams.get("roomId");
  if (!roomId) return jsonError("roomId is required", 400);
  const pair = rivalryPairFor(user.id, userId);
  if (!pair) return NextResponse.json({ rival: null });

  const members = await db.roomMember.findMany({
    where: { roomId, userId: { in: [user.id, userId] } },
    select: { userId: true },
  });
  const memberIds = new Set(members.map((m) => m.userId));
  if (!memberIds.has(user.id) || !memberIds.has(userId)) {
    return jsonError("Both captains must be in the same harbor", 403);
  }

  const row = await db.captainRival.findUnique({
    where: {
      userAId_userBId: { userAId: pair.userAId, userBId: pair.userBId },
    },
    select: {
      userAId: true,
      userBId: true,
      meetings: true,
      aWins: true,
      bWins: true,
    },
  });

  return NextResponse.json({ rival: rivalStandingFor(row, user.id) });
}
