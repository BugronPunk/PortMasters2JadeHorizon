import {
  horizonAssessmentRounds,
  horizonLegFor,
  normalizeDifficulty,
} from "../difficulty";
import { ensureChart } from "../engine/horizon";
import { createRng, pick } from "../rng";
import { createInitialGameState, type GameState } from "../types";
import {
  ensignLordStrikes,
  ensignRedSailsCap,
  ensignStageShift,
} from "./ensigns";
import type { FleetEvent } from "./events";
import type { FleetFormation } from "./formation";
import { RED_SAILS_STAGES } from "./names";
import type { FleetState } from "./state";
import { fleetLegStartRound, hasFleetTalent } from "./talents";
import { fleetTier } from "./tiers";

export const RED_SAILS_RAID_FROM = RED_SAILS_STAGES[1].from;
export const RED_SAILS_BLOCKADE_FROM = RED_SAILS_STAGES[2].from;
export const RED_SAILS_LORD_FROM = RED_SAILS_STAGES[3].from;
export const RED_SAILS_LEG_DROP = 3;
export const RED_SAILS_HUNT_COST = 15;
export const RED_SAILS_HUNT_CUT = 2;
export const RED_SAILS_BOUNTY_PER_CAPTAIN = 10;
export const RED_SAILS_BOUNTY_CUT = 1;
export const RED_SAILS_LORD_CUT = 3;
export const RED_SAILS_LORD_SHARE = 0.5;

export type RedSailsStageId = "quiet" | "sighted" | "blockade" | "lord";

export function redSailsStageId(level: number, shift = 0): RedSailsStageId {
  const l = level + Math.max(0, shift);
  if (l >= RED_SAILS_LORD_FROM) return "lord";
  if (l >= RED_SAILS_BLOCKADE_FROM) return "blockade";
  if (l >= RED_SAILS_RAID_FROM) return "sighted";
  return "quiet";
}

export function redSailsStage(level: number, shift = 0) {
  const effectiveLevel = level + Math.max(0, shift);
  return (
    RED_SAILS_STAGES.findLast((s) => effectiveLevel >= s.from) ??
    RED_SAILS_STAGES[0]
  );
}

export type FleetBlockade = { round: number; port: string };

export function blockadePortFor(
  difficulty: unknown,
  round: number,
  chartSeedBase: string,
  voyageEpoch: number,
): string | null {
  // All captains see the same columns, even if their routes and Tidings
  // differ. Draw from that column, not every port unlocked in the leg.
  const shared = createInitialGameState(
    0,
    1,
    voyageEpoch,
    normalizeDifficulty(difficulty),
    {
      mode: "horizon",
      seedBase: chartSeedBase,
    },
  );
  shared.currentRound = round;
  const chart = ensureChart(shared);
  const column = chart?.columns[chart.rounds.indexOf(round)];
  if (!column || column.length < 2) return null;
  const assessor = chart?.columns.at(-1)?.[0]?.port;
  const candidates = column.map((c) => c.port).filter((p) => p !== assessor);
  if (!candidates.length) return null;
  return pick(
    createRng(`${chartSeedBase}:V${voyageEpoch}:blockade:${round}`),
    candidates,
  );
}

export function pirateWatersShips(
  ports: Readonly<Record<string, string>>,
  saves: ReadonlyMap<string, GameState | null>,
): number {
  let ships = 0;
  for (const [userId, port] of Object.entries(ports)) {
    const chart = saves.get(userId)?.chart;
    if (chart?.traits?.[port] === "pirate_waters") ships += 1;
  }
  return ships;
}

export function raiseRedSails(
  state: FleetState,
  round: number,
  formation: FleetFormation | null,
  pirateWaters: number,
  chartSeedBase: string,
  voyageEpoch: number,
): FleetEvent[] {
  if (state.outcome || state.redSailsRound >= round) return [];
  // With the Current keeps a leg's first round quiet: the round
  // still counts as risen, so no later advance can raise them twice, but the
  // level itself does not move.
  const leg = horizonLegFor(state.difficulty, round);
  const quiet =
    hasFleetTalent(state.talents, "seamanship_1") &&
    round === fleetLegStartRound(state.difficulty, leg);
  const rise = quiet
    ? 0
    : 1 + (formation?.wide ? 1 : 0) + Math.max(0, pirateWaters);
  const before = state.redSails;
  // Wrath of the Red Sails raises the cap to 10 on every tier.
  state.redSails = Math.min(
    ensignRedSailsCap(state.ensign, fleetTier(state.difficulty).redSailsCap),
    before + rise,
  );
  state.redSailsRound = round;
  const events: FleetEvent[] = [];
  if (state.redSails > before)
    events.push({
      kind: "red_sails_rise",
      amount: state.redSails - before,
      level: state.redSails,
    });
  // Red Sky brings the Blockade one level early.
  state.blockade = null;
  if (
    state.redSails + ensignStageShift(state.ensign) >=
    RED_SAILS_BLOCKADE_FROM
  ) {
    const lastRound = horizonAssessmentRounds(state.difficulty).at(-1) ?? 0;
    const port =
      round < lastRound
        ? blockadePortFor(
            state.difficulty,
            round + 1,
            chartSeedBase,
            voyageEpoch,
          )
        : null;
    if (port) {
      state.blockade = { round: round + 1, port };
      events.push({ kind: "red_sails_blockade", ...state.blockade });
    }
  }
  return events;
}

