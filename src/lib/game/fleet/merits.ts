import type { FleetState } from "./state";

export const FLEET_MERIT_IDS = [
  "one_boat",
  "pillar_of_the_coffers",
  "four_seas_trader",
  "red_sails_struck",
  "lifeline",
] as const;
type FleetMeritId = (typeof FLEET_MERIT_IDS)[number];

export function fleetDeliveredBy(state: FleetState, userId: string): number {
  let units = 0;
  for (const commission of state.commissions) {
    const byItem = commission.deliveries[userId];
    if (!byItem) continue;
    for (const n of Object.values(byItem))
      if (typeof n === "number" && Number.isFinite(n) && n > 0)
        units += Math.floor(n);
  }
  return units;
}

function isTop(value: number, all: readonly number[]): boolean {
  return value > 0 && value === Math.max(...all);
}

export function fleetMeritsFor(
  state: FleetState,
  userId: string,
): FleetMeritId[] {
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return [];
  const earned: FleetMeritId[] = [];
  if (state.outcome === "triumph") earned.push("one_boat");
  if (state.outcome) {
    const deposits = state.captains.map((c) => c.deposited);
    if (isTop(captain.deposited, deposits))
      earned.push("pillar_of_the_coffers");
    const delivered = state.captains.map((c) =>
      fleetDeliveredBy(state, c.userId),
    );
    if (isTop(fleetDeliveredBy(state, userId), delivered))
      earned.push("four_seas_trader");
  }
  if (state.lordWards.includes(userId)) earned.push("red_sails_struck");
  if (captain.lifeline) earned.push("lifeline");
  return earned;
}
