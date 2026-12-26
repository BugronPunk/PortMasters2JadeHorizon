import { COMMODITIES, PRODUCT_PRICES } from "../constants";
import { createRng, shuffle } from "../rng";
import type { FleetEvent } from "./events";
import { readDeliveries, sailingCaptain } from "./shared";
import {
  FLEET_TALENT_COMMISSION_SCALE,
  hasFleetTalent,
  type FleetTalentId,
} from "./talents";
import { fleetTier } from "./tiers";

type CommissionLineId = "loom" | "kiln" | "southern_seas";

export const COMMISSION_LINES: readonly CommissionLineId[] = [
  "loom",
  "kiln",
  "southern_seas",
];

export const COMMISSION_LINE_GOODS: Record<
  CommissionLineId,
  readonly string[]
> = {
  loom: [
    "Hemp",
    "Silk",
    "Linen Clothes",
    "Cotton Clothes",
    "Brocade",
    "Sachet",
  ],
  kiln: ["Porcelain Clay", "Copper Ore", "Celadon Ware", "Bronze Mirror"],
  southern_seas: ["Spices", "Pearls", "Foreign Balm", "Pearl String"],
};

export const COMMISSION_UNITS_PER_CAPTAIN = 3;
export const COMMISSION_REWARD_SCALE = 1.3;
export const COMMISSION_MERCHANT_BONUS = 0.1;
export const COMMISSION_HONOR = 1;

type FleetCommissionItem = {
  item: string;
  line: CommissionLineId;
  units: number;
};

export type FleetCommission = {
  id: string;
  leg: number;
  items: FleetCommissionItem[];
  // Units delivered, by captain and then by item. Every figure is a whole
  // number no greater than the item's required units, so a damaged row can
  // never deliver more than was asked.
  deliveries: Record<string, Record<string, number>>;
  completed: boolean;
  expired: boolean;
};

function isCommissionLine(raw: unknown): raw is CommissionLineId {
  return (
    typeof raw === "string" &&
    (COMMISSION_LINES as readonly string[]).includes(raw)
  );
}

export function commissionLinesForLeg(leg: number): CommissionLineId[] {
  const out: CommissionLineId[] = ["loom"];
  if (leg >= 2) out.push("kiln");
  if (leg >= 3) out.push("southern_seas");
  return out;
}

export function commissionBasePrice(item: string): number {
  const commodity = COMMODITIES[item]?.basePrice;
  if (commodity) return Math.floor((commodity[0] + commodity[1]) / 2);
  const product = PRODUCT_PRICES[item];
  if (product) return Math.floor((product[0] + product[1]) / 2);
  return 0;
}

export function makeFleetCommissions(
  difficulty: unknown,
  leg: number,
  captains: number,
  seedBase: string,
  voyageEpoch: number,
): FleetCommission[] {
  const count = fleetTier(difficulty).commissionsPerLeg;
  const lines = commissionLinesForLeg(leg);
  const rng = createRng(`${seedBase}:V${voyageEpoch}:commissions:${leg}`);
  const total = COMMISSION_UNITS_PER_CAPTAIN * Math.max(1, captains);
  const pool = lines.flatMap((line) =>
    COMMISSION_LINE_GOODS[line].map((item) => ({ line, item })),
  );
  const out: FleetCommission[] = [];
  for (let i = 0; i < count; i += 1) {
    const wanted = Math.min(pool.length, rng() < 0.5 ? 2 : 3);
    const goods = shuffle(rng, pool).slice(0, wanted);
    const base = Math.floor(total / goods.length);
    const rest = total % goods.length;
    out.push({
      id: `L${leg}C${i + 1}`,
      leg,
      items: goods.map((g, j) => ({
        item: g.item,
        line: g.line,
        units: base + (j < rest ? 1 : 0),
      })),
      deliveries: {},
      completed: false,
      expired: false,
    });
  }
  return out;
}

