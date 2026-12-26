import { horizonAssessmentRounds } from "../difficulty";
import { normalizeFleetEnsign } from "./ensigns";
import type { FleetRoleId } from "./names";
import type { FleetState } from "./state";

export const FLEET_ROLE_ORDER = {
  flagship: "signal_flags",
  merchantman: "open_market",
  warship: "broadside",
  scout: "sound_shoals",
  quartermaster: "open_stores",
} as const satisfies Record<FleetRoleId, string>;

export type FleetOrderId = (typeof FLEET_ROLE_ORDER)[FleetRoleId];
export const FLEET_ROLE_IDS = Object.keys(FLEET_ROLE_ORDER) as FleetRoleId[];
export const FLEET_ORDER_IDS = Object.values(FLEET_ROLE_ORDER);

export function isFleetRole(raw: unknown): raw is FleetRoleId {
  return typeof raw === "string" && Object.hasOwn(FLEET_ROLE_ORDER, raw);
}

export function isFleetOrder(raw: unknown): raw is FleetOrderId {
  return typeof raw === "string" && (FLEET_ORDER_IDS as string[]).includes(raw);
}

export function fleetOrderBlock(
  order: FleetOrderId,
  state: Pick<FleetState, "difficulty" | "redSails" | "treasury">,
  round: number,
  canPayStores: boolean,
  canReroll: boolean,
) {
  if (order === "open_stores" && (!canPayStores || state.treasury <= 0))
    return "not_enough_treasury";
  if (order === "broadside" && state.redSails <= 0) return "red_sails_calm";
  if (order === "sound_shoals") {
    if (horizonAssessmentRounds(state.difficulty).includes(round))
      return "fixed_assessment_port";
    if (!canReroll) return "no_port_to_reroll";
  }
  return null;
}

export type FleetOrderRecord = {
  leg: number;
  round: number;
  userId: string;
  role: FleetRoleId;
  order: FleetOrderId;
  targetUserId?: string;
  // Actual change for Broadside. Older orders did not store the cut.
  redSailsCut?: number;
};

export const FLEET_MERCHANT_LOT = 1;
export const FLEET_MARKET_ORDER_LOTS = 3;
export const FLEET_WARSHIP_ESCORT_SCALE = 0.5;
export const FLEET_BROADSIDE_CUT = 4;
export const FLEET_QUARTERMASTER_INTEREST_SHARE = 0.1;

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
  // The Ensign the host set for the voyage, 0 for none.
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

export function setFleetEnsign(roster: FleetRoster, ensign: number): void {
  roster.ensign = normalizeFleetEnsign(ensign);
}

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
