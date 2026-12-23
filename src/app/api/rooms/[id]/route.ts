// GET /api/rooms/[id]: room detail (members, recent room chat)
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/apiAuth";
import { PUBLIC_USER_SELECT, publicUser } from "@/lib/publicUser";
import { ROOM_SUMMARY_INCLUDE, roomSummary } from "@/lib/rooms";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { id } = await params;

  const room = await db.room.findUnique({
    where: { id },
    include: {
      ...ROOM_SUMMARY_INCLUDE,
      messages: {
        where: { recipientId: null },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { sender: { select: PUBLIC_USER_SELECT } },
      },
    },
  });
  if (!room) return jsonError("Harbor not found", 404);
  if (!room.members.some((m) => m.userId === user.id)) {
    return jsonError("Not a member of that harbor", 403);
  }

  return NextResponse.json({
    room: {
      ...roomSummary(room),
      isMember: true,
    },
    messages: room.messages.reverse().map((m) => ({
      id: m.id,
      content: m.content,
      createdAt: m.createdAt,
      sender: publicUser(m.sender),
    })),
  });
}
