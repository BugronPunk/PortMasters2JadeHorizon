import type { LogLine } from "../logEntry";
import { PORTS_TIER0, PORTS_TIER1, PORTS_TIER2 } from "../constants";
import { horizonAssessmentRounds } from "../difficulty";
import type { GameState } from "../types";
import type { FleetEvent } from "./events";
import type { FleetFormationId } from "./names";
import type { FleetState } from "./state";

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

export function isChartPort(port: unknown): port is string {
  return typeof port === "string" && CHART_PORTS.has(port);
}

export function fleetFormationSeed(
  roomId: string,
  voyageEpoch: number,
  round: number,
): string {
  return `${roomId}:fleet:V${voyageEpoch}:R${round}`;
}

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

// Set Sail saves the final route before voting. A live course report may
// still describe an earlier port the captain was browsing. Older clients
// without a saved vote keep reporting their course, with the save as backup.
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
    const save = saves.get(captain.userId);
    const course = savedCourse(save, round);
    const committed =
      save?.phase === "chart" &&
      save.currentRound === round &&
      save.pendingReady?.phase === "chart" &&
      save.pendingReady.round === round;
    if (committed && course) ports[captain.userId] = course;
    else if (isChartPort(reported)) ports[captain.userId] = reported;
    else if (course) ports[captain.userId] = course;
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
  if (Object.keys(formation.ports).length < 2) return [];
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
  const ships = Object.keys(ports);
  if (!port || ships.length < 2) return null;
  const mates = ships.filter((id) => id !== userId && ports[id] === port);
  if (rendezvous && !mates.length) return null;
  const kind: FleetFormationId = rendezvous
    ? "rendezvous"
    : mates.length > 0
      ? "together"
      : "spread";
  return { kind, port, mates, wide: wideOf(ports) };
}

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
