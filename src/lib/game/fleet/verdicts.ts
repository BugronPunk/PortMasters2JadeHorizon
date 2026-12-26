// A captain who missed an advance can recover the verdict or Formation
// from the Fleet's next state packet. A restart retains the harbor ID and
// repeats round numbers, so the cache must also match the voyage.
import type { FleetAdvance } from "./assessment";
import type { FleetFormation } from "./formation";

type Voyage = {
  epoch: number;
  verdicts: Map<number, FleetAdvance>;
  formation?: FleetFormation | null;
};
const known = new Map<string, Voyage>();

function voyage(roomId: string, epoch: number) {
  const current = known.get(roomId);
  if (current && current.epoch >= epoch)
    return current.epoch === epoch ? current : null;
  const fresh: Voyage = { epoch, verdicts: new Map() };
  known.set(roomId, fresh);
  return fresh;
}

export function rememberFleetVerdicts(
  roomId: string,
  verdicts: readonly FleetAdvance[],
  epoch = 0,
): void {
  const current = voyage(roomId, epoch);
  if (current) current.verdicts = new Map(verdicts.map((v) => [v.round, v]));
}

export function rememberFleetVerdict(
  roomId: string,
  verdict: FleetAdvance,
  epoch = 0,
): void {
  voyage(roomId, epoch)?.verdicts.set(verdict.round, verdict);
}

export function fleetVerdictFor(
  roomId: string,
  round: number,
  epoch = 0,
): FleetAdvance | undefined {
  const current = known.get(roomId);
  return current?.epoch === epoch ? current.verdicts.get(round) : undefined;
}

export function rememberFleetFormation(
  roomId: string,
  formation: FleetFormation | null,
  epoch = 0,
): void {
  const current = voyage(roomId, epoch);
  if (current) current.formation = formation;
}

export function fleetFormationFor(
  roomId: string,
  round: number,
  epoch = 0,
): FleetFormation | undefined {
  const current = known.get(roomId);
  return current?.epoch === epoch && current.formation?.round === round
    ? current.formation
    : undefined;
}
