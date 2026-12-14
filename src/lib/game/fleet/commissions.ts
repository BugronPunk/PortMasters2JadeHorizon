// =====================================================================
// [FLEET 08] Grand Commissions 大宗订单 (docs/FLEET_PLAN.md, section 10).
//
// A Grand Commission asks the whole fleet for a handful of goods from the
// trade lines the voyage has opened: three units per captain in all, split
// over two or three goods. Any captain may deliver any part of it while the
// room is in Trade Transaction, up to the leg's last round. Completing it
// pays the Treasury about 1.3 times the goods' base value and earns the
// fleet one Fleet Honor. A commission still open on the leg's last round
// expires, and the Treasury pays every delivered unit back at its base
// price to the captain who delivered it.
//
// The goods live in each captain's own save, so the server records a
// delivery against the captain's stored hold and the delivering client then
// takes the goods from its own save, the same shape as a Treasury deposit.
// =====================================================================
import { COMMODITIES, PRODUCT_PRICES } from "../constants";
import { createRng, type Rng } from "../rng";
import type { FleetEvent } from "./events";
import {
  FLEET_TALENT_COMMISSION_SCALE,
  hasFleetTalent,
  type FleetTalentId,
} from "./talents";
import { fleetTier } from "./tiers";

// The three goods lines a commission can draw on. They open with the legs:
// the Loom with leg 1, the Kiln with leg 2, the Southern Seas with leg 3.
export type CommissionLineId = "loom" | "kiln" | "southern_seas";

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

// Three units for every captain in the fleet, and about a third more than
// the goods' base value on completion. The Merchantman's always on effect
// adds a tenth to that reward.
export const COMMISSION_UNITS_PER_CAPTAIN = 3;
export const COMMISSION_REWARD_SCALE = 1.3;
export const COMMISSION_MERCHANT_BONUS = 0.1;
export const COMMISSION_HONOR = 1;

export type FleetCommissionItem = {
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

export function isCommissionLine(raw: unknown): raw is CommissionLineId {
  return (
    typeof raw === "string" &&
    (COMMISSION_LINES as readonly string[]).includes(raw)
  );
}

// The lines whose goods this leg has opened, from the Horizon tier schedule:
// tier 1 opens with leg 2 and tier 2 with leg 3.
export function commissionLinesForLeg(leg: number): CommissionLineId[] {
  const out: CommissionLineId[] = ["loom"];
  if (leg >= 2) out.push("kiln");
  if (leg >= 3) out.push("southern_seas");
  return out;
}

// A good's base value: the middle of its market range, so the reward is the
// same wherever the commission was taken.
export function commissionBasePrice(item: string): number {
  const commodity = COMMODITIES[item]?.basePrice;
  if (commodity) return Math.floor((commodity[0] + commodity[1]) / 2);
  const product = PRODUCT_PRICES[item];
  if (product) return Math.floor((product[0] + product[1]) / 2);
  return 0;
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The commissions for one leg, drawn from the same room seed every captain
// shares. One or two per leg, by tier. A commission names two or three
// distinct goods from the lines the leg has opened, splitting three units
// per captain between them.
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
    const goods = shuffled(pool, rng).slice(0, wanted);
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

// Adds the leg's commissions to the fleet state, once, and returns the
// events that announce them. A state that already has an open commission
// for the leg is left alone, so a repeated call can never duplicate them.
export function startFleetCommissions(
  state: {
    difficulty: unknown;
    leg: number;
    captains: unknown[];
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
    state.captains.length,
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

// How many units of one good the whole fleet has delivered.
export function commissionDelivered(
  commission: FleetCommission,
  item: string,
): number {
  let units = 0;
  for (const delivered of Object.values(commission.deliveries))
    units += delivered[item] ?? 0;
  return units;
}

// How many units of one good are still wanted.
export function commissionRemaining(
  commission: FleetCommission,
  item: string,
): number {
  const wanted = commission.items.find((g) => g.item === item);
  if (!wanted) return 0;
  return Math.max(0, wanted.units - commissionDelivered(commission, item));
}

// How many units one captain has delivered to the commission, all goods.
export function commissionDeliveredBy(
  commission: FleetCommission,
  userId: string,
): number {
  return Object.values(commission.deliveries[userId] ?? {}).reduce(
    (sum, n) => sum + n,
    0,
  );
}

// What completing this commission pays the Treasury: about 1.3 times the
// goods' base value, plus the Merchantman's tenth while that ship sails,
// plus the Commerce II Talent's share of fifteen percent [FLEET 09].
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
  return Math.floor(value * scale);
}

// Records one captain's delivery. The caller has checked the room is in
// Trade Transaction; the rules here check the commission, the goods and the
// captain's hold, which the server passes as `held` from the stored save.
export type CommissionDelivery = {
  commission: FleetCommission;
  events: FleetEvent[];
  completed: boolean;
};

// Every refusal a delivery can meet, all of them Fleet refusal codes too.
export type CommissionRefusal =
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
  if (state.outcome) return { ok: false, reason: "voyage_over" };
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return { ok: false, reason: "unknown_captain" };
  if (captain.status !== "sailing")
    return { ok: false, reason: "captain_laid_up" };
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
    captains: { userId: string; name: string }[];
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
    for (const captain of state.captains) {
      const delivered = commission.deliveries[captain.userId];
      if (!delivered) continue;
      const owed = commission.items.reduce(
        (sum, g) =>
          sum + (delivered[g.item] ?? 0) * commissionBasePrice(g.item),
        0,
      );
      if (owed <= 0) continue;
      const paid = Math.min(owed, state.treasury);
      if (paid <= 0) continue;
      state.treasury -= paid;
      paidOut[captain.userId] = paid;
      refunds[captain.userId] = (refunds[captain.userId] ?? 0) + paid;
    }
    events.push({
      kind: "commission_expired",
      commissionId: commission.id,
      refunds: paidOut,
      treasury: state.treasury,
    });
  }
  return { events, refunds };
}

// Reads a stored commission defensively. Anything malformed yields null, so
// a damaged row can never ask for impossible goods or impossible figures.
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
  if (
    !x.deliveries ||
    typeof x.deliveries !== "object" ||
    Array.isArray(x.deliveries)
  )
    return null;
  const deliveries: Record<string, Record<string, number>> = {};
  for (const [userId, rawByItem] of Object.entries(
    x.deliveries as Record<string, unknown>,
  )) {
    if (!rawByItem || typeof rawByItem !== "object" || Array.isArray(rawByItem))
      return null;
    const byItem: Record<string, number> = {};
    for (const [item, rawUnits] of Object.entries(
      rawByItem as Record<string, unknown>,
    )) {
      const wanted = items.find((g) => g.item === item);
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
