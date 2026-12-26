export type AgeId = "lender" | "trader" | "broker";

type Age = {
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
    icon: "🔐",
    summary:
      "Each pledge returned in full earns 1 Renown per 10 Gold, with a minimum of 1 per pledge and a limit of 15 per voyage.",
    summaryZh:
      "担保金全额退还时，每 10 金币可得 1 点名望，每笔至少 1 点，每段航程最多 15 点。",
  },
  {
    id: "trader",
    name: "Age of the Trader",
    nameZh: "交易时代",
    icon: "🤝",
    summary:
      "Each completed barter trade grants both captains +1 Reputation, up to 5 a voyage.",
    summaryZh: "每完成一笔易物交易，双方各得 1 声望，每次航程至多 5 次。",
  },
  {
    id: "broker",
    name: "Age of the Broker",
    nameZh: "牙行时代",
    icon: "🗞️",
    summary: "The Broker's Favor commission is 25% lighter.",
    summaryZh: "牙行恩惠的抽成减少 25%。",
  },
];

// Age boundaries use UTC across clients and server.
export const AGE_DURATION_DAYS = 14;
const AGE_DURATION_MS = AGE_DURATION_DAYS * 24 * 60 * 60 * 1000;
const AGE_EPOCH_MS = Date.UTC(2026, 0, 5);

type AgeCycle = {
  age: Age;
  index: number;
  endsAt: Date;
};

function dateMs(date: number | Date): number {
  const ms = typeof date === "number" ? date : date.getTime();
  return Number.isFinite(ms) ? ms : AGE_EPOCH_MS;
}

export function currentAgeCycle(now: number | Date = new Date()): AgeCycle {
  const cycle = Math.floor((dateMs(now) - AGE_EPOCH_MS) / AGE_DURATION_MS);
  const index = ((cycle % AGES.length) + AGES.length) % AGES.length;
  return {
    age: AGES[index],
    index,
    endsAt: new Date(AGE_EPOCH_MS + (cycle + 1) * AGE_DURATION_MS),
  };
}

export function currentAgeId(now: number | Date = new Date()): AgeId {
  return currentAgeCycle(now).age.id;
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

// Only a pledge returned in full earns Renown.
const AGE_LENDER_GOLD_PER_RENOWN = 10;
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

// Age of the Trader
export const AGE_TRADER_REPUTATION_PER_TRADE = 1;
export const AGE_TRADER_MAX_TRADES = 5;

export function clampAgeTraderTrades(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(AGE_TRADER_MAX_TRADES, Math.floor(n)));
}

// Age of the Broker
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
