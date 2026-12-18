// =====================================================================
// [FLEET 05] Formation 编队 (docs/FLEET_PLAN.md, section 6): where the
// fleet's ships sail relative to each other, settled once a round as the
// room leaves the Sea Chart.
//
//   Sail Together 结伴同行  Two or more ships at one port draw one raid roll
//                          between them, 10 points lower for each other ship
//                          (never below 5%), and each has one fewer cargo lot.
//   Spread Out    分头出航  A ship alone at its port keeps its full market.
//                          When the fleet stands at three or more ports, every
//                          ship sees one extra card on next round's chart.
//   Rendezvous    港口会合  A leg's last round: the shared chart sends every
//                          ship to the assessor's port, so the whole fleet
//                          sails together.
//
// The server decides it (planFleetFormation) from the ports the captains
// chose, and sends it with the advance out of the Sea Chart. Each client
// then sets its own save's Formation hook (applyFleetFormation), which the
// engine reads for the raid roll, the cargo lots and the chart. Escorts stay
// each ship's own; a shared escort belongs to the Warship (FLEET 06).
// =====================================================================
import type { LogLine } from "../logEntry";
import { PORTS_TIER0, PORTS_TIER1, PORTS_TIER2 } from "../constants";
import { horizonAssessmentRounds } from "../difficulty";
import type { GameState } from "../types";
import type { FleetEvent } from "./events";
import type { FleetFormationId } from "./names";
import type { FleetState } from "./state";

// Distinct ports the fleet must stand at to count as spread wide.
export const FORMATION_WIDE_PORTS = 3;

export type FleetFormation = {
  round: number;
  // The seed the ships at one port share for this round's raid roll, before
  // the port is added (see applyFleetFormation).
  seed: string;
  // Each sailing captain's port this round, by user id. A captain the server
  // had no port for is left out and sails as a lone ship.
  ports: Record<string, string>;
  // Whether the round is a leg's last, when the fleet meets at the assessor.
  rendezvous: boolean;
  // Whether the fleet stood at three or more ports.
  wide: boolean;
};

const CHART_PORTS = new Set<string>([
  ...PORTS_TIER0,
  ...PORTS_TIER1,
  ...PORTS_TIER2,
]);

// Whether a reported course names a port any chart can hold.
export function isChartPort(port: unknown): port is string {
  return typeof port === "string" && CHART_PORTS.has(port);
}

// The round's shared raid seed, before the port: the harbor, its voyage and
// the round, so it never repeats across voyages or rounds.
export function fleetFormationSeed(
  roomId: string,
  voyageEpoch: number,
  round: number,
): string {
  return `${roomId}:fleet:V${voyageEpoch}:R${round}`;
}

// The port a stored save sailed this round, if it chose one.
export function savedCourse(
  save: GameState | null | undefined,
  round: number,
): string | null {
  if (!save || !Array.isArray(save.route)) return null;
  const port = save.route.find((r) => r?.round === round)?.port;
  return isChartPort(port) ? port : null;
}

function wideOf(ports: Record<string, string>): boolean {
  return new Set(Object.values(ports)).size >= FORMATION_WIDE_PORTS;
}

// Settles the round's Formation from each sailing captain's port: the one
// their client reported while on the Sea Chart, or else the one their stored
// save shows. Laid up captains have no ship at sea and are left out. Null
// once the voyage is over, or when no captain's port is known.
export function planFleetFormation(
  state: FleetState,
  round: number,
  courses: ReadonlyMap<string, string>,
  saves: ReadonlyMap<string, GameState | null>,
  seed: string,
): { formation: FleetFormation; events: FleetEvent[] } | null {
  if (state.outcome) return null;
  const ports: Record<string, string> = {};
  for (const captain of state.captains) {
    if (captain.status !== "sailing") continue;
    const reported = courses.get(captain.userId);
    const port = isChartPort(reported)
      ? reported
      : savedCourse(saves.get(captain.userId), round);
    if (port) ports[captain.userId] = port;
  }
  if (Object.keys(ports).length === 0) return null;
  const formation: FleetFormation = {
    round,
    seed,
    ports,
    // A leg's last round, read from the table that schedules Assessments.
    rendezvous: horizonAssessmentRounds(state.difficulty).includes(round),
    wide: wideOf(ports),
  };
  return { formation, events: formationEvents(formation) };
}