export function lowerRedSails(
  state: FleetState,
  amount: number,
  cause: "leg_end" | "hunt" | "bounty" | "tiding",
): FleetEvent[] {
  const cut = Math.min(Math.max(0, Math.floor(amount)), state.redSails);
  if (cut <= 0) return [];
  state.redSails -= cut;
  if (state.redSails + ensignStageShift(state.ensign) < RED_SAILS_BLOCKADE_FROM)
    state.blockade = null;
  return [
    {
      kind: "red_sails_fall",
      amount: cut,
      level: state.redSails,
      cause,
    },
  ];
}

export function resolveRedSailsLord(
  state: FleetState,
  round: number,
  saves: ReadonlyMap<string, GameState | null>,
  purses?: ReadonlyMap<string, number>,
): {
  thefts: { userId: string; amount: number }[];
  events: FleetEvent[];
} | null {
  if (state.outcome) return null;
  const shift = ensignStageShift(state.ensign);
  if (state.redSails + shift < RED_SAILS_LORD_FROM) return null;
  const formation =
    state.formation && state.formation.round === round ? state.formation : null;
  const richest: { userId: string; money: number; port: string | null }[] = [];
  for (const captain of state.captains) {
    if (captain.status !== "sailing") continue;
    const save = saves.get(captain.userId);
    if (!save) continue;
    const purse = purses?.get(captain.userId) ?? save.money;
    const money =
      typeof purse === "number" && Number.isFinite(purse)
        ? Math.floor(purse)
        : 0;
    if (money <= 0) continue;
    richest.push({
      userId: captain.userId,
      money,
      port: formation?.ports[captain.userId] ?? null,
    });
  }
  if (!richest.length) return null;
  richest.sort((a, b) => b.money - a.money);
  const thefts: { userId: string; amount: number }[] = [];
  const events: FleetEvent[] = [];
  const struck = new Set<string>();
  for (let strike = 0; strike < ensignLordStrikes(state.ensign); strike += 1) {
    const target = richest.find((c) => !struck.has(c.userId));
    if (!target) break;
    struck.add(target.userId);
    const guard = state.captains.find(
      (c) =>
        c.role === "warship" &&
        c.status === "sailing" &&
        !!target.port &&
        formation?.ports[c.userId] === target.port,
    );
    if (guard) {
      // The guard drives him off before he takes anything, and the whole
      // appearance ends there.
      if (!state.lordWards.includes(guard.userId))
        state.lordWards.push(guard.userId);
      state.redSails = Math.max(0, state.redSails - RED_SAILS_LORD_CUT);
      if (state.redSails + shift < RED_SAILS_BLOCKADE_FROM)
        state.blockade = null;
      events.push({
        kind: "red_sails_lord",
        userId: target.userId,
        amount: 0,
        level: state.redSails,
      });
      break;
    }
    const amount = Math.max(1, Math.floor(target.money * RED_SAILS_LORD_SHARE));
    thefts.push({ userId: target.userId, amount });
    events.push({
      kind: "red_sails_lord",
      userId: target.userId,
      amount,
      level: state.redSails,
    });
  }
  if (!events.length) return null;
  return { thefts, events };
}

type FleetRedSailsEffects = {
  round: number;
  raids: boolean;
  closedPort: string | null;
  escortCover: boolean;
  escortNear: boolean;
};

export function fleetRedSailsEffects(
  state: FleetState,
  userId: string,
  round: number,
): FleetRedSailsEffects | null {
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return null;
  const formation =
    state.formation && state.formation.round === round ? state.formation : null;
  const port = formation?.ports[userId] ?? null;
  const covered = state.covered;
  const coverer = covered
    ? state.captains.find((c) => c.userId === covered.userId)
    : undefined;
  return {
    round,
    // Red Sky has the pirates sailing one level early.
    raids:
      state.redSails + ensignStageShift(state.ensign) >= RED_SAILS_RAID_FROM,
    closedPort:
      state.blockade && state.blockade.round === round
        ? state.blockade.port
        : null,
    escortCover:
      !!covered &&
      covered.round === round &&
      !!port &&
      covered.port === port &&
      coverer?.status === "sailing" &&
      formation?.ports[covered.userId] === covered.port,
    // An escort covers only the ships that have not yet risked the crossing,
    // so a fleetmate at the port is told while the Warship may still hire.
    escortNear:
      covered?.round !== round &&
      !!port &&
      state.captains.some(
        (c) =>
          c.userId !== userId &&
          c.role === "warship" &&
          c.status === "sailing" &&
          formation?.ports[c.userId] === port,
      ),
  };
}

export function fleetRedSailsNeeded(
  state: GameState,
  effects: FleetRedSailsEffects,
): boolean {
  if (state.mode !== "horizon") return false;
  const h = state.redSails;
  return (
    !h ||
    h.epoch !== state.voyageEpoch ||
    h.round !== effects.round ||
    h.raids !== effects.raids ||
    h.closedPort !== effects.closedPort ||
    h.escortCover !== effects.escortCover ||
    (h.escortNear ?? false) !== effects.escortNear ||
    (state.phase === "chart" &&
      effects.closedPort !== null &&
      effects.closedPort === state.portOfCall)
  );
}

export function applyFleetRedSailsEffects(
  state: GameState,
  effects: FleetRedSailsEffects,
): void {
  if (state.mode !== "horizon" || effects.round !== state.currentRound) return;
  if (fleetRedSailsNeeded(state, effects))
    state.redSails = { epoch: state.voyageEpoch, ...effects };
  // Only a course not yet sailed is cleared: a captain catching up during
  // Settlement keeps the course their ship already took this round.
  if (
    String(state.phase) === "chart" &&
    effects.closedPort &&
    state.portOfCall === effects.closedPort
  ) {
    state.portOfCall = null;
    state.route = state.route.filter((r) => r.round !== state.currentRound);
  }
}
