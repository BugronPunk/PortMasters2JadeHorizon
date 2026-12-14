// =====================================================================
// [FLEET 02] The server's Fleet decisions, kept pure (docs/FLEET_PLAN.md,
// wave 02): whether Fleet is switched on, whether a harbor may be chartered
// as a fleet, and how much a captain may deposit. Split out of the server
// module for the same reason convoy.ts was split out of realtime.ts: so the
// rules can be unit tested without a live server or database.
// =====================================================================
import { FLEET_MAX_CAPTAINS } from "./tiers";

// Fleet is off unless FLEET_ENABLED is "1" or "true". Off, the server never
// registers a Fleet event, so it behaves exactly as it did before Fleet.
export function fleetFlagOn(value: string | undefined): boolean {
  return value === "1" || value === "true";
}

export type FleetRoom = {
  hostId: string;
  started: boolean;
  mode: string;
  solo: boolean;
  dailyKey: string | null;
  sharedChart: boolean;
};

// Why a harbor cannot sail as a fleet, whoever asks. Each captain's own save
// in a fleet is a Horizon voyage, so the harbor must be a shared Horizon
// harbor: not Classic, not a solo voyage, and not a Daily Voyage. It must
// also use the shared Sea Chart, because Formation's Rendezvous has to put
// every ship at the assessor's port on a leg's last round, and the assessor's
// port is only the same for everyone on a shared chart.
export type FleetRoomRefusal =
  "not_horizon" | "solo_voyage" | "daily_voyage" | "no_shared_chart";

export function fleetRoomRefusal(room: FleetRoom): FleetRoomRefusal | null {
  if (room.mode !== "horizon") return "not_horizon";
  if (room.solo) return "solo_voyage";
  if (room.dailyKey) return "daily_voyage";
  if (!room.sharedChart) return "no_shared_chart";
  return null;
}

export type CharterRefusal = FleetRoomRefusal | "not_host" | "already_started";

// Only the host charters, and only before the voyage starts.
export function charterRefusal(
  room: FleetRoom,
  userId: string,
): CharterRefusal | null {
  if (room.hostId !== userId) return "not_host";
  if (room.started) return "already_started";
  return fleetRoomRefusal(room);
}

// [FLEET 12] Harbors have no seat limit of their own, but a fleet holds at
// most four captains. A chartered harbor with more must not set sail: its
// fleet could never form, and the voyage would quietly run as a plain
// Horizon one. Too few is already refused for every shared harbor.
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

// The purse saved on the server for a captain, read from their stored save,
// or null when it cannot be read.
export function savedPurse(rawSave: string | null | undefined): number | null {
  if (!rawSave) return null;
  try {
    const money = (JSON.parse(rawSave) as { money?: unknown })?.money;
    return typeof money === "number" && Number.isFinite(money) ? money : null;
  } catch {
    return null;
  }
}

// The most a captain may deposit: the purse their client reports, and never
// more than the purse last saved on the server. A doctored client can lower
// its own purse but can never deposit Gold the server has no record of.
export function depositCap(
  claimedPurse: unknown,
  saved: number | null,
): number {
  const claimed =
    typeof claimedPurse === "number" && Number.isFinite(claimedPurse)
      ? Math.max(0, Math.floor(claimedPurse))
      : 0;
  if (saved === null) return claimed;
  return Math.min(claimed, Math.max(0, Math.floor(saved)));
}

// [FLEET 08] How many units of a good the server's stored save holds, or
// null when the save cannot be read. A commission delivery can never take
// more than this, so a doctored client cannot deliver goods it does not
// have.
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
