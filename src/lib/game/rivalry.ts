// =====================================================================
// [MANIFEST 11: Captain's Rival] Pure rules for the head to head record
// between two specific captains who keep finishing voyages together.
//
// The database row is keyed on an unordered pair of user ids, stored in
// sorted order so each pair has exactly one row no matter who looked whom
// up. These helpers are shared by the voyage conclusion (writing the
// meeting) and the room scoped endpoint (reading it back from one
// captain's side), with no database or React imports.
// =====================================================================

export type RivalStanding = {
  meetings: number;
  myWins: number;
  theirWins: number;
  ties: number;
};

export type RivalPair = {
  userAId: string;
  userBId: string;
};

export type RivalMeeting = RivalPair & {
  aWins: number;
  bWins: number;
};

export type RivalFinisher = {
  userId: string;
  reputation: number;
  // [MANIFEST 13: Ledger Integrity Pass] A forged finisher is excluded
  // from rivalry records, so a doctored save cannot write a permanent
  // head to head result against an honest captain.
  forged?: boolean;
};

export type RivalRow = RivalPair & {
  meetings: number;
  aWins: number;
  bWins: number;
};

export function rivalryPairFor(a: string, b: string): RivalPair | null {
  if (!a || !b || a === b) return null;
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

// Every pair of honest captains who finished the same voyage, each with
// the number of times userAId or userBId had the higher final Reputation.
// A tie increments meetings only, so ties are derived on read.
export function rivalMeetingsFor(
  finishers: ReadonlyArray<RivalFinisher>,
): RivalMeeting[] {
  const byId = new Map<string, { reputation: number; forged: boolean }>();
  for (const f of finishers) {
    if (!f || typeof f.userId !== "string" || f.userId.length === 0) continue;
    if (byId.has(f.userId)) continue;
    byId.set(f.userId, {
      reputation:
        typeof f.reputation === "number" && Number.isFinite(f.reputation)
          ? f.reputation
          : 0,
      forged: Boolean(f.forged),
    });
  }
  const clean = [...byId.entries()]
    .filter(([, value]) => !value.forged)
    .map(([userId, value]) => ({ userId, reputation: value.reputation }))
    .sort((a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
  const out: RivalMeeting[] = [];
  for (let i = 0; i < clean.length; i++) {
    for (let j = i + 1; j < clean.length; j++) {
      const a = clean[i];
      const b = clean[j];
      out.push({
        userAId: a.userId,
        userBId: b.userId,
        aWins: a.reputation > b.reputation ? 1 : 0,
        bWins: b.reputation > a.reputation ? 1 : 0,
      });
    }
  }
  return out;
}

function nonNegativeInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

// Turns a stored row into one captain's own perspective, or null when the
// pair has never sailed together or the requester is not in the pair.
export function rivalStandingFor(
  row: RivalRow | null | undefined,
  myUserId: string,
): RivalStanding | null {
  if (!row) return null;
  const meetings = nonNegativeInt(row.meetings);
  if (meetings <= 0) return null;
  const iAmA = row.userAId === myUserId;
  const iAmB = row.userBId === myUserId;
  if (!iAmA && !iAmB) return null;
  const myWins = Math.min(
    meetings,
    nonNegativeInt(iAmA ? row.aWins : row.bWins),
  );
  const theirWins = Math.min(
    meetings - myWins,
    nonNegativeInt(iAmA ? row.bWins : row.aWins),
  );
  return {
    meetings,
    myWins,
    theirWins,
    ties: meetings - myWins - theirWins,
  };
}
