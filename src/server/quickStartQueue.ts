import { db } from "../lib/db";
import { realtimeModeration } from "../lib/admin/bridge";
import { fleetFlagOn } from "../lib/game/fleet/charter";
import {
  generateRoomCode,
  joinRoom,
  leaveRoomForUser,
  ROOM_SUMMARY_INCLUDE,
  roomSummary,
} from "../lib/rooms";
import {
  pickQuickStartRoom,
  QUICK_START_ROOM_NAME,
  type QuickStartRoomCandidate,
} from "../lib/game/quickStart";

type QuickStartResult =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "matched"; room: ReturnType<typeof roomSummary> };

type WaitingCaptain = {
  userId: string;
  queuedAt: number;
  lastSeenAt: number;
};

type MatchedCaptain = {
  roomId: string;
  matchedAt: number;
  reservedSeatId?: string;
};

type QueueStore = {
  waiting: Map<string, WaitingCaptain>;
  matched: Map<string, MatchedCaptain>;
  lock: Promise<void>;
};

const WAITING_STALE_MS = 30_000;
const MATCHED_TTL_MS = 120_000;

// Share one queue per process across Next.js module reloads.
const globalForQueue = globalThis as unknown as {
  __pmQuickStartQueue?: QueueStore;
};

function getStore(): QueueStore {
  if (!globalForQueue.__pmQuickStartQueue) {
    globalForQueue.__pmQuickStartQueue = {
      waiting: new Map(),
      matched: new Map(),
      lock: Promise.resolve(),
    };
  }
  return globalForQueue.__pmQuickStartQueue;
}

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const store = getStore();
  const previous = store.lock;
  let release!: () => void;
  store.lock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

// Unclaimed seats have no socket to trigger disconnect cleanup.
async function releaseReservation(userId: string, match: MatchedCaptain) {
  const { roomId, reservedSeatId } = match;
  if (!reservedSeatId) return;
  const left = await db.$transaction(async (tx) => {
    const seat = await tx.roomMember.findUnique({
      where: { id: reservedSeatId, userId, roomId },
      select: { user: { select: { displayName: true } } },
    });
    if (!seat) return null;
    return {
      name: seat.user.displayName,
      result: await leaveRoomForUser(userId, roomId, tx),
    };
  });
  if (left)
    realtimeModeration()?.leaveRoomsForUser(userId, left.name, [
      { roomId, result: left.result },
    ]);
}

// Joining manually can accept a seat before the match response arrives.
export async function confirmQuickStartSeat(userId: string, roomId: string) {
  const store = getStore();
  if (store.matched.get(userId)?.roomId !== roomId) return;
  await withLock(async () => {
    const match = store.matched.get(userId);
    if (match?.roomId === roomId) delete match.reservedSeatId;
  });
}

async function prune(store: QueueStore, now: number) {
  for (const [userId, entry] of store.waiting) {
    if (now - entry.lastSeenAt > WAITING_STALE_MS) store.waiting.delete(userId);
  }
  for (const [userId, entry] of store.matched) {
    if (now - entry.matchedAt < MATCHED_TTL_MS) continue;
    await releaseReservation(userId, entry);
    store.matched.delete(userId);
  }
}

function rememberMatch(
  store: QueueStore,
  userId: string,
  roomId: string,
  reservedSeatId?: string,
) {
  const match = { roomId, matchedAt: Date.now(), reservedSeatId };
  store.matched.set(userId, match);
  // An old timer must leave accepted seats and later reservations intact.
  if (!reservedSeatId) return;
  setTimeout(() => {
    void withLock(async () => {
      if (store.matched.get(userId) !== match || !match.reservedSeatId) return;
      await releaseReservation(userId, match);
      store.matched.delete(userId);
    }).catch((err) => console.error("[quickstart:expiry]", err));
  }, MATCHED_TTL_MS).unref();
}

async function openEligibleRooms(): Promise<QuickStartRoomCandidate[]> {
  const rooms = await db.room.findMany({
    where: {
      isPublic: true,
      started: false,
      solo: false,
      dailyKey: null,
    },
    // Eligible rooms may be older than the 50 shown in the Lobby.
    select: {
      id: true,
      createdAt: true,
      isPublic: true,
      started: true,
      solo: true,
      dailyKey: true,
      voyageEpoch: true,
      fleetVoyages: { select: { voyageEpoch: true } },
      _count: { select: { members: true } },
    },
  });
  return rooms.map((room) => ({
    ...room,
    memberCount: room._count.members,
    chartered:
      fleetFlagOn(process.env.FLEET_ENABLED) &&
      room.fleetVoyages.some((v) => v.voyageEpoch === room.voyageEpoch),
  }));
}

