import {
  BROKERS_FAVOR_PAYOUT_CAP,
  PRODUCT_PRICES,
  WORD_ON_THE_DOCKS_REWARD,
} from "./constants";
import { DIFFICULTIES, DIFFICULTY_ORDER, HORIZON_LEGS } from "./difficulty";

const DEAREST_PRODUCT = Math.max(
  ...Object.values(PRODUCT_PRICES).map(([, high]) => high),
);

// Standard product orders request up to three units. Broker payouts are counted separately.
const MAX_ORDER_QUANTITY = 3;

// Allow headroom for stacked order bonuses.
const MODIFIER_STACK_CEILING = 4;

// Merchants Converge and Teahouse Token can each add a buyer.
const EXTRA_BUYERS = 2;

const total = (cards: readonly number[]) => cards.reduce((a, b) => a + b, 0);
const WIDEST_ORDER_BOARD =
  Math.max(
    ...DIFFICULTY_ORDER.map(
      (id) =>
        DIFFICULTIES[id].orderCardsBase +
        Math.max(
          total(DIFFICULTIES[id].cardsPerTier),
          total(HORIZON_LEGS[id].cardsPerTier),
        ),
    ),
  ) + EXTRA_BUYERS;

export const MAX_PLAUSIBLE_GOLD_PER_ROUND =
  DEAREST_PRODUCT *
    MAX_ORDER_QUANTITY *
    MODIFIER_STACK_CEILING *
    WIDEST_ORDER_BOARD +
  BROKERS_FAVOR_PAYOUT_CAP +
  WORD_ON_THE_DOCKS_REWARD;

const MAX_PLAUSIBLE_SCORE_PER_ROUND = MAX_PLAUSIBLE_GOLD_PER_ROUND;
const STARTING_ALLOWANCE = 500;

// Allow a starting purse and one extra round for saves in flight.
export function plausibleCeiling(perRound: number, roundsElapsed: number) {
  const rounds = Math.max(1, Math.floor(roundsElapsed));
  return perRound * (rounds + 1) + STARTING_ALLOWANCE;
}

// Suspect saves are logged. Only impossible saves lose voyage rewards.
const SUSPECT_FRACTION = 10;

type IntegritySeverity = "ok" | "suspect" | "impossible";

// Check each available field independently, even in a partial save.
type SaveSnapshot = { money?: number; score?: number };

export function snapshotFromSave(data: unknown): SaveSnapshot | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const snapshot: SaveSnapshot = {};
  if (typeof d.money === "number") snapshot.money = d.money;
  if (typeof d.score === "number") snapshot.score = d.score;
  return snapshot;
}

type IntegrityFinding = {
  field: "money" | "score";
  value: number;
  threshold: number;
};

type IntegrityVerdict = {
  plausible: boolean;
  severity: IntegritySeverity;
  findings: IntegrityFinding[];
};

// Use the server round as the baseline. Gold and Reputation can both go negative.
export function checkSave(
  snapshot: SaveSnapshot,
  roundsElapsed: number,
): IntegrityVerdict {
  const findings: IntegrityFinding[] = [];
  const checks: {
    field: "money" | "score";
    value: number | undefined;
    perRound: number;
  }[] = [
    {
      field: "money",
      value: snapshot.money,
      perRound: MAX_PLAUSIBLE_GOLD_PER_ROUND,
    },
    {
      field: "score",
      value: snapshot.score,
      perRound: MAX_PLAUSIBLE_SCORE_PER_ROUND,
    },
  ];
  let severity: IntegritySeverity = "ok";
  for (const c of checks) {
    if (c.value === undefined) continue;
    const ceiling = plausibleCeiling(c.perRound, roundsElapsed);
    const broken = !Number.isFinite(c.value);
    if (broken || c.value > ceiling) {
      severity = "impossible";
      findings.push({ field: c.field, value: c.value, threshold: ceiling });
    } else if (c.value > ceiling / SUSPECT_FRACTION) {
      if (severity === "ok") severity = "suspect";
      findings.push({
        field: c.field,
        value: c.value,
        threshold: Math.floor(ceiling / SUSPECT_FRACTION),
      });
    }
  }
  return { plausible: severity === "ok", severity, findings };
}

export function describeFindings(findings: IntegrityFinding[]): string {
  return findings
    .map((f) => `${f.field}=${f.value} exceeds ${f.threshold}`)
    .join("; ");
}
