export const QUICK_START_ROOM_CAP = 4;

export const QUICK_START_ROOM_NAME = "Quick Start Harbor";

export type QuickStartRoomCandidate = {
  id: string;
  isPublic: boolean;
  started: boolean;
  solo: boolean;
  dailyKey: string | null;
  chartered?: boolean;
  memberCount: number;
  createdAt: Date | string | number;
};

export function isQuickStartRoomEligible(
  room: QuickStartRoomCandidate,
): boolean {
  return (
    room.isPublic &&
    !room.started &&
    !room.solo &&
    room.dailyKey === null &&
    !room.chartered &&
    Number.isInteger(room.memberCount) &&
    room.memberCount >= 1 &&
    room.memberCount < QUICK_START_ROOM_CAP
  );
}

function createdAtMs(value: Date | string | number): number {
  const parsed = typeof value === "string" ? Date.parse(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : Infinity;
}

export function pickQuickStartRoom<T extends QuickStartRoomCandidate>(
  rooms: readonly T[],
): T | null {
  let best: T | null = null;
  for (const room of rooms) {
    if (!isQuickStartRoomEligible(room)) continue;
    if (!best || room.memberCount > best.memberCount) {
      best = room;
      continue;
    }
    if (room.memberCount < best.memberCount) continue;
    const created = createdAtMs(room.createdAt);
    const oldest = createdAtMs(best.createdAt);
    if (created < oldest || (created === oldest && room.id < best.id))
      best = room;
  }
  return best;
}
