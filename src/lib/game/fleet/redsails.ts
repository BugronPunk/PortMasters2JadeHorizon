// =====================================================================
// [FLEET 07] Red Sails 赤帆 (docs/FLEET_PLAN.md, section 8).
//
// The Red Sails are the fleet's shared pirate threat. The server raises the
// level as the room leaves the Sea Chart, lowers it for a Warship's hunt, a
// bounty or a Broadside, and drops it at each leg's end. Each client reads
// the round's consequences onto its own save as the optional redSails hook,
// which the engine asks only three things: whether pirates may roll, which
// port a Blockade closed, and whether a Warship's escort covers the port.
// Nothing here runs outside a Fleet Voyage: without the hook every reader
// keeps the behaviour the engine had before the Red Sails existed.
// =====================================================================
import { horizonAssessmentRounds, horizonLegFor } from "../difficulty";
import { assessorPortForLeg, chartPortsForLeg } from "../engine/horizon";
import { createRng, pick } from "../rng";
import type { GameState } from "../types";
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

// The level each stage begins at, from the table every screen reads.
export const RED_SAILS_RAID_FROM = 3;
export const RED_SAILS_BLOCKADE_FROM = 6;
export const RED_SAILS_LORD_FROM = 9;
// How far the Red Sails move on their own.
export const RED_SAILS_LEG_DROP = 3;
export const RED_SAILS_HUNT_COST = 15;
export const RED_SAILS_HUNT_CUT = 2;
export const RED_SAILS_BOUNTY_PER_CAPTAIN = 10;
export const RED_SAILS_BOUNTY_CUT = 1;
export const RED_SAILS_LORD_CUT = 3;
export const RED_SAILS_LORD_SHARE = 0.5;

export type RedSailsStageId = "quiet" | "sighted" | "blockade" | "lord";

// The stage in force at a level: the highest one whose from is reached.
// [FLEET 11] Red Sky shifts every stage one level earlier by passing 1,
// which is the only value the Ensigns produce.
export function redSailsStageId(level: number, shift = 0): RedSailsStageId {
  const l = level + Math.max(0, shift);
  if (l >= RED_SAILS_LORD_FROM) return "lord";
  if (l >= RED_SAILS_BLOCKADE_FROM) return "blockade";
  if (l >= RED_SAILS_RAID_FROM) return "sighted";
  return "quiet";
}

// The table row for a level, for the Fleet dialog.
export function redSailsStage(level: number, shift = 0) {
  const l = level + Math.max(0, shift);
  return (
    [...RED_SAILS_STAGES].reverse().find((s) => l >= s.from) ??
    RED_SAILS_STAGES[0]
  );
}

// One round's closed port, and the round it closes.
export type FleetBlockade = { round: number; port: string };

// The port a Blockade closes on the given round, drawn from the leg's own
// chart ports and never the assessor's, so a Rendezvous can always be made.
// Null when the leg has no port to spare.
export function blockadePortFor(
  difficulty: unknown,
  round: number,
  chartSeedBase: string,
  voyageEpoch: number,
): string | null {
  const leg = horizonLegFor(difficulty, round);
  const assessor = assessorPortForLeg(chartSeedBase, voyageEpoch, leg);
  const candidates = chartPortsForLeg(leg).filter((p) => p !== assessor);
  if (!candidates.length) return null;
  return pick(
    createRng(`${chartSeedBase}:V${voyageEpoch}:blockade:${round}`),
    candidates,
  );
}

// How many ships this round stand at a Pirate Waters port, each of which
// raises the Red Sails by one. A save or chart that cannot be read adds none.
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

// Raises the Red Sails as the room leaves the Sea Chart: one for the round,
// one more for a wide spread, and one for each ship at Pirate Waters. Never
// above the tier's cap. A level at Blockade or above closes one port on the
// next round's chart. Idempotent for the round, so a repeated advance can
// never raise it twice. Returns the events to show in the Fleet log.
export function raiseRedSails(
  state: FleetState,
  round: number,
  formation: FleetFormation | null,
  pirateWaters: number,
  chartSeedBase: string,
  voyageEpoch: number,
): FleetEvent[] {
  if (state.outcome || state.redSailsRound >= round) return [];
  // [FLEET 09] With the Current keeps a leg's first round quiet: the round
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
  // [FLEET 11] Wrath of the Red Sails raises the cap to 10 on every tier.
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
  // [FLEET 11] Red Sky brings the Blockade one level early.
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
      events.push({ kind: "red_sails_blockade", port });
    }
  } else {
    state.blockade = null;
  }
  return events;
}

// Lowers the Red Sails by a cause that has its own line in the Fleet log.
// A Blockade lifts as soon as the level falls below its stage.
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

// At the round's end, with the Red Sails at Lord of the Red Sails, he takes
// half the richest sailing capture's purse. A sailing Warship standing at
// the same port drives him off instead: the fleet keeps its Gold and the
// Red Sails fall by three, and the warship's captain is remembered for the
// Red Sails Struck merit. [FLEET 11] Red Sky brings him one level early,
// and Wrath of the Red Sails has him strike twice, the second strike at the
// next richest ship unless the first already drove him off. Null when he
// does not appear: below his stage, no ship with Gold at sea, or the voyage
// already over. purses is what each captain ends the round with once their
// bills are paid; a captain it does not name is judged by their saved purse.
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

// What one captain's save needs from the Red Sails for a round. Null when
// the captain is not in the fleet.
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
    // [FLEET 11] Red Sky has the pirates sailing one level early.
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

// Whether the save's hook still lacks this round's consequences, without
// changing anything, so a screen can ask before it writes.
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
    (h.escortNear ?? false) !== effects.escortNear
  );
}

// Writes the round's consequences onto the save. A port closed by a Blockade
// cannot stay this round's course, so a course already set for it is
// cleared and the captain picks again. Keeping the same hook object when
// nothing changed lets a caller apply this on every render without writing.
export function applyFleetRedSailsEffects(
  state: GameState,
  effects: FleetRedSailsEffects,
): void {
  if (state.mode !== "horizon") return;
  const before = state.redSails;
  const same =
    !!before &&
    before.epoch === state.voyageEpoch &&
    before.round === effects.round &&
    before.raids === effects.raids &&
    before.closedPort === effects.closedPort &&
    before.escortCover === effects.escortCover &&
    (before.escortNear ?? false) === effects.escortNear;
  if (!same)
    state.redSails = {
      epoch: state.voyageEpoch,
      round: effects.round,
      raids: effects.raids,
      closedPort: effects.closedPort,
      escortCover: effects.escortCover,
      escortNear: effects.escortNear,
    };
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
