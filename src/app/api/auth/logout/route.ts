// POST /api/auth/logout
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { clearSessionCookie, getCurrentUser } from "@/lib/apiAuth";
import { realtimeModeration } from "@/lib/admin/bridge";
import { cancelQuickStart } from "@/server/quickStartQueue";
import {
  leaveRoomForUser,
  roomIdsForUser,
  type LeaveRoomResult,
} from "@/lib/rooms";

export async function POST() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;

  const user = await getCurrentUser();
  if (user && token) {
    await cancelQuickStart(user.id);
    // Solo and Daily voyages can resume after signing back in. A crew only
    // loses this seat if no other sign-in is still aboard.
    const rooms = await roomIdsForUser(user.id, { multiplayerOnly: true });
    const realtime = realtimeModeration();
    const outcomes = await db.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { token } });
      const active = realtime?.otherSessionRooms?.(user.id, token);
      const left: Array<{ roomId: string; result: LeaveRoomResult }> = [];
      for (const roomId of rooms) {
        if (active?.has(roomId)) continue;
        left.push({
          roomId,
          result: await leaveRoomForUser(user.id, roomId, tx),
        });
      }
      return left;
    });
    realtime?.leaveRoomsForUser(user.id, user.displayName, outcomes, token);
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", clearSessionCookie());
  return res;
}
