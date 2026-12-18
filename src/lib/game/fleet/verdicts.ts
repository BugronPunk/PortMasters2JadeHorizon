// =====================================================================
// [FLEET 04] The shared Assessment verdicts this page knows of, per harbor.
// [FLEET 05] And the latest round's Formation, kept the same way.
//
// A verdict normally arrives with the phase advance that settles a leg. A
// captain whose connection dropped at that moment catches up later through
// usePhaseSync's catch up path, which has no advance payload; it reads the
// verdict here instead, so every captain still applies the same one. The
// fleet state carries the full list (FleetState.settled) and replaces this
// page's copy each time it arrives, so a restarted voyage, whose list starts
// empty, never inherits an old verdict.
// =====================================================================
import type { FleetAdvance } from "./assessment";
import type { FleetFormation } from "./formation";

const known = new Map<string, Map<number, FleetAdvance>>();
const formations = new Map<string, FleetFormation>();

// Replaces what this page knows for a harbor with the fleet state's list.
export function rememberFleetVerdicts(
  roomId: string,
  verdicts: readonly FleetAdvance[],
): void {
  known.set(roomId, new Map(verdicts.map((v) => [v.round, v])));
}

// Adds one verdict, as it arrives with a phase advance.
export function rememberFleetVerdict(
  roomId: string,
  verdict: FleetAdvance,
): void {
  const byRound = known.get(roomId) ?? new Map<number, FleetAdvance>();
  byRound.set(verdict.round, verdict);
  known.set(roomId, byRound);
}

export function fleetVerdictFor(
  roomId: string,
  round: number,
): FleetAdvance | undefined {
  return known.get(roomId)?.get(round);
}

// [FLEET 05] Keeps a harbor's latest Formation, from a phase advance or the
// fleet state. A null from the fleet state (a fresh voyage) forgets it.
export function rememberFleetFormation(
  roomId: string,
  formation: FleetFormation | null,
): void {
  if (formation) formations.set(roomId, formation);
  else formations.delete(roomId);
}

export function fleetFormationFor(
  roomId: string,
  round: number,
): FleetFormation | undefined {
  const formation = formations.get(roomId);
  return formation?.round === round ? formation : undefined;
}
