// =====================================================================
// [MANIFEST 10: Ages of the Ledger] The rotating schedule and the three
// small emphases on the peer economy tools.
//
// The schedule is a pure function of the UTC clock: a fixed anchor and a
// two week cadence, cycling Lender, Trader, Broker. No scheduler job or
// stored state is needed; every client and the server derive the same
// current age from the same instant. Each effect is opt in through an
// explicit optional age argument on the engine function that applies it,
// so existing callers that omit the age keep their exact old behavior.
// =====================================================================

export type AgeId = "lender" | "trader" | "broker";

export type Age = {
  id: AgeId;
  name: string;
  nameZh: string;
  icon: string;
  summary: string;
  summaryZh: string;
};

export const AGES: readonly Age[] = [
  {
    id: "lender",
    name: "Age of the Lender",
    nameZh: "借贷时代",
    icon: "🛡️",
    summary:
      "Backing another captain's loan pays bonus Renown when the risk pays off.",
    summaryZh: "为同行船长的借款担保，若风险平安度过，可获得额外名望。",
  },
  {
    id: "trader",
    name: "Age of the Trader",
    nameZh: "交易时代",
    icon: "🤝",
    summary:
      "Each completed barter trade grants both captains +1 Reputation, up to 5 a voyage.",
    summaryZh: "每完成一笔易物交易，双方各得 1 声望，每段航程至多 5 次。",
  },
  {
    id: "broker",
    name: "Age of the Broker",
    nameZh: "牙行时代",
    icon: "📜",
    summary: "The Broker's Favor commission is 25% lighter.",
    summaryZh: "牙行恩惠的抽成减少 25%。",
  },
];

export const AGE_ORDER: readonly AgeId[] = ["lender", "trader", "broker"];

// Two week cadence, anchored at a fixed UTC instant so every client and
// the server agree without storing the schedule anywhere.
export const AGE_DURATION_DAYS = 14;
export const AGE_DURATION_MS = AGE_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const AGE_EPOCH_MS = Date.UTC(2026, 0, 5);

export type AgeCycle = {
  age: Age;
  index: number;
  startsAt: Date;
  endsAt: Date;
};

export function ageById(id: AgeId): Age {
  return AGES.find((a) => a.id === id) ?? AGES[0];
}

function dateMs(date: number | Date): number {
  const ms = typeof date === "number" ? date : date.getTime();
  return Number.isFinite(ms) ? ms : AGE_EPOCH_MS;
}

export function ageCycleForDate(date: number | Date): AgeCycle {
  const t = dateMs(date);
  const cycle = Math.floor((t - AGE_EPOCH_MS) / AGE_DURATION_MS);
  const index =
    ((cycle % AGE_ORDER.length) + AGE_ORDER.length) % AGE_ORDER.length;
  const startsAtMs = AGE_EPOCH_MS + cycle * AGE_DURATION_MS;
  return {
    age: ageById(AGE_ORDER[index]),
    index,
    startsAt: new Date(startsAtMs),
    endsAt: new Date(startsAtMs + AGE_DURATION_MS),
  };
}

export function ageForDate(date: number | Date): Age {
  return ageCycleForDate(date).age;
}

export function ageIdForDate(date: number | Date): AgeId {
  return ageForDate(date).id;
}

export function currentAgeCycle(now: number | Date = new Date()): AgeCycle {
  return ageCycleForDate(now);
}

export function currentAge(now: number | Date = new Date()): Age {
  return currentAgeCycle(now).age;
}

export function currentAgeId(now: number | Date = new Date()): AgeId {
  return currentAge(now).id;
}

export function ageDaysRemaining(
  cycle: AgeCycle,
  now: number | Date = Date.now(),
): number {
  const t = dateMs(now);
  return Math.max(
    1,
    Math.ceil((cycle.endsAt.getTime() - t) / (24 * 60 * 60 * 1000)),
  );
}

// ----- Age of the Lender -----
// One extra Renown per ten Gold of a pledge that came back untouched, at
// least one, capped per voyage so two captains cannot farm each other.
export const AGE_LENDER_GOLD_PER_RENOWN = 10;
export const AGE_LENDER_RENOWN_CAP = 15;

export function clampAgeLenderRenown(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(AGE_LENDER_RENOWN_CAP, Math.floor(n)));
}

export function ageLenderRenownBonusFor(
  refundAmount: number,
  calledAmount: number,
  alreadyEarned: number,
): number {
  if (!Number.isFinite(refundAmount) || !Number.isFinite(calledAmount)) {
    return 0;
  }
  if (calledAmount > 0 || refundAmount <= 0) return 0;
  const raw = Math.max(
    1,
    Math.floor(refundAmount / AGE_LENDER_GOLD_PER_RENOWN),
  );
  const already = clampAgeLenderRenown(alreadyEarned);
  return Math.max(0, Math.min(raw, AGE_LENDER_RENOWN_CAP - already));
}

// ----- Age of the Trader -----
export const AGE_TRADER_REPUTATION_PER_TRADE = 1;
export const AGE_TRADER_MAX_TRADES = 5;

export function clampAgeTraderTrades(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(AGE_TRADER_MAX_TRADES, Math.floor(n)));
}

// ----- Age of the Broker -----
export const AGE_BROKER_COMMISSION_MULTIPLIER = 0.75;

export function brokersFavorCommissionForAge(
  baseCommission: number,
  age: AgeId | null | undefined,
): number {
  const base = Number.isFinite(baseCommission)
    ? Math.max(0, Math.floor(baseCommission))
    : 0;
  if (age !== "broker") return base;
  return Math.max(0, Math.floor(base * AGE_BROKER_COMMISSION_MULTIPLIER));
}