export function startFleetCommissions(
  state: {
    difficulty: unknown;
    leg: number;
    captainsAtLegStart: number;
    commissions: FleetCommission[];
    outcome: unknown;
  },
  seedBase: string,
  voyageEpoch: number,
): FleetEvent[] {
  if (state.outcome) return [];
  if (state.commissions.some((c) => c.leg === state.leg && !c.expired))
    return [];
  const made = makeFleetCommissions(
    state.difficulty,
    state.leg,
    state.captainsAtLegStart,
    seedBase,
    voyageEpoch,
  );
  state.commissions.push(...made);
  return made.map((c) => ({
    kind: "commission_new" as const,
    commissionId: c.id,
    items: c.items.map((g) => ({ item: g.item, units: g.units })),
  }));
}

export function commissionDelivered(
  commission: FleetCommission,
  item: string,
): number {
  let units = 0;
  for (const delivered of Object.values(commission.deliveries))
    units += delivered[item] ?? 0;
  return units;
}

export function commissionRemaining(
  commission: FleetCommission,
  item: string,
): number {
  const wanted = commission.items.find((g) => g.item === item);
  if (!wanted) return 0;
  return Math.max(0, wanted.units - commissionDelivered(commission, item));
}

export function commissionReward(
  state: {
    captains: { role: string | null; status: string }[];
    talents?: readonly FleetTalentId[];
  },
  commission: FleetCommission,
): number {
  const value = commission.items.reduce(
    (sum, g) => sum + g.units * commissionBasePrice(g.item),
    0,
  );
  const merchant = state.captains.some(
    (c) => c.role === "merchantman" && c.status === "sailing",
  );
  const talent = hasFleetTalent(state.talents ?? [], "commerce_2");
  const scale =
    COMMISSION_REWARD_SCALE *
    (merchant ? 1 + COMMISSION_MERCHANT_BONUS : 1) *
    (talent ? 1 + FLEET_TALENT_COMMISSION_SCALE : 1);
  // The float noise is cleared first: 600 * 1.3 * 1.15 is exactly 897 but
  // comes out a hair below it, and a bare floor paid 896.
  return Math.floor(Number((value * scale).toFixed(6)));
}

export type CommissionDelivery = {
  commission: FleetCommission;
  events: FleetEvent[];
  completed: boolean;
};

type CommissionRefusal =
  | "voyage_over"
  | "unknown_captain"
  | "captain_laid_up"
  | "commission_closed"
  | "invalid_target"
  | "invalid_amount"
  | "not_enough_goods";

export function deliverToCommission(
  state: {
    outcome: unknown;
    captains: { userId: string; status: string; role: string | null }[];
    treasury: number;
    honor: number;
  },
  commission: FleetCommission,
  userId: string,
  item: string,
  units: number,
  held: number,
):
  | { ok: true; value: CommissionDelivery }
  | { ok: false; reason: CommissionRefusal } {
  const found = sailingCaptain(state, userId);
  if (!found.ok) return found;
  if (commission.completed || commission.expired)
    return { ok: false, reason: "commission_closed" };
  const remaining = commissionRemaining(commission, item);
  if (remaining <= 0) return { ok: false, reason: "invalid_target" };
  if (!Number.isInteger(units) || units <= 0)
    return { ok: false, reason: "invalid_amount" };
  if (units > remaining) return { ok: false, reason: "invalid_amount" };
  if (!Number.isInteger(held) || held < units)
    return { ok: false, reason: "not_enough_goods" };
  const byItem = commission.deliveries[userId] ?? {};
  byItem[item] = (byItem[item] ?? 0) + units;
  commission.deliveries[userId] = byItem;
  const events: FleetEvent[] = [
    {
      kind: "commission_delivered",
      commissionId: commission.id,
      userId,
      item,
      units,
      delivered: commissionDelivered(commission, item),
      wanted: commission.items.find((g) => g.item === item)?.units ?? 0,
    },
  ];
  const completed = commission.items.every(
    (g) => commissionDelivered(commission, g.item) >= g.units,
  );
  if (completed) {
    commission.completed = true;
    const reward = commissionReward(state, commission);
    state.treasury += reward;
    state.honor += COMMISSION_HONOR;
    events.push({
      kind: "commission_completed",
      commissionId: commission.id,
      reward,
      treasury: state.treasury,
      honor: state.honor,
    });
  }
  return {
    ok: true,
    value: { commission, events, completed },
  };
}

