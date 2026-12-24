// =====================================================================
// What the Fleet rule files share: who may act, and how a stored row is
// read back without trusting it.
// =====================================================================

// The captain behind a move, or why they may not make one: the voyage is
// over, they are not of this fleet, or their ship is laid up.
export function sailingCaptain<C extends { userId: string; status: string }>(
  state: { outcome: unknown; captains: readonly C[] },
  userId: string,
):
  | { ok: true; value: C }
  | {
      ok: false;
      reason: "voyage_over" | "unknown_captain" | "captain_laid_up";
    } {
  if (state.outcome) return { ok: false, reason: "voyage_over" };
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return { ok: false, reason: "unknown_captain" };
  if (captain.status !== "sailing")
    return { ok: false, reason: "captain_laid_up" };
  return { ok: true, value: captain };
}

// A whole number of at least zero, or null.
export function count(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

// A leg this voyage really has, or null.
export function storedLeg(value: unknown, legs: number): number | null {
  const leg = count(value);
  return leg !== null && leg >= 1 && leg <= legs ? leg : null;
}

// Units delivered, by captain and then by good. Null when any entry names a
// good that was not asked for, or more of it than was. Given the fleet's
// members, anybody else's entry is passed over instead.
export function readDeliveries(
  raw: unknown,
  wanted: readonly { item: string; units: number }[],
  members?: ReadonlySet<string>,
): Record<string, Record<string, number>> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const deliveries: Record<string, Record<string, number>> = {};
  for (const [userId, rawByItem] of Object.entries(raw)) {
    if (members && !members.has(userId)) continue;
    if (!rawByItem || typeof rawByItem !== "object" || Array.isArray(rawByItem))
      return null;
    const byItem: Record<string, number> = {};
    for (const [item, rawUnits] of Object.entries(rawByItem)) {
      const units = count(rawUnits);
      const good = wanted.find((g) => g.item === item);
      if (!good || units === null || units < 1 || units > good.units)
        return null;
      byItem[item] = units;
    }
    deliveries[userId] = byItem;
  }
  return deliveries;
}
