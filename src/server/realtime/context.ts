// =====================================================================
// PortMasters 2: Jade Horizon: shared realtime server state & helpers
// =====================================================================
import type { Server } from "socket.io";
import type { PublicUser } from "../../lib/publicUser";
import type { BarterOffer, CaptainStatus } from "../../lib/realtimeTypes";

export type SocketState = {
  userId: string;
  user: PublicUser;
  roomId: string | null;
  authed: boolean;
};

export type Checkpoint = {
  round: number;
  phase: string;
  readyUserIds: Set<string>;
  advancing: boolean;
};

export type PendingDelivery = {
  roomId: string;
  event: string;
  payload: unknown;
};

const MAX_PENDING_PER_USER = 64;

export type RealtimeShared = {
  io: Server;
  sockets: Map<string, SocketState>;
  userSockets: Map<string, Set<string>>;
  pendingDeliveries: Map<string, PendingDelivery[]>;
  emitToUser: (userId: string, event: string, payload: unknown) => void;
  emitOrQueueToUser: (
    userId: string,
    roomId: string,
    event: string,
    payload: unknown,
  ) => void;
  flushPendingDeliveries: (userId: string, roomId: string) => void;
  roomMembers: (roomId: string) => Array<PublicUser & { socketId: string }>;
  latestSocketIdForUser: (userId: string) => string | undefined;
  withRoomLock: <T>(roomId: string, work: () => Promise<T>) => Promise<T>;
  clearPendingForRoom: (roomId: string) => void;
};

export function createRealtimeShared(io: Server): RealtimeShared {
  const sockets = new Map<string, SocketState>();
  const userSockets = new Map<string, Set<string>>();
  const pendingDeliveries = new Map<string, PendingDelivery[]>();
  const roomLocks = new Map<string, Promise<unknown>>();

  function emitToUser(userId: string, event: string, payload: unknown) {
    for (const sid of userSockets.get(userId) ?? []) {
      io.to(sid).emit(event, payload);
    }
  }

  // Delivers to every live socket immediately, or queues the room settlement
  // event for replay when the captain reconnects to this harbor.
  function emitOrQueueToUser(
    userId: string,
    roomId: string,
    event: string,
    payload: unknown,
  ) {
    const sids = userSockets.get(userId);
    if (sids && sids.size > 0) {
      for (const sid of sids) io.to(sid).emit(event, payload);
      return;
    }
    const queue = pendingDeliveries.get(userId) ?? [];
    queue.push({ roomId, event, payload });
    if (queue.length > MAX_PENDING_PER_USER) {
      queue.splice(0, queue.length - MAX_PENDING_PER_USER);
    }
    pendingDeliveries.set(userId, queue);
  }

  function flushPendingDeliveries(userId: string, roomId: string) {
    const queue = pendingDeliveries.get(userId);
    if (!queue || queue.length === 0) return;
    const rest: PendingDelivery[] = [];
    for (const item of queue) {
      if (item.roomId === roomId) {
        emitToUser(userId, item.event, item.payload);
      } else {
        rest.push(item);
      }
    }
    if (rest.length) pendingDeliveries.set(userId, rest);
    else pendingDeliveries.delete(userId);
  }

  function clearPendingForRoom(roomId: string) {
    for (const [uid, queue] of pendingDeliveries) {
      const rest = queue.filter((item) => item.roomId !== roomId);
      if (rest.length) pendingDeliveries.set(uid, rest);
      else pendingDeliveries.delete(uid);
    }
  }

  function latestSocketIdForUser(userId: string): string | undefined {
    let latest: string | undefined;
    for (const sid of userSockets.get(userId) ?? []) {
      latest = sid;
    }
    return latest;
  }

  // One roster entry per captain, picking the user's most recently connected
  // socket in this room rather than scanning every socket server wide.
  function roomMembers(
    roomId: string,
  ): Array<PublicUser & { socketId: string }> {
    const members: Array<PublicUser & { socketId: string }> = [];
    for (const [userId, sids] of userSockets) {
      let matched: { user: PublicUser; socketId: string } | null = null;
      for (const sid of sids) {
        const st = sockets.get(sid);
        if (st && st.roomId === roomId) {
          matched = { user: st.user, socketId: sid };
        }
      }
      if (matched)
        members.push({ ...matched.user, socketId: matched.socketId });
    }
    return members;
  }

  // Serializes DB read/modify/write sequences for a single room (loans,
  // ventures) so concurrent socket requests cannot interleave or drop updates.
  async function withRoomLock<T>(
    roomId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const previous = roomLocks.get(roomId) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(work);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    roomLocks.set(roomId, tail);
    void tail.then(() => {
      if (roomLocks.get(roomId) === tail) roomLocks.delete(roomId);
    });
    return run;
  }

  return {
    io,
    sockets,
    userSockets,
    pendingDeliveries,
    emitToUser,
    emitOrQueueToUser,
    flushPendingDeliveries,
    roomMembers,
    latestSocketIdForUser,
    withRoomLock,
    clearPendingForRoom,
  };
}

// Filters a room's Barter list so private direct offers reach only the poster
// and named recipient.
export function visibleBarterOffers(
  offers: BarterOffer[],
  userId: string,
): BarterOffer[] {
  return offers.filter(
    (o) =>
      !o.targetUserId || o.targetUserId === userId || o.fromUserId === userId,
  );
}

// Shared map list removal helper used by Barter and Aid boards.
export function removeFromListMap<T>(
  map: Map<string, T[]>,
  roomId: string,
  shouldRemove: (item: T) => boolean,
): boolean {
  const list = map.get(roomId);
  if (!list) return false;
  const next = list.filter((item) => !shouldRemove(item));
  if (next.length === list.length) return false;
  if (next.length) map.set(roomId, next);
  else map.delete(roomId);
  return true;
}

export type StatusCache = Map<string, Map<string, CaptainStatus>>;
