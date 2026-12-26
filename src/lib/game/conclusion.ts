import { normalizeVoyageOutcome, type VoyageOutcome } from "./types";

export function outcomeOf(status: {
  phase: unknown;
  outcome?: unknown;
}): VoyageOutcome {
  const reported = normalizeVoyageOutcome(status.outcome);
  if (reported) return reported;
  return String(status.phase) === "bankruptcy" ? "bankrupt" : "completed";
}

// Only a completed voyage counts as solvent: a bankruptcy, a default and an
// impounded ship all reset the Iron Hull streak and miss the merits that ask
// for a voyage finished without going under.
export function countsAsSolvent(outcome: VoyageOutcome): boolean {
  return outcome === "completed";
}

type Finisher = {
  userId: string;
  reputation: number;
  outcome: VoyageOutcome;
};

export function crownWinner(
  finishers: readonly Finisher[],
  opts: { solo: boolean; isForged: (userId: string) => boolean },
): string | null {
  if (opts.solo) return null;
  const crownable = finishers.filter(
    (f) => countsAsSolvent(f.outcome) && !opts.isForged(f.userId),
  );
  if (crownable.length === 0) return null;
  return crownable.reduce((best, f) =>
    f.reputation > best.reputation ? f : best,
  ).userId;
}