// The ports with two or more ships, each with its ships in fleet order.
function groupsOf(
  ports: Record<string, string>,
): { port: string; userIds: string[] }[] {
  const byPort = new Map<string, string[]>();
  for (const [userId, port] of Object.entries(ports))
    byPort.set(port, [...(byPort.get(port) ?? []), userId]);
  return [...byPort]
    .filter(([, ids]) => ids.length >= 2)
    .map(([port, userIds]) => ({ port, userIds }));
}

function formationEvents(formation: FleetFormation): FleetEvent[] {
  const groups = groupsOf(formation.ports);
  // On a leg's last round the shared chart holds the assessor's port alone,
  // so every ship at sea meets there. A lone ship at sea has no one to meet.
  if (formation.rendezvous) {
    const largest = [...groups].sort(
      (a, b) => b.userIds.length - a.userIds.length,
    )[0];
    return largest
      ? [
          {
            kind: "rendezvous",
            port: largest.port,
            ships: largest.userIds.length,
          },
        ]
      : [];
  }
  const events: FleetEvent[] = groups.map((g) => ({
    kind: "sail_together",
    userIds: g.userIds,
    port: g.port,
  }));
  if (formation.wide)
    events.push({
      kind: "spread_wide",
      ports: new Set(Object.values(formation.ports)).size,
    });
  else if (groups.length === 0) events.push({ kind: "spread_out" });
  return events;
}

// Where one captain stands in a set of ports: their port, the fleetmates
// sharing it, and the Formation that makes. Used for the round's settled
// Formation and, on the Sea Chart, for the courses chosen so far.
export type FormationView = {
  kind: FleetFormationId;
  port: string;
  mates: string[];
  wide: boolean;
};

export function formationView(
  ports: Readonly<Record<string, string>>,
  userId: string,
  rendezvous: boolean,
): FormationView | null {
  const port = ports[userId];
  if (!port) return null;
  const mates = Object.keys(ports).filter(
    (id) => id !== userId && ports[id] === port,
  );
  const kind: FleetFormationId = rendezvous
    ? "rendezvous"
    : mates.length > 0
      ? "together"
      : "spread";
  return { kind, port, mates, wide: wideOf(ports) };
}

// Sets this captain's Formation hook for the round. False, and the save
// untouched, when the Formation is for another round or leaves this captain
// out, so they sail as a lone ship.
export function applyFleetFormation(
  state: GameState,
  formation: FleetFormation,
  userId: string,
): boolean {
  if (formation.round !== state.currentRound) return false;
  const port = formation.ports[userId];
  if (!port) return false;
  state.formation = {
    epoch: state.voyageEpoch,
    round: formation.round,
    ships: Object.values(formation.ports).filter((p) => p === port).length,
    raidSeed: `${formation.seed}:${port}`,
    wide: formation.wide,
  };
  return true;
}

// Whether this captain's save still lacks the round's Formation: the room
// has left the Sea Chart, but the advance that carried it was missed.
export function fleetFormationMissing(
  state: GameState,
  formation: FleetFormation | null | undefined,
  userId: string,
): boolean {
  if (!formation || formation.round !== state.currentRound) return false;
  if (state.phase === "chart" || state.gameOver) return false;
  if (!formation.ports[userId]) return false;
  const hook = state.formation;
  return !(
    hook &&
    hook.epoch === state.voyageEpoch &&
    hook.round === formation.round
  );
}

// Runs the transition that leaves the Sea Chart, then sets the round's
// Formation hook. With no Formation it returns the transition itself, so a
// harbor that is not a fleet runs exactly what it always ran.
export function withFleetFormation(
  transition: (state: GameState, logs: LogLine[]) => void,
  formation: FleetFormation | undefined,
  userId: string,
): (state: GameState, logs: LogLine[]) => void {
  if (!formation) return transition;
  return (state, logs) => {
    transition(state, logs);
    applyFleetFormation(state, formation, userId);
  };
}

// Reads a Formation from a stored row or a phase advance defensively;
// anything malformed yields null.
export function normalizeFleetFormation(raw: unknown): FleetFormation | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  if (
    typeof x.round !== "number" ||
    !Number.isInteger(x.round) ||
    x.round < 1 ||
    typeof x.seed !== "string" ||
    !x.ports ||
    typeof x.ports !== "object" ||
    Array.isArray(x.ports)
  )
    return null;
  const ports: Record<string, string> = {};
  for (const [userId, port] of Object.entries(x.ports)) {
    if (!isChartPort(port)) return null;
    ports[userId] = port;
  }
  return {
    round: x.round,
    seed: x.seed,
    ports,
    rendezvous: x.rendezvous === true,
    wide: wideOf(ports),
  };
}
