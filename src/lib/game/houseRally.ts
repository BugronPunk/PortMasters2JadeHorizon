import { isOriginId, type OriginId } from "./constants";

export const HOUSE_RALLY_RENOWN_MULTIPLIER = 1.1;
export const HOUSE_RALLY_BONUS_PERCENT = 10;

type HouseRallyResult = {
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

export function houseRallyBonusMultiplier(
  origin: string | null | undefined,
  rallyOrigin: OriginId | null,
): number {
  if (!rallyOrigin) return 1;
  return asOriginId(origin) === rallyOrigin ? HOUSE_RALLY_RENOWN_MULTIPLIER : 1;
}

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
