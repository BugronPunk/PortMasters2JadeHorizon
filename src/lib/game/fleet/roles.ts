// =====================================================================
// [FLEET 06] Fleet Roles and Fleet Orders (docs/FLEET_PLAN.md, section 7).
//
// A role is claimed before the voyage starts and is unique within a fleet;
// each role brings one always on effect and one Fleet Order, usable once per
// leg. The roles themselves are only named here and in ./names; this module
// holds the rules the core, the server and the client share: which order a
// role holds, the shape of a claimed order, and the roster as it is stored
// while the harbor is only chartered.
//
// The roster is stored in the same FleetVoyage.state column the voyage's
// fleet state uses later, as a version 0 envelope. normalizeFleetState only
// accepts version 1, so before start claims can never be mistaken for a fleet
// that has already sailed.
// =====================================================================
import { normalizeFleetEnsign } from "./ensigns";
import type { FleetRoleId } from "./names";

export const FLEET_ROLE_IDS: readonly FleetRoleId[] = [
  "flagship",
  "merchantman",
  "warship",
  "scout",
  "quartermaster",
];

export function isFleetRole(raw: unknown): raw is FleetRoleId {
  return typeof raw === "string" && (FLEET_ROLE_IDS as string[]).includes(raw);
}

export type FleetOrderId =
  "signal_flags" | "open_market" | "broadside" | "sound_shoals" | "open_stores";

// Each role's one order, in the order of the plan's role table.
export const FLEET_ROLE_ORDER: Record<FleetRoleId, FleetOrderId> = {
  flagship: "signal_flags",
  merchantman: "open_market",
  warship: "broadside",
  scout: "sound_shoals",
  quartermaster: "open_stores",
};

export const FLEET_ORDER_IDS: readonly FleetOrderId[] = [
  "signal_flags",
  "open_market",
  "broadside",
  "sound_shoals",
  "open_stores",
];

export function isFleetOrder(raw: unknown): raw is FleetOrderId {
  return typeof raw === "string" && (FLEET_ORDER_IDS as string[]).includes(raw);
}

// One order as it was given: the leg it belongs to (one order per captain per
// leg), the round it was given in, who gave it, and the target an Open the
// Stores names. Kept in the fleet state so every captain applies the same
// effects and a captain who catches up still gets them.
export type FleetOrderRecord = {
  leg: number;
  round: number;
  userId: string;
  role: FleetRoleId;
  order: FleetOrderId;
  targetUserId?: string;
};

// The numbers the role and order effects are built on.
export const FLEET_MERCHANT_LOT = 1;
export const FLEET_MARKET_ORDER_LOTS = 3;
export const FLEET_WARSHIP_ESCORT_SCALE = 0.5;
export const FLEET_BROADSIDE_CUT = 4;
// Open the Stores may be given only while the Treasury can pay something.
export const FLEET_QUARTERMASTER_INTEREST_SHARE = 0.1;

// The role a captain holds in a fleet, by user id. Only roles that exist, and
// never the same role twice: a damaged or written by hand map cannot put two
// Flagships in one fleet.
export type FleetRoleMap = Record<string, FleetRoleId>;

export function normalizeFleetRoleMap(raw: unknown): FleetRoleMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: FleetRoleMap = {};
  const used = new Set<FleetRoleId>();
  for (const [userId, role] of Object.entries(raw)) {
    if (!isFleetRole(role) || used.has(role)) continue;
    used.add(role);
    out[userId] = role;
  }
  return out;
}

// What the server keeps in FleetVoyage.state while the harbor is only
// chartered: the claims made so far, and the Ensign the host chose. A row
// from before the Ensigns carries none, which reads as no Ensign at all.
export type FleetRoster = {
  version: 0;
  roles: FleetRoleMap;
  // [FLEET 11] The Ensign the host set for the voyage, 0 for none.
  ensign: number;
};

export function normalizeFleetRoster(raw: unknown): FleetRoster | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 0) return null;
  return {
    version: 0,
    roles: normalizeFleetRoleMap(r.roles),
    ensign: normalizeFleetEnsign(r.ensign),
  };
}

// [FLEET 11] The host's one choice of Ensign, before the voyage. The server
// checks the host, the room and the unlock before calling this; the rule
// itself only clamps a level the picker could have offered.
export function setFleetEnsign(roster: FleetRoster, ensign: number): void {
  roster.ensign = normalizeFleetEnsign(ensign);
}

// Claims, releases or moves this captain's role. Roles are unique, so a role
// another captain holds is refused; releasing one is always allowed. The
// roster is changed in place, like every other Fleet rule.
export function claimFleetRole(
  roster: FleetRoster,
  userId: string,
  role: FleetRoleId | null,
): "role_taken" | null {
  const roles: FleetRoleMap = { ...roster.roles };
  if (role === null) {
    delete roles[userId];
    roster.roles = roles;
    return null;
  }
  const taken = Object.entries(roles).some(
    ([id, held]) => id !== userId && held === role,
  );
  if (taken) return "role_taken";
  roles[userId] = role;
  roster.roles = roles;
  return null;
}
