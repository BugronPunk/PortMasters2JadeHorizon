// POST /api/auth/logout
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { clearSessionCookie, getCurrentUser } from "@/lib/apiAuth";
import { realtimeModeration } from "@/lib/admin/bridge";
import {
  leaveRoomForUser,
  roomIdsForUser,
  type LeaveRoomResult,
} from "@/lib/rooms";

export async function POST() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;

  const user = await getCurrentUser();
  if (user) {
    const outcomes: Array<{ roomId: string; result: LeaveRoomResult }> = [];
    for (const roomId of await roomIdsForUser(user.id)) {
      outcomes.push({
        roomId,
        result: await leaveRoomForUser(user.id, roomId),
      });
    }
    realtimeModeration()?.leaveRoomsForUser(
      user.id,
      user.displayName,
      outcomes,
    );
  }

  if (token) {
    await db.session.deleteMany({ where: { token } }).catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", clearSessionCookie());
  return res;
}