async function joinBestOpenRoom(userId: string) {
  const tried = new Set<string>();
  for (let attempt = 0; attempt < 5; attempt++) {
    const rooms = await openEligibleRooms();
    const available = rooms.filter((room) => !tried.has(room.id));
    const best = pickQuickStartRoom(available);
    if (!best) return null;
    const joined = await joinRoom(userId, best, { quickStart: true });
    if (joined.ok) return joined;
    tried.add(best.id);
  }
  return null;
}

async function createQuickStartRoom(hostId: string, userId: string) {
  return db.$transaction(async (tx) => {
    // A captain can lose their account or be banned while waiting.
    const active = await tx.user.findMany({
      where: { id: { in: [hostId, userId] }, bannedAt: null },
      select: { id: true },
    });
    if (!active.some((u) => u.id === userId))
      return "guest_unavailable" as const;
    if (!active.some((u) => u.id === hostId))
      return "host_unavailable" as const;
    return tx.room.create({
      data: {
        code: generateRoomCode(),
        name: QUICK_START_ROOM_NAME,
        hostId,
        isPublic: true,
        difficulty: "fair_winds",
        mode: "classic",
        solo: false,
        seal: 0,
        sharedChart: false,
        members: { create: [{ userId: hostId }, { userId }] },
      },
      include: ROOM_SUMMARY_INCLUDE,
    });
  });
}

async function summaryForMember(
  userId: string,
  roomId: string,
): Promise<ReturnType<typeof roomSummary> | null> {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: ROOM_SUMMARY_INCLUDE,
  });
  if (!room) return null;
  if (!room.members.some((m) => m.userId === userId)) return null;
  return roomSummary(room);
}

async function matchedResult(
  store: QueueStore,
  userId: string,
): Promise<QuickStartResult | null> {
  const matched = store.matched.get(userId);
  if (!matched) return null;
  const summary = await summaryForMember(userId, matched.roomId);
  if (summary) return { status: "matched", room: summary };
  store.matched.delete(userId);
  return null;
}

export async function enqueueQuickStart(
  userId: string,
): Promise<QuickStartResult> {
  return withLock(async () => {
    const store = getStore();
    const now = Date.now();
    await prune(store, now);

    const priorMatch = await matchedResult(store, userId);
    if (priorMatch) return priorMatch;

    const existingWait = store.waiting.get(userId);
    const queuedAt = existingWait?.queuedAt ?? now;
    store.waiting.delete(userId);

    const joined = await joinBestOpenRoom(userId);
    if (joined) {
      rememberMatch(store, userId, joined.room.id, joined.reservedSeatId);
      return { status: "matched", room: joined.room };
    }

    // The longest waiting captain hosts. Both seats commit together.
    const partner = [...store.waiting.values()]
      .filter((entry) => entry.userId !== userId)
      .sort((a, b) => a.queuedAt - b.queuedAt)[0];

    if (partner) {
      const hosted = await createQuickStartRoom(partner.userId, userId);
      if (hosted === "guest_unavailable") return { status: "idle" };
      store.waiting.delete(partner.userId);
      if (hosted !== "host_unavailable") {
        for (const member of hosted.members)
          rememberMatch(store, member.userId, hosted.id, member.id);
        return { status: "matched", room: roomSummary(hosted) };
      }
    }

    store.waiting.set(userId, { userId, queuedAt, lastSeenAt: now });
    return { status: "waiting" };
  });
}

export async function pollQuickStart(
  userId: string,
): Promise<QuickStartResult> {
  return withLock(async () => {
    const store = getStore();
    const now = Date.now();
    await prune(store, now);

    const matched = await matchedResult(store, userId);
    if (matched) return matched;

    const waiting = store.waiting.get(userId);
    if (!waiting) return { status: "idle" };
    waiting.lastSeenAt = now;

    const joined = await joinBestOpenRoom(userId);
    if (joined) {
      store.waiting.delete(userId);
      rememberMatch(store, userId, joined.room.id, joined.reservedSeatId);
      return { status: "matched", room: joined.room };
    }

    return { status: "waiting" };
  });
}

export async function cancelQuickStart(userId: string): Promise<void> {
  return withLock(async () => {
    const store = getStore();
    store.waiting.delete(userId);
    const match = store.matched.get(userId);
    if (match) await releaseReservation(userId, match);
    store.matched.delete(userId);
  });
}
