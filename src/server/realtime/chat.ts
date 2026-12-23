// =====================================================================
// PortMasters 2: Jade Horizon: harbor, lobby and direct chat
// Also the host's mutes [MANIFEST 14: Harbor Watch], which last for one
// voyage.
// =====================================================================
import { db } from "../../lib/db";
import { PUBLIC_USER_SELECT, publicUser } from "../../lib/publicUser";
import type { RealtimeShared, RoomSocketTools } from "./context";

export function registerChatHandlers(
  shared: RealtimeShared,
  {
    socket,
    safeOn,
    ensureAuthed,
    requireRoomSocket,
    requireHost,
  }: RoomSocketTools,
  roomMutedUsers: Map<string, Set<string>>,
  emitRoomMembers: (roomId: string) => Promise<void>,
) {
  const { io, emitToUser } = shared;

  safeOn<{ roomId?: string; content?: string }>(
    "chat:room",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx) return;
      const { s, roomId } = ctx;
      const content = (payload?.content ?? "").trim();
      if (!content || content.length > 1000) return;
      if (roomMutedUsers.get(roomId)?.has(s.userId)) {
        socket.emit("chat:muted", { roomId });
        return;
      }
      const member = await db.roomMember.findUnique({
        where: { userId_roomId: { userId: s.userId, roomId } },
        select: { id: true },
      });
      if (!member) return;

      const msg = await db.message.create({
        data: { roomId, senderId: s.userId, recipientId: null, content },
        include: { sender: { select: PUBLIC_USER_SELECT } },
      });
      io.to(`room:${roomId}`).emit("chat:room", {
        roomId,
        message: {
          id: msg.id,
          content: msg.content,
          createdAt: msg.createdAt,
          sender: publicUser(msg.sender),
        },
      });
    },
  );

  safeOn<{ content?: string }>("chat:lobby", async (payload) => {
    const s = await ensureAuthed();
    if (!s) return;
    const content = (payload?.content ?? "").trim();
    if (!content || content.length > 1000) return;
    const msg = await db.message.create({
      data: { roomId: null, senderId: s.userId, recipientId: null, content },
      include: { sender: { select: PUBLIC_USER_SELECT } },
    });
    io.to("lobby").emit("chat:lobby", {
      message: {
        id: msg.id,
        content: msg.content,
        createdAt: msg.createdAt,
        sender: publicUser(msg.sender),
      },
    });
  });

  safeOn<{ recipientId?: string; content?: string }>(
    "chat:dm",
    async (payload) => {
      const s = await ensureAuthed();
      if (!s) return;
      const recipientId = payload?.recipientId;
      const content = (payload?.content ?? "").trim();
      if (
        !recipientId ||
        !content ||
        recipientId === s.userId ||
        content.length > 1000
      ) {
        return;
      }
      const recipient = await db.user.findUnique({
        where: { id: recipientId },
        select: { id: true },
      });
      if (!recipient) return;

      const msg = await db.message.create({
        data: { roomId: null, senderId: s.userId, recipientId, content },
        include: {
          sender: { select: PUBLIC_USER_SELECT },
          recipient: { select: PUBLIC_USER_SELECT },
        },
      });
      const messagePayload = {
        id: msg.id,
        content: msg.content,
        createdAt: msg.createdAt,
        sender: publicUser(msg.sender),
        recipient: publicUser(msg.recipient!),
        mine: false,
      };
      socket.emit("chat:dm", { ...messagePayload, mine: true });
      emitToUser(recipientId, "chat:dm", messagePayload);
    },
  );

  safeOn<{ roomId?: string; targetUserId?: string }>(
    "chat:mute",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx || !payload?.targetUserId) return;
      const room = await requireHost(
        ctx.roomId,
        ctx.s.userId,
        "Only the host can mute a captain.",
      );
      if (!room || payload.targetUserId === room.hostId) return;
      let set = roomMutedUsers.get(ctx.roomId);
      if (!set) {
        set = new Set();
        roomMutedUsers.set(ctx.roomId, set);
      }
      set.add(payload.targetUserId);
      await emitRoomMembers(ctx.roomId);
    },
  );

  safeOn<{ roomId?: string; targetUserId?: string }>(
    "chat:unmute",
    async (payload) => {
      const ctx = await requireRoomSocket(payload);
      if (!ctx || !payload?.targetUserId) return;
      const room = await requireHost(ctx.roomId, ctx.s.userId, null);
      if (!room) return;
      const set = roomMutedUsers.get(ctx.roomId);
      if (!set || !set.delete(payload.targetUserId)) return;
      if (set.size === 0) roomMutedUsers.delete(ctx.roomId);
      await emitRoomMembers(ctx.roomId);
    },
  );
}
