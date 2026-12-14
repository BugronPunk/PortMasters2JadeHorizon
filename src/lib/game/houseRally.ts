// =====================================================================
// [MANIFEST 09: House Rally] Pure rules for a harbor wide Captain Origin
// rally.
//
// The old proposal leaned on Trading Houses, which Captain Origins
// superseded. Reworked around origins, a rally happens when a strict
// majority of a multiplayer harbor sails the same origin. The banner is
// live in the harbor, and the one place the bonus is actually applied is
// the voyage conclusion, using each captain's final saved origin. Unknown
// or invalid origins are not silently treated as the default; they count
// only toward the room total, so a majority always means more than half of
// every captain seated.
// =====================================================================
import { isOriginId, type OriginId } from "./constants";

export const HOUSE_RALLY_RENOWN_MULTIPLIER = 1.1;
export const HOUSE_RALLY_BONUS_PERCENT = 10;

export type HouseRallyResult = {
  origin: OriginId;
  supporters: number;
  total: number;
};

export function asOriginId(value: unknown): OriginId | null {
  return isOriginId(value) ? value : null;
}

export function houseRallyFor(
  origins: ReadonlyArray<string | null | undefined>,
): HouseRallyResult | null {
  const total = origins.length;
  if (total < 2) return null;
  const counts = new Map<OriginId, number>();
  for (const raw of origins) {
    const id = asOriginId(raw);
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const [origin, supporters] of counts) {
    if (supporters * 2 > total) return { origin, supporters, total };
  }
  return null;
}

export function houseRallyOrigin(
  origins: ReadonlyArray<string | null | undefined>,
): OriginId | null {
  return houseRallyFor(origins)?.origin ?? null;
}

export function houseRallyBonusMultiplier(
  origin: string | null | undefined,
  rallyOrigin: OriginId | null,
): number {
  if (!rallyOrigin) return 1;
  return asOriginId(origin) === rallyOrigin ? HOUSE_RALLY_RENOWN_MULTIPLIER : 1;
}

// Builds the live rally from the roster and the origin each captain last
// broadcast. The local captain's own origin leads so the banner updates
// the instant they pick an origin in the Welcome screen, before their
// next status broadcast reaches the server.
export function houseRallyFromStatuses(params: {
  memberIds: readonly string[];
  myUserId: string;
  myOrigin: string | null | undefined;
  statuses: Readonly<Record<string, { origin?: string | null } | undefined>>;
}): HouseRallyResult | null {
  return houseRallyFor(
    params.memberIds.map((id) => {
      if (id === params.myUserId && params.myOrigin != null) {
        return params.myOrigin;
      }
      return params.statuses[id]?.origin ?? null;
    }),
  );
}
