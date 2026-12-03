// =====================================================================
// The one ordered list of phases that make up a synchronized lap of a
// round. Both the server that records checkpoints and the client that
// decides whether it has fallen behind read this list, so a new gated
// phase is added in exactly one place.
//
// Only these nine are gated; substates like module drafting and
// swapping, and terminal ones like bankruptcy and endgame, are personal
// and never become a room checkpoint. [HORIZON 02] A Horizon Voyage
// opens each round on the chart, before the boon draft; a classic
// voyage never enters "chart", so the extra slot changes nothing for it.
// =====================================================================
export const CHECKPOINT_PHASE_ORDER = [
  "0",
  "chart",
  "5",
  "1",
  "barter",
  "worker_mgmt",
  "2",
  "3",
  "4",
] as const;

export function checkpointRank(round: number, phase: string): number | null {
  const idx = CHECKPOINT_PHASE_ORDER.indexOf(
    phase as (typeof CHECKPOINT_PHASE_ORDER)[number],
  );
  if (idx === -1) return null;
  return round * CHECKPOINT_PHASE_ORDER.length + idx;
}
