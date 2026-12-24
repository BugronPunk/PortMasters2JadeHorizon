// =====================================================================
// PortMasters 2: Jade Horizon: shared realtime server state & helpers
// =====================================================================
import type { Server, Socket } from "socket.io";
import type { PublicUser } from "../../lib/publicUser";
import type { CaptainStatus } from "../../lib/realtimeTypes";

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

// What a feature needs to answer one connected socket. Each feature file has
// a register function that takes these and adds its own events.
export type RoomSocketTools = {
  socket: Socket;
  // Listens for an event. A failure inside the handler is logged, never left
  // as an unhandled rejection that could take the whole server down.
  safeOn: <T>(
    event: string,
    handler: (payload: T) => Promise<void> | void,
  ) => void;
  // The signed in captain, or null after telling the socket to sign in.
  ensureAuthed: () => Promise<SocketState | null>;
  // The captain and the harbor they are sitting in, or null when the event
  // names any other harbor.
  requireRoomSocket: (payload?: {
    roomId?: string;
  }) => Promise<{ s: SocketState; roomId: string } | null>;
  // The harbor's row when this captain hosts it. Otherwise null, after
  // sending `errMsg` when there is one.
  requireHost: (
    roomId: string,
    userId: string,
    errMsg: string | null,
  ) => Promise<HostedRoom | null>;
};

type HostedRoom = {
  hostId: string;
  started: boolean;
  solo: boolean;
  mode: string;
  voyageEpoch: number;
  dailyKey: string | null;
};

type PendingDelivery = {
  roomId: string;
  event: string;
  payload: unknown;
};

const MAX_PENDING_PER_USER = 64;

// Long enough for a payment to reach a captain on a slow link, and for their
// new figures to come back.
const SETTLEMENT_REPORT_MS = 1500;

export type RealtimeShared = {
  io: Server;
  sockets: Map<string, SocketState>;
  userSockets: Map<string, Set<string>>;
  emitToUser: (userId: string, event: string, payload: unknown) => void;
  emitOrQueueToUser: (
    userId: string,
    roomId: string,
    event: string,
    payload: unknown,
  ) => void;
  flushPendingDeliveries: (userId: string, roomId: string) => void;
  roomMembers: (roomId: string) => PublicUser[];
  latestSocketIdForUser: (userId: string) => string | undefined;
  withRoomLock: <T>(roomId: string, work: () => Promise<T>) => Promise<T>;
  // A loan or a backing just paid somebody, whose own client has yet to add
  // it up and report back. settlingFor is how long to give them, or 0.
  noteSettlement: (roomId: string) => void;
  settlingFor: (roomId: string) => number;
  clearPendingForRoom: (roomId: string) => void;
};

export function createRealtimeShared(io: Server): RealtimeShared {
  const sockets = new Map<string, SocketState>();
  const userSockets = new Map<string, Set<string>>();
  const pendingDeliveries = new Map<string, PendingDelivery[]>();
  const roomLocks = new Map<string, Promise<unknown>>();
  const lastSettlement = new Map<string, number>();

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

  function noteSettlement(roomId: string) {
    lastSettlement.set(roomId, Date.now());
  }

  function settlingFor(roomId: string): number {
    const at = lastSettlement.get(roomId);
    if (at === undefined) return 0;
    const left = at + SETTLEMENT_REPORT_MS - Date.now();
    if (left > 0) return left;
    lastSettlement.delete(roomId);
    return 0;
  }

  function clearPendingForRoom(roomId: string) {
    lastSettlement.delete(roomId);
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

  // One roster entry per captain, from their most recently connected socket
  // in this room.
  function roomMembers(roomId: string): PublicUser[] {
    const members: PublicUser[] = [];
    for (const sids of userSockets.values()) {
      let user: PublicUser | null = null;
      for (const sid of sids) {
        const st = sockets.get(sid);
        if (st?.roomId === roomId) user = st.user;
      }
      if (user) members.push(user);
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
    emitToUser,
    emitOrQueueToUser,
    flushPendingDeliveries,
    roomMembers,
    latestSocketIdForUser,
    withRoomLock,
    noteSettlement,
    settlingFor,
    clearPendingForRoom,
  };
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
