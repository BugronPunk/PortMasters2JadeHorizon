// =====================================================================
// [FLEET 10] Imperial Audience 进宫面圣 (docs/FLEET_PLAN.md, section 10).
//
// On Monsoon Season the final Assessment is not the Tribute alone: the
// Emperor asks for three things at once, a Tribute, a Levy and a Feat. The
// Tribute is paid from the Treasury as on every leg. The Levy asks the fleet
// for two goods from the trade lines the voyage has opened, one unit per
// captain of each, delivered during the final leg's Trade Transactions. The
// Feat asks the Treasury to still hold a stated amount of Gold after the
// Tribute is paid. Pass all three and the fleet earns its triumph; fail any
// one and the fleet is impounded.
//
// The goods live in each captain's own save, so the server records a Levy
// delivery against the captain's stored hold and the delivering client then
// takes the goods from its own save, the same shape as a commission.
// =====================================================================
import { createRng, type Rng } from "../rng";
import { COMMISSION_LINE_GOODS, commissionLinesForLeg } from "./commissions";
import type { FleetEvent } from "./events";
import type { FleetState } from "./state";
import { fleetTier } from "./tiers";

// Two goods, one unit of each for every captain in the fleet.
export const AUDIENCE_LEVY_GOODS = 2;
export const AUDIENCE_LEVY_PER_CAPTAIN = 1;
// Gold the Treasury must still hold after the Tribute is paid.
export const AUDIENCE_FEAT_PER_CAPTAIN = 20;

export type FleetAudienceItem = { item: string; units: number };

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

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function isAudienceLeg(difficulty: unknown, leg: number): boolean {
  const tier = fleetTier(difficulty);
  return tier.finalTest === "imperial_audience" && leg === tier.legs.length;
}

// The Audience for one fleet, drawn from the room seed every captain shares:
// two distinct goods from the lines the final leg has opened, one unit per
// captain of each, and a Feat of twenty Gold per captain.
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
  const goods = shuffled(pool, rng).slice(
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

// Draws the Audience if the final leg has opened and the fleet has none yet,
// and returns the event that announces it. A repeated call can never draw
// twice.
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
    state.captains.length,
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

// How many units of one good the whole fleet has delivered to the Levy.
export function audienceLevyDelivered(
  audience: FleetAudience,
  item: string,
): number {
  let units = 0;
  for (const delivered of Object.values(audience.deliveries))
    units += delivered[item] ?? 0;
  return units;
}

// How many units of one good are still wanted.
export function audienceLevyRemaining(
  audience: FleetAudience,
  item: string,
): number {
  const wanted = audience.levy.find((g) => g.item === item);
  if (!wanted) return 0;
  return Math.max(0, wanted.units - audienceLevyDelivered(audience, item));
}

// Whether every good the Levy asks for has been delivered.
export function audienceLevyDone(audience: FleetAudience): boolean {
  return audience.levy.every(
    (g) => audienceLevyDelivered(audience, g.item) >= g.units,
  );
}

// Whether the Treasury holds the Feat after the Tribute has been paid.
export function audienceFeatMet(
  state: Pick<FleetState, "treasury" | "audience">,
): boolean {
  if (!state.audience) return false;
  return state.treasury >= state.audience.feat;
}

export type LevyRefusal =
  | "voyage_over"
  | "unknown_captain"
  | "captain_laid_up"
  | "no_audience"
  | "levy_done"
  | "invalid_amount"
  | "not_enough_goods";

export type LevyResult =
  | { ok: true; value: { events: FleetEvent[]; complete: boolean } }
  | { ok: false; reason: LevyRefusal };

// Records one captain's delivery to the Levy. The server checks the room is
// in Trade Transaction; the rules here check the Audience, the goods and the
// captain's hold, which the server passes from the stored save.
export function deliverLevy(
  state: FleetState,
  userId: string,
  item: string,
  units: number,
  held: number,
): LevyResult {
  if (state.outcome) return { ok: false, reason: "voyage_over" };
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return { ok: false, reason: "unknown_captain" };
  if (captain.status !== "sailing")
    return { ok: false, reason: "captain_laid_up" };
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
  const complete = audienceLevyDone(audience);
  if (complete) events.push({ kind: "levy_complete" });
  return { ok: true, value: { events, complete } };
}

// Settles the Audience once the Tribute has been paid: the Levy must be
// complete and the Treasury must still hold the Feat. All three passing
// earns the fleet's triumph; anything else impounds it. Without an Audience
// row (a voyage from before this wave, or a fleet that never drew one) the
// final Assessment stands as a plain triumph, as on every other tier.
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

// Reads a stored Audience defensively. A malformed row is dropped, and a
// delivery keeps only members and the goods the Levy asks for, so a damaged
// row can never ask for impossible goods or credit impossible units.
export function normalizeFleetAudience(
  raw: unknown,
  legs: number,
  captains: readonly { userId: string }[],
): FleetAudience | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const leg =
    typeof x.leg === "number" &&
    Number.isInteger(x.leg) &&
    x.leg >= 1 &&
    x.leg <= legs
      ? x.leg
      : null;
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
  if (
    !x.deliveries ||
    typeof x.deliveries !== "object" ||
    Array.isArray(x.deliveries)
  )
    return null;
  const members = new Set(captains.map((c) => c.userId));
  const deliveries: Record<string, Record<string, number>> = {};
  for (const [userId, rawByItem] of Object.entries(
    x.deliveries as Record<string, unknown>,
  )) {
    if (!members.has(userId)) continue;
    if (!rawByItem || typeof rawByItem !== "object" || Array.isArray(rawByItem))
      return null;
    const byItem: Record<string, number> = {};
    for (const [item, rawUnits] of Object.entries(
      rawByItem as Record<string, unknown>,
    )) {
      const wanted = levy.find((g) => g.item === item);
      if (
        !wanted ||
        typeof rawUnits !== "number" ||
        !Number.isInteger(rawUnits) ||
        rawUnits < 1 ||
        rawUnits > wanted.units
      )
        return null;
      byItem[item] = rawUnits;
    }
    deliveries[userId] = byItem;
  }
  const feat =
    typeof x.feat === "number" && Number.isInteger(x.feat) && x.feat >= 0
      ? x.feat
      : null;
  if (feat === null) return null;
  const passed = x.passed === true ? true : x.passed === false ? false : null;
  return { leg, levy, deliveries, feat, passed };
}
