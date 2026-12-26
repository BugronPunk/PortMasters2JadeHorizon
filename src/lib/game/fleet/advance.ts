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
  // On the advance out of Settlement.
  fleet?: FleetAdvance;
  // On the advance out of the Sea Chart.
  fleetFormation?: FleetFormation;
};

export function rememberFleetAdvance(
  roomId: string,
  data: FleetAdvanceFields,
  epoch = 0,
): void {
  if (data.fleet) rememberFleetVerdict(roomId, data.fleet, epoch);
  const formation = normalizeFleetFormation(data.fleetFormation);
  if (formation) rememberFleetFormation(roomId, formation, epoch);
}

export function withFleetAdvance(
  transition: (state: GameState, logs: LogLine[]) => void,
  roomId: string,
  phase: string,
  round: number,
  userId: string,
  epoch = 0,
): (state: GameState, logs: LogLine[]) => void {
  if (phase === "3")
    return withFleetVerdict(
      transition,
      fleetVerdictFor(roomId, round, epoch),
      userId,
    );
  if (phase === "chart")
    return withFleetFormation(
      transition,
      fleetFormationFor(roomId, round, epoch),
      userId,
    );
  return transition;
}
