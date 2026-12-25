// Harbor Pulse: the market pricing formula, a pure function of the fleet's
// purchase reports.
//
// src/server/realtime/phases.ts owns when it runs: it tallies each
// captain's per round purchase report (addPulseReport) and calls
// computeHarborPulse once, as the room advances into the next round's
// Phase 1 (maybeAdvance).

// Turns a round's summed purchases into a small per good price multiplier:
// a good the room leaned into harder than an even split across the goods on
// sale gets pricier, and one bought less, or not at all, gets cheaper.
// PULSE_CAP bounds it to a lean rather than a shove, and an empty or missing
// tally (round 1, or a round nobody reported for) is neutral rather than
// guessed at.
//
// goods is every raw good the market offered that round, and it has to be
// passed in rather than read off the tally: the server only records goods
// somebody actually bought, so a good nobody touched never appeared in the
// tally and never softened, and the even split was a fixed three way one
// even after a charter put five or seven goods on sale.
export const PULSE_CAP = 0.12;
const PULSE_SENSITIVITY = 0.6;

export function computeHarborPulse(
  tally: Record<string, number> | undefined,
  goods: readonly string[],
): Record<string, number> {
  if (!tally || goods.length === 0) return {};
  const total = goods.reduce((sum, good) => sum + (tally[good] ?? 0), 0);
  if (total <= 0) return {};
  const baseline = 1 / goods.length;
  const out: Record<string, number> = {};
  for (const good of goods) {
    const share = (tally[good] ?? 0) / total;
    const nudge = (share - baseline) * PULSE_SENSITIVITY;
    out[good] = Math.max(-PULSE_CAP, Math.min(PULSE_CAP, nudge));
  }
  return out;
}
