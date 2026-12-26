import { createRng, shuffle } from "../rng";
import { COMMISSION_LINE_GOODS, commissionLinesForLeg } from "./commissions";
import type { FleetEvent } from "./events";
import { count, readDeliveries, sailingCaptain, storedLeg } from "./shared";
import type { FleetState } from "./state";
import { fleetTier } from "./tiers";

export const AUDIENCE_LEVY_GOODS = 2;
export const AUDIENCE_LEVY_PER_CAPTAIN = 1;
export const AUDIENCE_FEAT_PER_CAPTAIN = 20;

type FleetAudienceItem = { item: string; units: number };

export type FleetAudience = {
  leg: number;
  levy: FleetAudienceItem[];
  // Units delivered, by captain and then by good.
  deliveries: Record<string, Record<string, number>>;
  // The Gold that must remain in the Treasury after the Tribute.
  feat: number;
  // null until the final Assessment is settled, then true or false.
  passed: boolean | null;
};

function isAudienceLeg(difficulty: unknown, leg: number): boolean {
  const tier = fleetTier(difficulty);
  return tier.finalTest === "imperial_audience" && leg === tier.legs.length;
}

export function makeFleetAudience(
  difficulty: unknown,
  leg: number,
  captains: number,
  seedBase: string,
  voyageEpoch: number,
): FleetAudience | null {
  if (!isAudienceLeg(difficulty, leg)) return null;
  const rng = createRng(`${seedBase}:V${voyageEpoch}:audience:${leg}`);
  const pool = commissionLinesForLeg(leg).flatMap((line) =>
    COMMISSION_LINE_GOODS[line].map((item) => item),
  );
  const goods = shuffle(rng, pool).slice(
    0,
    Math.min(AUDIENCE_LEVY_GOODS, pool.length),
  );
  if (!goods.length) return null;
  const units = AUDIENCE_LEVY_PER_CAPTAIN * Math.max(1, captains);
  return {
    leg,
    levy: goods.map((item) => ({ item, units })),
    deliveries: {},
    feat: AUDIENCE_FEAT_PER_CAPTAIN * Math.max(1, captains),
    passed: null,
  };
}

export function startFleetAudience(
  state: FleetState,
  seedBase: string,
  voyageEpoch: number,
): FleetEvent[] {
  if (state.outcome) return [];
  if (state.audience && state.audience.leg === state.leg) return [];
  if (!isAudienceLeg(state.difficulty, state.leg)) return [];
  const made = makeFleetAudience(
    state.difficulty,
    state.leg,
    state.captainsAtLegStart,
    seedBase,
    voyageEpoch,
  );
  if (!made) return [];
  state.audience = made;
  return [
    {
      kind: "audience_new",
      items: made.levy.map((g) => ({ item: g.item, units: g.units })),
      feat: made.feat,
    },
  ];
}

export function audienceLevyDelivered(
  audience: FleetAudience,
  item: string,
): number {
  let units = 0;
  for (const delivered of Object.values(audience.deliveries))
    units += delivered[item] ?? 0;
  return units;
}

export function audienceLevyRemaining(
  audience: FleetAudience,
  item: string,
): number {
  const wanted = audience.levy.find((g) => g.item === item);
  if (!wanted) return 0;
  return Math.max(0, wanted.units - audienceLevyDelivered(audience, item));
}

export function audienceLevyDone(audience: FleetAudience): boolean {
  return audience.levy.every(
    (g) => audienceLevyDelivered(audience, g.item) >= g.units,
  );
}

// Before the Assessment, show only Gold above the quoted Tribute. After
// settlement, use the balance the Emperor saw, before commission refunds.
export function audienceFeatBalance(state: FleetState, due: number): number {
  if (!state.outcome) return Math.max(0, state.treasury - due);
  const verdict = state.log.find(
    (e) => e.kind === "audience_passed" || e.kind === "audience_failed",
  );
  return verdict?.treasury ?? 0;
}

