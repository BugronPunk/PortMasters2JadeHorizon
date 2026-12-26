import { FLEET_MAX_CAPTAINS } from "./tiers";

export function fleetFlagOn(value: string | undefined): boolean {
  return value === "1" || value === "true";
}

type FleetRoom = {
  hostId: string;
  started: boolean;
  mode: string;
  solo: boolean;
  dailyKey: string | null;
  sharedChart: boolean;
};

type FleetRoomRefusal =
  "not_horizon" | "solo_voyage" | "daily_voyage" | "no_shared_chart";

export function fleetRoomRefusal(room: FleetRoom): FleetRoomRefusal | null {
  if (room.mode !== "horizon") return "not_horizon";
  if (room.solo) return "solo_voyage";
  if (room.dailyKey) return "daily_voyage";
  if (!room.sharedChart) return "no_shared_chart";
  return null;
}

type CharterRefusal = FleetRoomRefusal | "not_host" | "already_started";

export function charterRefusal(
  room: FleetRoom,
  userId: string,
): CharterRefusal | null {
  if (room.hostId !== userId) return "not_host";
  if (room.started) return "already_started";
  return fleetRoomRefusal(room);
}

export const FLEET_TOO_MANY_TO_SAIL =
  "A fleet can hold at most four captains. The extra captains must leave the harbor before the fleet sets sail.";

export function chartedStartRefusal(
  chartered: boolean,
  captains: number,
): string | null {
  return chartered && captains > FLEET_MAX_CAPTAINS
    ? FLEET_TOO_MANY_TO_SAIL
    : null;
}

export function savedPurse(rawSave: string | null | undefined): number | null {
  if (!rawSave) return null;
  try {
    const money = (JSON.parse(rawSave) as { money?: unknown })?.money;
    return typeof money === "number" && Number.isFinite(money) ? money : null;
  } catch {
    return null;
  }
}

export function depositCap(
  claimedPurse: unknown,
  saved: number | null,
): number {
  const claimed =
    typeof claimedPurse === "number" && Number.isFinite(claimedPurse)
      ? Math.max(0, Math.floor(claimedPurse))
      : 0;
  if (saved === null) return 0;
  return Math.min(claimed, Math.max(0, Math.floor(saved)));
}

export function savedItemCount(
  rawSave: string | null | undefined,
  item: string,
): number | null {
  if (!rawSave) return null;
  try {
    const inventory = (JSON.parse(rawSave) as { inventory?: unknown })
      ?.inventory;
    if (!inventory || typeof inventory !== "object") return 0;
    const n = (inventory as Record<string, unknown>)[item];
    return typeof n === "number" && Number.isFinite(n)
      ? Math.max(0, Math.floor(n))
      : 0;
  } catch {
    return null;
  }
}
