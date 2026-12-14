// =====================================================================
// [MANIFEST 17: Quick Start Match] The thin server side waiting queue for
// solo captains looking for an open public harbor.
//
// Deliberately in memory, the same way startingRooms and restartingRooms
// live in src/server/realtime.ts: a queued captain is ephemeral presence,
// not voyage history. When a waiting captain arrives, the queue first tries
// to seat them in an existing eligible public harbor through joinRoom (the
// same function the code and id join routes use). If none exists, two
// waiting captains are paired: the first becomes host of a fresh public
// room, and the second joins through joinRoom.
//
// The queue lives on globalThis under a fixed property key so every route
// invocation in one Node process sees the same map, including across Next
// dev module reloads. A captain who stops polling or cancels is dropped
// after a short stale window, so a closed tab never holds a match.
// =====================================================================
import { db } from "../lib/db";
import {
  generateRoomCode,
  joinRoom,
  ROOM_SUMMARY_INCLUDE,
  roomSummary,
  type RoomWithRoster,
} from "../lib/rooms";
import {
  pickQuickStartRoom,
  QUICK_START_ROOM_NAME,
  type QuickStartRoomCandidate,
} from "../lib/game/quickStart";

export type QuickStartResult =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "matched"; room: ReturnType<typeof roomSummary> };

type WaitingCaptain = {
  userId: string;
  displayName: string;
  queuedAt: number;
  lastSeenAt: number;
};

type MatchedCaptain = {
  roomId: string;
  matchedAt: number;
};

type QueueStore = {
  waiting: Map<string, WaitingCaptain>;
  matched: Map<string, MatchedCaptain>;
  lock: Promise<void>;
};

// How long a queued captain may go without polling before being treated as
// gone. The Lobby polls every 1.5 seconds while waiting, so this leaves a
// wide margin for a slow tab or brief network hiccup.
const WAITING_STALE_MS = 30_000;

// How long a match is remembered so both captains' next poll sees it even
// if one tab was slow to check back in.
const MATCHED_TTL_MS = 120_000;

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

function prune(store: QueueStore, now: number) {
  for (const [userId, entry] of store.waiting) {
    if (now - entry.lastSeenAt > WAITING_STALE_MS) store.waiting.delete(userId);
  }
  for (const [userId, entry] of store.matched) {
    if (now - entry.matchedAt > MATCHED_TTL_MS) store.matched.delete(userId);
  }
}

type EligibleRoom = RoomWithRoster & { memberCount: number };

async function openEligibleRooms(): Promise<EligibleRoom[]> {
  const rooms = await db.room.findMany({
    where: {
      isPublic: true,
      started: false,
      solo: false,
      dailyKey: null,
    },
    include: ROOM_SUMMARY_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rooms.map((room) => ({
    ...room,
    memberCount: room.members.length,
  }));
}

// Tries the best open eligible harbor for this captain, retrying another
// room if the first raced with someone starting or filling it.
async function joinBestOpenRoom(userId: string) {
  const tried = new Set<string>();
  for (let attempt = 0; attempt < 5; attempt++) {
    const rooms = await openEligibleRooms();
    const available = rooms.filter(
      (room): room is EligibleRoom & QuickStartRoomCandidate =>
        !tried.has(room.id),
    );
    const best = pickQuickStartRoom(available);
    if (!best) return null;
    const joined = await joinRoom(userId, best);
    if (joined.ok) return joined.room;
    tried.add(best.id);
  }
  return null;
}

async function createQuickStartRoom(hostId: string): Promise<RoomWithRoster> {
  return db.room.create({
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
      members: { create: [{ userId: hostId }] },
    },
    include: ROOM_SUMMARY_INCLUDE,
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

export async function enqueueQuickStart(user: {
  id: string;
  displayName: string;
}): Promise<QuickStartResult> {
  return withLock(async () => {
    const store = getStore();
    const now = Date.now();
    prune(store, now);

    const priorMatch = await matchedResult(store, user.id);
    if (priorMatch) return priorMatch;

    const existingWait = store.waiting.get(user.id);
    const queuedAt = existingWait?.queuedAt ?? now;
    store.waiting.delete(user.id);

    // Preference one: an open public harbor that still has room.
    const joinedRoom = await joinBestOpenRoom(user.id);
    if (joinedRoom) {
      store.matched.set(user.id, { roomId: joinedRoom.id, matchedAt: now });
      return { status: "matched", room: joinedRoom };
    }

    // Preference two: pair with the longest waiting captain in a fresh
    // harbor, the partner hosting and this captain joining through joinRoom.
    const partner = [...store.waiting.values()]
      .filter((entry) => entry.userId !== user.id)
      .sort((a, b) => a.queuedAt - b.queuedAt)[0];

    if (partner) {
      store.waiting.delete(partner.userId);
      let hosted: RoomWithRoster | null = null;
      try {
        hosted = await createQuickStartRoom(partner.userId);
        const joined = await joinRoom(user.id, hosted);
        if (joined.ok) {
          store.matched.set(partner.userId, {
            roomId: hosted.id,
            matchedAt: now,
          });
          store.matched.set(user.id, {
            roomId: hosted.id,
            matchedAt: now,
          });
          return { status: "matched", room: joined.room };
        }
        await db.room.delete({ where: { id: hosted.id } }).catch(() => {});
      } catch {
        if (hosted) {
          await db.room.delete({ where: { id: hosted.id } }).catch(() => {});
        }
      }
      // The pairing failed (most likely the partner account vanished), so
      // put the partner back and let this captain wait for the next one.
      store.waiting.set(partner.userId, { ...partner, lastSeenAt: now });
    }

    store.waiting.set(user.id, {
      userId: user.id,
      displayName: user.displayName,
      queuedAt,
      lastSeenAt: now,
    });
    return { status: "waiting" };
  });
}

export async function pollQuickStart(
  userId: string,
): Promise<QuickStartResult> {
  return withLock(async () => {
    const store = getStore();
    const now = Date.now();
    prune(store, now);

    const matched = await matchedResult(store, userId);
    if (matched) return matched;

    const waiting = store.waiting.get(userId);
    if (!waiting) return { status: "idle" };
    waiting.lastSeenAt = now;

    // An eligible harbor may have opened since this captain started waiting.
    const joinedRoom = await joinBestOpenRoom(userId);
    if (joinedRoom) {
      store.waiting.delete(userId);
      store.matched.set(userId, { roomId: joinedRoom.id, matchedAt: now });
      return { status: "matched", room: joinedRoom };
    }

    return { status: "waiting" };
  });
}

export async function cancelQuickStart(userId: string): Promise<void> {
  return withLock(async () => {
    const store = getStore();
    store.waiting.delete(userId);
    store.matched.delete(userId);
  });
}
