// =====================================================================
// PortMasters 2: Jade Horizon: how a voyage's endings become a crown
//
// [HORIZON 03] The rules maybeConcludeVoyage in src/server/realtime/conclusion.ts
// applies once a whole room has finished: which ending each captain reached,
// who may be crowned Sea Master, and who counts as solvent for merits and
// the Iron Hull streak. Pure functions only, pulled out of the socket closure
// for the same reason convoy.ts and backing.ts were: so the rule can be
// pinned by a fast test rather than only exercised against a live server.
//
// The fix this exists for: a captain who defaulted on a loan reaches the
// endgame screen just as a captain who finished cleanly does, and the
// conclusion used to read only the phase, so a defaulter could be crowned.
// Each captain now reports how their voyage ended (GameState.outcome), and
// only a completed voyage is crowned or counted as solvent.
// =====================================================================
import { normalizeVoyageOutcome, type VoyageOutcome } from "./types";

// The ending a finished captain reached. Read from the reported outcome when
// there is one, and otherwise from the phase, so a client that predates the
// outcome field is still judged as it always was: bankruptcy for the
// bankruptcy screen, a completed voyage for the endgame screen.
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

export type Finisher = {
  userId: string;
  reputation: number;
  outcome: VoyageOutcome;
};

// The Sea Master: the highest Reputation among captains whose voyage was
// completed and not forged. Nobody is crowned on a solo voyage, where a lone
// captain would always win it. Ties go to whoever is listed first, as they
// always have.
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
