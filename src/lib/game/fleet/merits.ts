// =====================================================================
// [FLEET 11] The Fleet's five Captain's Merits (docs/FLEET_PLAN.md,
// section 12). Like every other merit they are one time and account wide,
// and the server grants them at the voyage's conclusion through the same
// CaptainMerit table as the rest (see src/server/realtime/conclusion.ts).
//
// Who earned what is read from the fleet's own state, so the rules stay
// pure and testable without a server: a triumph for One Boat, the largest
// deposit and the most commission goods for the two ranking merits, a
// Warship's guard for Red Sails Struck, and a deposit that helped fund a
// Rescue for Lifeline.
// =====================================================================
import type { FleetState } from "./state";

export type FleetMeritId =
  | "one_boat"
  | "pillar_of_the_coffers"
  | "four_seas_trader"
  | "red_sails_struck"
  | "lifeline";

export const FLEET_MERIT_IDS: readonly FleetMeritId[] = [
  "one_boat",
  "pillar_of_the_coffers",
  "four_seas_trader",
  "red_sails_struck",
  "lifeline",
];

export function isFleetMeritId(raw: unknown): raw is FleetMeritId {
  return (
    typeof raw === "string" &&
    (FLEET_MERIT_IDS as readonly string[]).includes(raw)
  );
}

// Every unit of commission goods one captain delivered this voyage.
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

// Every Fleet merit this captain has earned in the voyage's current state.
// The two ranking merits are judged only once the fleet's voyage has ended,
// because until then one captain may still overtake another; the rest are
// facts the voyage has already settled.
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
