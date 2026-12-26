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
