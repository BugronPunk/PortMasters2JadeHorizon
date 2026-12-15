// =====================================================================
// [FLEET 05] What a phase advance carries for a fleet, and how each client
// applies it. The server adds at most one field to an advance
// (fleetAdvance in src/server/realtime/fleet.ts): the Formation as the room
// leaves the Sea Chart, and the Settlement verdict as it leaves Settlement.
// usePhaseSync hands every advance to rememberFleetAdvance, and wraps the
// transition it runs with withFleetAdvance, which returns the transition
// itself in every harbor that is not a fleet.
// =====================================================================
import type { LogLine } from "../logEntry";
import type { GameState } from "../types";
import { withFleetVerdict, type FleetAdvance } from "./assessment";
import {
  normalizeFleetFormation,
  withFleetFormation,
  type FleetFormation,
} from "./formation";
import {
  fleetFormationFor,
  fleetVerdictFor,
  rememberFleetFormation,
  rememberFleetVerdict,
} from "./verdicts";

export type FleetAdvanceFields = {
  // [FLEET 04] On the advance out of Settlement.
  fleet?: FleetAdvance;
  // [FLEET 05] On the advance out of the Sea Chart.
  fleetFormation?: FleetFormation;
};

export function rememberFleetAdvance(
  roomId: string,
  data: FleetAdvanceFields,
): void {
  if (data.fleet) rememberFleetVerdict(roomId, data.fleet);
  const formation = normalizeFleetFormation(data.fleetFormation);
  if (formation) rememberFleetFormation(roomId, formation);
}

// The transition that leaves `phase` on `round`, with what the fleet decided
// for that moment applied around it.
export function withFleetAdvance(
  transition: (state: GameState, logs: LogLine[]) => void,
  roomId: string,
  phase: string,
  round: number,
  userId: string,
): (state: GameState, logs: LogLine[]) => void {
  if (phase === "3")
    return withFleetVerdict(transition, fleetVerdictFor(roomId, round), userId);
  if (phase === "chart")
    return withFleetFormation(
      transition,
      fleetFormationFor(roomId, round),
      userId,
    );
  return transition;
}
