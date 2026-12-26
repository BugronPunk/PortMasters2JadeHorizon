import type { Prisma } from "../../generated/prisma";
import { db } from "./db";
import { fleetFlagOn } from "./game/fleet/charter";
import { isQuickStartRoomEligible } from "./game/quickStart";
import { PUBLIC_USER_SELECT, publicUser } from "./publicUser";

// Exclude 0/O and 1/I when sharing codes aloud.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

export const ROOM_SUMMARY_INCLUDE = {
  members: { include: { user: { select: PUBLIC_USER_SELECT } } },
  host: { select: PUBLIC_USER_SELECT },
} satisfies Prisma.RoomInclude;

type RoomWithRoster = Prisma.RoomGetPayload<{
  include: typeof ROOM_SUMMARY_INCLUDE;
}>;

export function roomSummary(room: RoomWithRoster) {
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    isPublic: room.isPublic,
    started: room.started,
    difficulty: room.difficulty,
    mode: room.mode,
    solo: room.solo,
    origin: room.origin,
    seal: room.seal,
    sharedChart: room.sharedChart,
    dailyKey: room.dailyKey,
    createdAt: room.createdAt,
    host: publicUser(room.host),
    memberCount: room.members.length,
    members: room.members.map((m) => ({
      ...publicUser(m.user),
      joinedAt: m.joinedAt,
    })),
  };
}

const VOYAGE_UNDER_WAY_MESSAGE =
  "This voyage has already set sail. Ask the host to open a new harbor.";
const SOLO_VOYAGE_MESSAGE =
  "That is a solo voyage. Its captain sails alone, so it takes no crew.";

export async function joinRoom(
  userId: string,
  room: Pick<RoomWithRoster, "id">,
  options?: { quickStart?: boolean; code?: string },
): Promise<
  | { ok: true; room: ReturnType<typeof roomSummary>; reservedSeatId?: string }
  | { ok: false; error: string }
> {
  return db.$transaction(async (tx) => {
    const captain = await tx.user.findUnique({
      where: { id: userId, bannedAt: null },
      select: { id: true },
    });
    if (!captain) return { ok: false, error: "Captain unavailable" };
    const fresh = await tx.room.findUnique({
      where: { id: room.id },
      select: {
        id: true,
        code: true,
        voyageEpoch: true,
        createdAt: true,
        isPublic: true,
        dailyKey: true,
        solo: true,
        started: true,
        _count: { select: { members: true } },
        members: { where: { userId }, select: { id: true } },
      },
    });
    if (!fresh) return { ok: false, error: "Harbor not found" };
    // A join or Fleet charter can change eligibility after the queue search.
    if (options?.quickStart) {
      const chartered =
        fleetFlagOn(process.env.FLEET_ENABLED) &&
        !!(await tx.fleetVoyage.findUnique({
          where: {
            roomId_voyageEpoch: {
              roomId: room.id,
              voyageEpoch: fresh.voyageEpoch,
            },
          },
          select: { id: true },
        }));
      if (
        !isQuickStartRoomEligible({
          ...fresh,
          memberCount: fresh._count.members,
          chartered,
        })
      )
        return { ok: false, error: "Harbor unavailable for Quick Start" };
    }
    const alreadyMember = fresh.members.length > 0;
    if (!alreadyMember && fresh.solo) {
      return { ok: false, error: SOLO_VOYAGE_MESSAGE };
    }
    if (!alreadyMember && fresh.started) {
      return { ok: false, error: VOYAGE_UNDER_WAY_MESSAGE };
    }
    if (!alreadyMember && !fresh.isPublic && options?.code !== fresh.code) {
      return {
        ok: false,
        error: "Enter the code to join this private harbor.",
      };
    }
    let reservedSeatId: string | undefined;
    if (!alreadyMember) {
      const seat = await tx.roomMember.upsert({
        where: { userId_roomId: { userId, roomId: room.id } },
        create: { userId, roomId: room.id },
        update: {},
      });
      // Cancellation must preserve seats held before Quick Start.
      if (options?.quickStart) reservedSeatId = seat.id;
    }
    const updated = await tx.room.findUniqueOrThrow({
      where: { id: room.id },
      include: ROOM_SUMMARY_INCLUDE,
    });
    return { ok: true, room: roomSummary(updated), reservedSeatId };
  });
}

export type LeaveRoomResult = { roomDeleted: boolean; skipped?: true };

export async function leaveRoomForUser(
  userId: string,
  roomId: string,
  client?: Prisma.TransactionClient,
): Promise<LeaveRoomResult> {
  // Concurrent departures must see the successor or the deleted room.
  if (!client)
    return db.$transaction((tx) => leaveRoomForUser(userId, roomId, tx));
  const removed = await client.roomMember.deleteMany({
    where: { userId, roomId },
  });

  const room = await client.room.findUnique({
    where: { id: roomId },
    select: {
      hostId: true,
      members: {
        orderBy: { joinedAt: "asc" },
        take: 1,
        select: { userId: true },
      },
    },
  });
  // Transfer hosted rooms before account deletion cascades to crew saves.
  if (!removed.count && room?.hostId !== userId)
    return { roomDeleted: !room, skipped: true };
  if (!room) return { roomDeleted: true };

  if (room.members.length === 0) {
    await client.room.deleteMany({ where: { id: roomId } });
    return { roomDeleted: true };
  }

  if (room.hostId === userId) {
    await client.room.update({
      where: { id: roomId },
      data: { hostId: room.members[0].userId },
    });
  }
  return { roomDeleted: false };
}

export async function roomIdsForUser(
  userId: string,
  options?: { multiplayerOnly?: boolean },
): Promise<string[]> {
  const memberships = await db.roomMember.findMany({
    where: {
      userId,
      ...(options?.multiplayerOnly && { room: { solo: false } }),
    },
    select: { roomId: true },
  });
  return memberships.map((m) => m.roomId);
}

// Disconnected captains keep their seats until the grace timer expires.
export async function roomMemberIds(roomId: string): Promise<string[]> {
  const members = await db.roomMember.findMany({
    where: { roomId },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}
