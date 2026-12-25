// What a Fleet Role and the fleet's orders do to a captain's own save.
//
// The fleet state lives on the server. Each client reads the round's roles
// and orders from it and writes them onto its own Horizon save as the
// optional fleetRole hook, which the engine reads through ./engine/core.
// Nothing here changes the engine's rules outside a Fleet Voyage: without
// the hook every reader sees a captain with no role.
//
// Sound the Shoals is the one order whose effect is a one time change to the
// save, so the hook keeps the keys of the orders already applied and a
// reload can never reroll the same chart card twice.
import { chartOptions, chartPortsForLeg } from "../engine/horizon";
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

// Everything this captain's save needs for one round: which role they hold
// and what the round's orders do. Null when the captain is not in the fleet.
export type FleetRoleEffects = {
  round: number;
  role: FleetRoleId | null;
  extraCargoLots: number;
  freeReroll: boolean;
  escortScale: number;
  // The round whose chart card Sound the Shoals rerolls, or null.
  shoalsRound: number | null;
};

export function fleetRoleEffects(
  state: FleetState,
  userId: string,
  round: number,
): FleetRoleEffects | null {
  const captain = state.captains.find((c) => c.userId === userId);
  if (!captain) return null;
  const orders = state.orders.filter(
    (o) => o.leg === state.leg && o.round === round,
  );
  const mine = orders.filter((o) => o.userId === userId);
  const role = captain.role;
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
  };
}

// The key that marks Sound the Shoals as applied to this save.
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

// Whether the save's hook still needs this round's effects written onto it,
// without changing anything, so a screen can ask before it writes.
export function fleetRoleNeeded(
  state: GameState,
  effects: FleetRoleEffects,
): boolean {
  if (state.mode !== "horizon") return false;
  const h = state.fleetRole;
  if (!h || !roleHookMatches(state, h, effects)) return true;
  return shoalsPending(state, effects, h.appliedOrders);
}

// Writes the round's effects onto the save, rerolling one chart card the
// first time Sound the Shoals reaches a Scout. One time keys are kept across
// rounds so nothing is ever applied twice.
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
          appliedOrders:
            before && before.epoch === state.voyageEpoch
              ? [...before.appliedOrders]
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

// Rerolls one card in this round's chart column, never the assessor's port,
// never a port the round cannot offer, and never the card the captain is
// standing on. A card this captain is offered is rerolled ahead of one their
// last port does not lead to, which would change nothing they can choose. The
// previous column's leads are moved to the new port so the chart stays
// connected. The card's own leads are kept: they describe where the stop can
// sail next, not which port it is.
function rerollFleetChartCard(state: GameState): boolean {
  const chart = state.chart;
  if (!chart) return false;
  const offset = state.currentRound - chart.rounds[0];
  const column = chart.columns[offset];
  if (!column || column.length < 2) return false;
  const movable = [...column]
    .reverse()
    .filter((c) => c.port !== state.portOfCall);
  const offered = new Set(chartOptions(state).map((c) => c.port));
  const card = movable.find((c) => offered.has(c.port)) ?? movable[0];
  if (!card) return false;
  const assessor = chart.columns[chart.columns.length - 1]?.[0]?.port;
  const previous = state.route.find(
    (r) => r.round === state.currentRound - 1,
  )?.port;
  const blocked = new Set(column.map((c) => c.port));
  if (assessor) blocked.add(assessor);
  if (previous) blocked.add(previous);
  const closed = fleetClosedPort(state);
  if (closed) blocked.add(closed);
  const open = chartPortsForLeg(chart.leg).filter(
    // A Tiding always waits at the Mirage, so the port cannot take the place of
    // a card that has none.
    (port) =>
      !blocked.has(port) && (!!card.tiding || chart.traits[port] !== "mirage"),
  );
  // Nor a port the next round already offers, so the ship is never dealt the
  // same port two rounds running. A leg with nothing else left to deal lets
  // one back in, first one this card has no route to.
  const ahead = (chart.columns[offset + 1] ?? []).map((c) => c.port);
  const candidates =
    [ahead, card.leads, []]
      .map((avoid) => open.filter((port) => !avoid.includes(port)))
      .find((ports) => ports.length > 0) ?? [];
  if (candidates.length === 0) return false;
  const replacement = pick(
    streamRng(state, `fleet:shoals:${chart.leg}`),
    candidates,
  );
  const oldPort = card.port;
  card.port = replacement;
  const prior = chart.columns[offset - 1];
  if (prior) {
    for (const p of prior) {
      p.leads = p.leads.map((port) => (port === oldPort ? replacement : port));
    }
  }
  if (state.portOfCall === oldPort) {
    state.portOfCall = null;
    state.route = state.route.filter((r) => r.round !== state.currentRound);
  }
  return true;
}
