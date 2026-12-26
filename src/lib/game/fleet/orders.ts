import {
  chartNewPortsForLeg,
  chartOptions,
  chartPortsForLeg,
  courseLockedThisRound,
  replaceChartPort,
} from "../engine/horizon";
import { fleetClosedPort, streamRng } from "../engine/core";
import { pick } from "../rng";
import type { FleetRoleHook, GameState } from "../types";
import type { FleetRoleId } from "./names";
import {
  FLEET_MARKET_ORDER_LOTS,
  FLEET_MERCHANT_LOT,
  FLEET_WARSHIP_ESCORT_SCALE,
} from "./roles";
import type { FleetState } from "./state";

export type FleetRoleEffects = {
  round: number;
  role: FleetRoleId | null;
  extraCargoLots: number;
  freeReroll: boolean;
  escortScale: number;
  // The round whose chart card Sound the Shoals rerolls, or null.
  shoalsRound: number | null;
  openStores?: boolean;
};

export function fleetRoleEffects(
  state: FleetState,
  userId: string,
  round: number,
): FleetRoleEffects | null {
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return null;
  // The claim stays on the roster while laid up. Already-issued orders
  // still reach the other sailing ships for the rest of the round.
  const sailing = captain.status === "sailing";
  const orders = sailing
    ? state.orders.filter((o) => o.leg === state.leg && o.round === round)
    : [];
  const mine = orders.filter((o) => o.userId === userId);
  const role = sailing ? captain.role : null;
  return {
    round,
    role,
    extraCargoLots:
      (role === "merchantman" ? FLEET_MERCHANT_LOT : 0) +
      (mine.some((o) => o.order === "open_market")
        ? FLEET_MARKET_ORDER_LOTS
        : 0),
    freeReroll: orders.some((o) => o.order === "signal_flags"),
    escortScale: role === "warship" ? FLEET_WARSHIP_ESCORT_SCALE : 1,
    shoalsRound: mine.some((o) => o.order === "sound_shoals") ? round : null,
    openStores:
      orders.some(
        (o) => o.order === "open_stores" && o.targetUserId === userId,
      ) || undefined,
  };
}

export function shoalsOrderKey(round: number): string {
  return `shoals:${round}`;
}

function roleHookMatches(
  state: GameState,
  hook: GameState["fleetRole"],
  effects: FleetRoleEffects,
): boolean {
  return (
    !!hook &&
    hook.epoch === state.voyageEpoch &&
    hook.round === effects.round &&
    hook.extraCargoLots === effects.extraCargoLots &&
    hook.freeReroll === effects.freeReroll &&
    hook.openStores === effects.openStores &&
    hook.escortScale === effects.escortScale
  );
}

// The chart rolls at the head of the phase, so until it exists there is
// nothing to reroll and nothing to mark: wait for it rather than spend the
// order on an empty column.
function shoalsPending(
  state: GameState,
  effects: FleetRoleEffects,
  appliedOrders: readonly string[],
): boolean {
  return (
    effects.shoalsRound === state.currentRound &&
    String(state.phase) === "chart" &&
    state.chart !== null &&
    !appliedOrders.includes(shoalsOrderKey(effects.round))
  );
}

export function fleetRoleNeeded(
  state: GameState,
  effects: FleetRoleEffects,
): boolean {
  if (state.mode !== "horizon") return false;
  const h = state.fleetRole;
  if (!h || !roleHookMatches(state, h, effects)) return true;
  return shoalsPending(state, effects, h.appliedOrders);
}

export function applyFleetRoleEffects(
  state: GameState,
  effects: FleetRoleEffects,
): void {
  if (state.mode !== "horizon") return;
  const before = state.fleetRole;
  const same = roleHookMatches(state, before, effects);
  // Keeping the same hook object when nothing changed keeps a caller that
  // applies this on every render from writing the save for no reason.
  const hook: FleetRoleHook =
    same && before
      ? before
      : {
          epoch: state.voyageEpoch,
          round: effects.round,
          extraCargoLots: effects.extraCargoLots,
          freeReroll: effects.freeReroll,
          escortScale: effects.escortScale,
          openStores: effects.openStores,
          appliedOrders:
            before && before.epoch === state.voyageEpoch
              ? [...before.appliedOrders]
              : state.fleetShoals?.epoch === state.voyageEpoch
                ? [shoalsOrderKey(state.fleetShoals.round)]
                : [],
        };
  if (!same) state.fleetRole = hook;
  if (shoalsPending(state, effects, hook.appliedOrders)) {
    // The order is spent once the chart it was given for is in hand, even if
    // there is no card it can reroll.
    rerollFleetChartCard(state);
    hook.appliedOrders.push(shoalsOrderKey(effects.round));
  }
}

// Preview and application use the same draw. Never move a closed or
// unreachable card, or the port the Scout is already standing on.
export function fleetChartReroll(state: GameState) {
  const chart = state.chart;
  if (!chart || courseLockedThisRound(state)) return null;
  const offset = state.currentRound - chart.rounds[0];
  const column = chart.columns[offset];
  if (!column || column.length < 2) return null;
  const previous = state.route.find(
    (r) => r.round === state.currentRound - 1,
  )?.port;
  const blocked = new Set(column.map((c) => c.port));
  if (previous) blocked.add(previous);
  const closed = fleetClosedPort(state);
  if (closed) blocked.add(closed);
  // A repeat here would let the ship sail back to itself. This also keeps
  // the assessor out of the round immediately before the Rendezvous.
  for (const next of chart.columns[offset + 1] ?? []) blocked.add(next.port);
  const open = chartPortsForLeg(chart.leg).filter((p) => !blocked.has(p));
  const opened =
    offset === 0 && chart.leg > 1 ? chartNewPortsForLeg(chart.leg) : [];
  const prior = chart.columns[offset - 1] ?? [];
  // Prefer ports absent from both adjacent columns. If the coast is too
  // small, a port the Scout did not sail to last round is still eligible.
  const fresh = open.filter((p) => !prior.some((c) => c.port === p));
  const movable = [...chartOptions(state)]
    .reverse()
    .filter((c) => c.port !== state.portOfCall);
  for (const pool of [fresh, open]) {
    for (const card of movable) {
      const onlyNew =
        opened.includes(card.port) &&
        !column.some((c) => c !== card && opened.includes(c.port));
      const candidates = pool.filter(
        (p) =>
          (!onlyNew || opened.includes(p)) &&
          (!!card.tiding || chart.traits[p] !== "mirage"),
      );
      if (candidates.length) {
        const replacement = pick(
          streamRng(state, `fleet:shoals:${chart.leg}`),
          candidates,
        );
        return { card, replacement };
      }
    }
  }
  return null;
}

function rerollFleetChartCard(state: GameState): void {
  const draw = fleetChartReroll(state);
  if (!draw || !state.chart) return;
  state.fleetShoals = {
    epoch: state.voyageEpoch,
    round: state.currentRound,
    from: draw.card.port,
    to: draw.replacement,
    renown: state.renownLevel,
  };
  replaceChartPort(state.chart, state.fleetShoals);
}