function audienceFeatMet(
  state: Pick<FleetState, "treasury" | "audience">,
): boolean {
  if (!state.audience) return false;
  return state.treasury >= state.audience.feat;
}

type LevyRefusal =
  | "voyage_over"
  | "unknown_captain"
  | "captain_laid_up"
  | "no_audience"
  | "levy_done"
  | "invalid_amount"
  | "not_enough_goods";

type LevyResult =
  | { ok: true; value: { events: FleetEvent[] } }
  | { ok: false; reason: LevyRefusal };

export function deliverLevy(
  state: FleetState,
  userId: string,
  item: string,
  units: number,
  held: number,
): LevyResult {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  const audience = state.audience;
  if (!audience || audience.leg !== state.leg || audience.passed !== null)
    return { ok: false, reason: "no_audience" };
  const remaining = audienceLevyRemaining(audience, item);
  if (remaining <= 0) return { ok: false, reason: "levy_done" };
  if (!Number.isInteger(units) || units <= 0)
    return { ok: false, reason: "invalid_amount" };
  if (units > remaining) return { ok: false, reason: "invalid_amount" };
  if (!Number.isInteger(held) || held < units)
    return { ok: false, reason: "not_enough_goods" };
  const byItem = audience.deliveries[userId] ?? {};
  byItem[item] = (byItem[item] ?? 0) + units;
  audience.deliveries[userId] = byItem;
  const events: FleetEvent[] = [
    {
      kind: "levy_delivered",
      userId,
      item,
      units,
      delivered: audienceLevyDelivered(audience, item),
      wanted: audience.levy.find((g) => g.item === item)?.units ?? 0,
    },
  ];
  if (audienceLevyDone(audience)) events.push({ kind: "levy_complete" });
  return { ok: true, value: { events } };
}

export function evaluateFleetAudience(state: FleetState): FleetEvent[] {
  if (state.outcome) return [];
  const audience =
    state.audience && state.audience.leg === state.leg ? state.audience : null;
  if (!audience) {
    state.outcome = "triumph";
    return [{ kind: "triumph" }];
  }
  const levy = audienceLevyDone(audience);
  const feat = audienceFeatMet({ treasury: state.treasury, audience });
  audience.passed = levy && feat;
  if (audience.passed) {
    state.outcome = "triumph";
    return [
      {
        kind: "audience_passed",
        feat: audience.feat,
        treasury: state.treasury,
      },
    ];
  }
  state.outcome = "impounded";
  return [
    {
      kind: "audience_failed",
      levy,
      feat,
      featWanted: audience.feat,
      treasury: state.treasury,
    },
  ];
}

export function normalizeFleetAudience(
  raw: unknown,
  legs: number,
  captains: readonly { userId: string }[],
): FleetAudience | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const leg = storedLeg(x.leg, legs);
  if (leg === null) return null;
  if (!Array.isArray(x.levy) || x.levy.length === 0 || x.levy.length > 2)
    return null;
  const levy: FleetAudienceItem[] = [];
  const seen = new Set<string>();
  for (const v of x.levy) {
    if (!v || typeof v !== "object") return null;
    const g = v as Record<string, unknown>;
    if (typeof g.item !== "string") return null;
    const known = commissionLinesForLeg(leg).some((line) =>
      COMMISSION_LINE_GOODS[line].includes(g.item as string),
    );
    if (!known) return null;
    if (seen.has(g.item)) return null;
    seen.add(g.item);
    if (
      typeof g.units !== "number" ||
      !Number.isInteger(g.units) ||
      g.units < 1
    )
      return null;
    levy.push({ item: g.item, units: g.units });
  }
  const members = new Set(captains.map((c) => c.userId));
  const deliveries = readDeliveries(x.deliveries, levy, members);
  if (deliveries === null) return null;
  const feat = count(x.feat);
  if (feat === null) return null;
  const passed = x.passed === true ? true : x.passed === false ? false : null;
  return { leg, levy, deliveries, feat, passed };
}