// Expires the leg's open commissions as its last round is settled. Every
// delivered unit is paid back at its base price to the captain who
// delivered it, in fleet order and only while the Treasury can pay. Returns
// the events and the Gold each captain's own save receives.
export function expireFleetCommissions(
  state: {
    captains: { userId: string; departedLeg: number | null }[];
    treasury: number;
    commissions: FleetCommission[];
  },
  leg: number,
): { events: FleetEvent[]; refunds: Record<string, number> } {
  const events: FleetEvent[] = [];
  const refunds: Record<string, number> = {};
  const open = state.commissions.filter(
    (c) => c.leg === leg && !c.completed && !c.expired,
  );
  for (const commission of open) {
    commission.expired = true;
    const paidOut: Record<string, number> = {};
    const unpaid: Record<string, number> = {};
    for (const captain of state.captains) {
      // A permanently departed captain cannot receive the verdict. A
      // temporarily laid-up captain can, so keep their refund in the plan.
      if (captain.departedLeg !== null) continue;
      const delivered = commission.deliveries[captain.userId];
      if (!delivered) continue;
      const owed = commission.items.reduce(
        (sum, g) =>
          sum + (delivered[g.item] ?? 0) * commissionBasePrice(g.item),
        0,
      );
      if (owed <= 0) continue;
      const paid = Math.min(owed, state.treasury);
      if (paid < owed) unpaid[captain.userId] = owed - paid;
      if (paid <= 0) continue;
      state.treasury -= paid;
      paidOut[captain.userId] = paid;
      refunds[captain.userId] = (refunds[captain.userId] ?? 0) + paid;
    }
    events.push({
      kind: "commission_expired",
      commissionId: commission.id,
      refunds: paidOut,
      ...(Object.keys(unpaid).length ? { unpaid } : {}),
      treasury: state.treasury,
    });
  }
  return { events, refunds };
}

export function normalizeFleetCommission(
  raw: unknown,
  legs: number,
): FleetCommission | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  if (
    typeof x.id !== "string" ||
    !/^L\d+C\d+$/.test(x.id) ||
    typeof x.leg !== "number" ||
    !Number.isInteger(x.leg) ||
    x.leg < 1 ||
    x.leg > legs ||
    !x.id.startsWith(`L${x.leg}C`) ||
    !Array.isArray(x.items) ||
    x.items.length === 0 ||
    x.items.length > 3
  )
    return null;
  const items: FleetCommissionItem[] = [];
  const seen = new Set<string>();
  for (const v of x.items) {
    if (!v || typeof v !== "object") return null;
    const g = v as Record<string, unknown>;
    if (!isCommissionLine(g.line) || typeof g.item !== "string") return null;
    if (!COMMISSION_LINE_GOODS[g.line].includes(g.item)) return null;
    if (seen.has(g.item)) return null;
    seen.add(g.item);
    if (
      typeof g.units !== "number" ||
      !Number.isInteger(g.units) ||
      g.units < 1
    )
      return null;
    items.push({ item: g.item, line: g.line, units: g.units });
  }
  const deliveries = readDeliveries(x.deliveries, items);
  if (deliveries === null) return null;
  const complete = items.every((g) => {
    let units = 0;
    for (const byItem of Object.values(deliveries))
      units += byItem[g.item] ?? 0;
    return units >= g.units;
  });
  const completed = x.completed === true;
  const expired = x.expired === true;
  if (completed && !complete) return null;
  if (completed && expired) return null;
  return {
    id: x.id,
    leg: x.leg,
    items,
    deliveries,
    completed,
    expired,
  };
}
