// =====================================================================
// [MANIFEST 17: Quick Start Match] Pure rules for matching solo captains
// into open public harbors.
//
// The matching itself lives on the server (src/server/quickStartQueue.ts),
// but the rule for which harbors may receive a waiting captain is a plain
// function with no database or framework imports, so it can be checked
// directly in the unit suite. Only open public rooms that are not solo or
// daily, and still have space below the four captain cap, are eligible.
// =====================================================================

// A public harbor is full at four captains. Rooms at one, two or three
// members may receive a queued captain; a room at four may not.
export const QUICK_START_ROOM_CAP = 4;

// The name a fresh harbor is given when two waiting captains are paired
// with no existing open harbor to place them in. Localized for display by
// the server text table (src/lib/i18n/serverText.ts).
export const QUICK_START_ROOM_NAME = "Quick Start Harbor";

export type QuickStartRoomCandidate = {
  id: string;
  isPublic: boolean;
  started: boolean;
  solo: boolean;
  dailyKey: string | null;
  memberCount: number;
  createdAt: Date | string | number;
};

// An open public harbor that can take a queued captain.
export function isQuickStartRoomEligible(
  room: QuickStartRoomCandidate,
): boolean {
  if (!room.isPublic) return false;
  if (room.started) return false;
  if (room.solo) return false;
  if (room.dailyKey) return false;
  return room.memberCount >= 1 && room.memberCount < QUICK_START_ROOM_CAP;
}

function createdAtMs(value: Date | string | number): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

// Picks the best eligible harbor for a waiting captain. Rooms closest to
// full are preferred so captains already seated sail sooner, and the oldest
// room breaks a tie, so the choice is deterministic rather than whatever
// order the database happened to return.
export function pickQuickStartRoom<T extends QuickStartRoomCandidate>(
  rooms: readonly T[],
): T | null {
  let best: T | null = null;
  for (const room of rooms) {
    if (!isQuickStartRoomEligible(room)) continue;
    if (!best) {
      best = room;
      continue;
    }
    if (room.memberCount > best.memberCount) {
      best = room;
      continue;
    }
    if (
      room.memberCount === best.memberCount &&
      createdAtMs(room.createdAt) < createdAtMs(best.createdAt)
    ) {
      best = room;
    }
  }
  return best;
}
