import type { Server, Socket } from "socket.io";
import type { PublicUser } from "../../lib/publicUser";
import type { CaptainStatus } from "../../lib/realtimeTypes";

export type SocketState = {
  userId: string;
  user: PublicUser;
  roomId: string | null;
  authed: boolean;
  // Room membership alone does not mean the tab has loaded its saved hold.
  awaitingStatus?: boolean;
  // Older clients have no receipt ledger and cannot acknowledge a replay.
  supportsPayments?: boolean;
};

export type Checkpoint = {
  voyageEpoch: number;
  solo: boolean;
  round: number;
  phase: string;
  readyUserIds: Set<string>;
  advancing: boolean;
  closed?: boolean;
  fleetChartered?: boolean;
  fleetStartPenalty?: number;
};

export type RoomSocketTools = {
  socket: Socket;
  safeOn: <T>(
    event: string,
    handler: (payload: T) => Promise<void> | void,
  ) => void;
  ensureAuthed: () => Promise<SocketState | null>;
  requireRoomSocket: (payload?: {
    roomId?: string;
  }) => Promise<{ s: SocketState; roomId: string } | null>;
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
  latestSocketIdForUser: (userId: string, roomId: string) => string | undefined;
  withRoomLock: <T>(roomId: string, work: () => Promise<T>) => Promise<T>;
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

  function emitOrQueueToUser(
    userId: string,
    roomId: string,
    event: string,
    payload: unknown,
  ) {
    let delivered = false;
    for (const sid of userSockets.get(userId) ?? []) {
      if (sockets.get(sid)?.roomId !== roomId) continue;
      io.to(sid).emit(event, payload);
      delivered = true;
    }
    if (delivered) return;
    const queue = pendingDeliveries.get(userId) ?? [];
    queue.push({ roomId, event, payload });
    if (queue.length > MAX_PENDING_PER_USER) {
      queue.splice(0, queue.length - MAX_PENDING_PER_USER);
    }
    pendingDeliveries.set(userId, queue);
  }

  function flushPendingDeliveries(userId: string, roomId: string) {
    const queue = pendingDeliveries.get(userId);
    if (!queue?.length || !latestSocketIdForUser(userId, roomId)) return;
    const rest: PendingDelivery[] = [];
    for (const item of queue) {
      if (item.roomId === roomId) {
        emitOrQueueToUser(userId, roomId, item.event, item.payload);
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

  function latestSocketIdForUser(
    userId: string,
    roomId: string,
  ): string | undefined {
    let latest: string | undefined;
    for (const sid of userSockets.get(userId) ?? []) {
      if (sockets.get(sid)?.roomId === roomId) latest = sid;
    }
    return latest;
  }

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

  async function withRoomLock<T>(
    roomId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const previous = roomLocks.get(roomId) ?? Promise.resolve();
    const run = previous.then(work);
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
