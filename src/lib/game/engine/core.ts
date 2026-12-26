import {
  BOONS,
  CURIOS,
  TRADE_LINES,
  type EdictId,
  type OriginId,
  type TradeLineId,
} from "../constants";
import { createRng, type Rng } from "../rng";
import type {
  FleetRedSailsHook,
  FleetRoleHook,
  FleetTalentHook,
  FleetTidingsHook,
  FormationHook,
  GameState,
} from "../types";

export function streamRng(state: GameState, stream: string): Rng {
  return createRng(
    `${state.seedBase}:V${state.voyageEpoch}:R${state.currentRound}:${stream}`,
  );
}

function currentHook<T extends { epoch: number; round: number }>(
  state: GameState,
  hook: T | null | undefined,
): T | null {
  return hook?.epoch === state.voyageEpoch && hook.round === state.currentRound
    ? hook
    : null;
}

export function sailingTogether(state: GameState): FormationHook | null {
  const f = currentHook(state, state.formation);
  return f && f.ships >= 2 ? f : null;
}

// Spread is earned on the previous round and changes the next chart.
export function fleetSpreadWide(state: GameState): boolean {
  const f = state.formation;
  return (
    !!f &&
    f.wide &&
    f.epoch === state.voyageEpoch &&
    f.round === state.currentRound - 1
  );
}

export function sailsInFleet(state: GameState): boolean {
  return [
    state.formation,
    state.fleetRole,
    state.redSails,
    state.fleetTalents,
  ].some((hook) => hook?.epoch === state.voyageEpoch);
}

export function fleetRoleHook(state: GameState): FleetRoleHook | null {
  return currentHook(state, state.fleetRole);
}

export function fleetExtraCargoLots(state: GameState): number {
  const role = fleetRoleHook(state);
  const talent = fleetTalentHook(state);
  return (
    (role ? Math.max(0, Math.floor(role.extraCargoLots)) : 0) +
    (talent ? Math.max(0, Math.floor(talent.extraCargoLots)) : 0)
  );
}

export function fleetFreeBoonReroll(state: GameState): boolean {
  return fleetRoleHook(state)?.freeReroll === true;
}

export function fleetEscortScale(state: GameState): number {
  return fleetRoleHook(state)?.escortScale ?? 1;
}

function fleetRedSailsHook(state: GameState): FleetRedSailsHook | null {
  return currentHook(state, state.redSails);
}

export function fleetRaidsAllowed(state: GameState): boolean {
  return fleetRedSailsHook(state)?.raids !== false;
}

export function fleetClosedPort(state: GameState): string | null {
  return fleetRedSailsHook(state)?.closedPort ?? null;
}

export function fleetEscortCoversPort(state: GameState): boolean {
  return fleetRedSailsHook(state)?.escortCover === true;
}

export function fleetEscortNear(state: GameState): boolean {
  return fleetRedSailsHook(state)?.escortNear === true;
}

export function fleetTalentHook(state: GameState): FleetTalentHook | null {
  return currentHook(state, state.fleetTalents);
}

export function fleetVatScale(state: GameState): number {
  return fleetTalentHook(state)?.vatScale ?? 1;
}

export function fleetFormationCut(state: GameState): number | null {
  const cut = fleetTalentHook(state)?.formationCut ?? 0;
  return cut > 0 ? cut : null;
}

export function fleetFreightFloor(state: GameState): number {
  return fleetTalentHook(state)?.freightFloor ?? 0;
}

export function fleetRaidWard(state: GameState): boolean {
  return fleetTalentHook(state)?.raidWard === true;
}

export function fleetEdictScale(state: GameState): number {
  return fleetTalentHook(state)?.edictScale ?? 1;
}

export function fleetTidingsHook(state: GameState): FleetTidingsHook | null {
  return currentHook(state, state.fleetTidings);
}

export function fleetSkipPurchase(state: GameState): boolean {
  return fleetTidingsHook(state)?.skipPurchase === true;
}

// A negative balance must not block free actions.
export function canPay(state: GameState, cost: number): boolean {
  return cost <= 0 || state.money >= cost;
}

export function hasOrigin(state: GameState, id: OriginId): boolean {
  return state.mode === "horizon" && state.origin === id;
}

export function hasModule(state: GameState, id: string): boolean {
  return state.equippedModules.some((m) => m.id === id);
}

// Losing Luban’s Rule does not discard a Module that is already installed.
export function moduleSlots(state: GameState): number {
  return state.shipLevel + (hasCurio(state, "lubans_rule") ? 1 : 0);
}

export function hasCurio(state: GameState, id: string): boolean {
  return (
    (state.curios ?? []).includes(id) && !(state.curiosSpent ?? []).includes(id)
  );
}

// Spent Curios still count toward their Trade Line.
export function lineCounts(state: GameState): Record<TradeLineId, number> {
  const counts = {} as Record<TradeLineId, number>;
  for (const { id } of TRADE_LINES) counts[id] = 0;
  if (state.mode !== "horizon") return counts;
  for (const m of state.equippedModules) {
    if (m.line) counts[m.line] += 1;
  }
  for (const id of state.curios ?? []) {
    const curio = CURIOS.find((c) => c.id === id);
    if (curio?.line) counts[curio.line] += 1;
  }
  for (const id of [state.activeBoonId, state.windBoonId]) {
    const boon = id ? BOONS.find((b) => b.id === id) : undefined;
    if (boon?.line) counts[boon.line] += 1;
  }
  return counts;
}

export function lineThresholds(
  state: GameState,
  line: TradeLineId,
): { first: 1 | 2; capstone: 2 | 3 } {
  if (hasOrigin(state, "silk_heiress") && line === "loom")
    return { first: 1, capstone: 2 };
  return { first: 2, capstone: 3 };
}

export function lineLit(
  state: GameState,
  line: TradeLineId,
  pieces: 2 | 3,
): boolean {
  const need = lineThresholds(state, line);
  return lineCounts(state)[line] >= (pieces === 2 ? need.first : need.capstone);
}

export function activeEdict(state: GameState): EdictId | null {
  if (state.mode !== "horizon" || hasOrigin(state, "uncrowned_emperor"))
    return null;
  const a = (state.assessments ?? []).find(
    (x) => x.round === state.currentRound,
  );
  return a?.edict ?? null;
}

export function getOwnedAmount(state: GameState, item: string): number {
  return item === "Gold" ? state.money : state.inventory[item] || 0;
}

export function addOwnedAmount(state: GameState, item: string, delta: number) {
  if (item === "Gold") state.money += delta;
  else state.inventory[item] = (state.inventory[item] || 0) + delta;
}
