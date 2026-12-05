// GET /api/messages/dm/[otherUserId]: direct message history with another user
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/apiAuth";
import { PUBLIC_USER_SELECT, publicUser } from "@/lib/publicUser";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ otherUserId: string }> },
) {
  const user = await requireAuth();
  if (user instanceof NextResponse) return user;
  const { otherUserId } = await params;

  if (otherUserId === user.id) {
    return NextResponse.json({ messages: [], other: publicUser(user) });
  }

  const other = await db.user.findUnique({
    where: { id: otherUserId },
    select: PUBLIC_USER_SELECT,
  });
  if (!other) return jsonError("User not found", 404);

  const msgs = await db.message.findMany({
    where: {
      OR: [
        { senderId: user.id, recipientId: otherUserId },
        { senderId: otherUserId, recipientId: user.id },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { sender: { select: PUBLIC_USER_SELECT } },
  });

  return NextResponse.json({
    other,
    messages: msgs.reverse().map((m) => ({
      id: m.id,
      content: m.content,
      createdAt: m.createdAt,
      sender: publicUser(m.sender),
      mine: m.senderId === user.id,
    })),
  });
}
