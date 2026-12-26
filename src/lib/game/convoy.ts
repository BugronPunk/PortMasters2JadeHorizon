import {
  CONVOY_VENTURE_FAILURE_REFUND_RATE,
  CONVOY_VENTURE_PAYOUT_MULTIPLIER,
} from "./constants";

type VentureContribution = { name: string; amount: number };
export type VentureContributions = Record<string, VentureContribution>;
export type VentureOutcome = "filled" | "failed" | "destroyed";
export type VentureSettlement = {
  userId: string;
  name: string;
  amount: number;
};

export function parseVentureContributions(raw: string): VentureContributions {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    const out: VentureContributions = {};
    for (const [userId, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!value || typeof value !== "object") continue;
      const v = value as { name?: unknown; amount?: unknown };
      if (
        typeof v.name !== "string" ||
        typeof v.amount !== "number" ||
        !Number.isSafeInteger(v.amount) ||
        v.amount < 1
      )
        continue;
      out[userId] = { name: v.name, amount: v.amount };
    }
    return out;
  } catch {
    return {};
  }
}

export function ventureTotal(contributions: VentureContributions): number {
  return Object.values(contributions).reduce((sum, c) => sum + c.amount, 0);
}

// Round up each share so two captains can fill an odd target.
export function computeAcceptedContribution(
  currentTotal: number,
  targetGold: number,
  requestedAmount: number,
  contributorAlreadyContributed: number,
  maxContributorShare: number,
): number {
  const remainingInTarget = targetGold - currentTotal;
  if (remainingInTarget <= 0) return 0;
  const maxPerContributor = Math.ceil(targetGold * maxContributorShare);
  const remainingForContributor =
    maxPerContributor - contributorAlreadyContributed;
  if (remainingForContributor <= 0) return 0;
  return Math.min(requestedAmount, remainingInTarget, remainingForContributor);
}

export function settlementRateFor(
  outcome: VentureOutcome,
  payoutMultiplier = CONVOY_VENTURE_PAYOUT_MULTIPLIER,
): number {
  if (outcome === "filled") return payoutMultiplier;
  if (outcome === "failed") return CONVOY_VENTURE_FAILURE_REFUND_RATE;
  return 1;
}

export function computeSettlements(
  contributions: VentureContributions,
  outcome: VentureOutcome,
  payoutMultiplier?: number,
): VentureSettlement[] {
  const rate = settlementRateFor(outcome, payoutMultiplier);
  return Object.entries(contributions).map(([userId, c]) => ({
    userId,
    name: c.name,
    amount: Math.round(c.amount * rate),
  }));
}

// Leave one full round to spend the payout.
export function computeVentureDeadlineBounds(
  currentRound: number,
  voyageRounds: number,
  minRoundsAhead: number,
  maxRoundsAhead: number,
): { minRound: number; maxRound: number } | null {
  const minRound = currentRound + minRoundsAhead;
  const maxRound = Math.min(currentRound + maxRoundsAhead, voyageRounds - 1);
  if (minRound > maxRound) return null;
  return { minRound, maxRound };
}

export function ventureAnnouncementFor(
  outcome: VentureOutcome,
  payoutMultiplier = CONVOY_VENTURE_PAYOUT_MULTIPLIER,
): string {
  if (outcome === "filled") {
    return `⚓ A Convoy Venture filled! Every contributor is paid ${payoutMultiplier} times their share. This harbor's one Convoy Venture chance for this voyage has now been used.`;
  }
  if (outcome === "failed") {
    return `⚓ A Convoy Venture missed its deadline. Every contributor gets back a partial refund.`;
  }
  return `⚓ A Convoy Venture was canceled: another venture in the harbor already claimed this voyage's one chance. Every contributor gets back their full stake.`;
}
